#!/usr/bin/env node
// Background block indexer for vibescan.
// Reads env: VIBESCAN_RPC_HTTP_URL, VIBESCAN_RPC_WS_URL, VIBESCAN_CHAIN_ID,
//            VIBESCAN_DB_PATH, VIBESCAN_START_BLOCK, VIBESCAN_BACKFILL_CONCURRENCY

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { createPublicClient, defineChain, http, webSocket } from "viem";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DB_PATH = process.env.VIBESCAN_DB_PATH ?? "/data/vibescan.db";
const RPC_HTTP = process.env.VIBESCAN_RPC_HTTP_URL ?? "http://localhost:8545";
const RPC_WS = process.env.VIBESCAN_RPC_WS_URL ?? "ws://localhost:8546";
const CHAIN_ID = Number(process.env.VIBESCAN_CHAIN_ID ?? "84538453");
const START_BLOCK = BigInt(process.env.VIBESCAN_START_BLOCK ?? "0");
const CONCURRENCY = Number(process.env.VIBESCAN_BACKFILL_CONCURRENCY ?? "16");

// keccak256("Transfer(address,address,uint256)") — same topic for ERC-20 and ERC-721
const ERC20_TRANSFER =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const chain = defineChain({
  id: CHAIN_ID,
  name: "vibenet",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [RPC_HTTP], webSocket: [RPC_WS] } },
});

const httpClient = createPublicClient({ chain, transport: http(RPC_HTTP) });

// --- DB setup ---

function openDb() {
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  const migrationPath = path.join(
    __dirname,
    "../docker/migrations/0001_init.sql",
  );
  db.exec(readFileSync(migrationPath, "utf8"));
  return db;
}

const db = openDb();

const stmts = {
  getCursor: db.prepare(
    "SELECT last_indexed_block, last_indexed_hash FROM cursor WHERE id = 0",
  ),
  upsertCursor: db.prepare(`
    INSERT INTO cursor (id, last_indexed_block, last_indexed_hash, updated_at)
    VALUES (0, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      last_indexed_block = excluded.last_indexed_block,
      last_indexed_hash  = excluded.last_indexed_hash,
      updated_at         = excluded.updated_at
  `),
  insertBlock: db.prepare(`
    INSERT OR IGNORE INTO blocks (number, hash, timestamp, miner, tx_count, gas_used, gas_limit, base_fee)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),
  insertTx: db.prepare(`
    INSERT OR IGNORE INTO txs (hash, block_num, tx_index, from_addr, to_addr, value, status, created)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),
  insertActivity: db.prepare(`
    INSERT OR IGNORE INTO address_activity (address, block_num, tx_index, log_index, tx_hash, role, token)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `),
  insertAddress: db.prepare(
    "INSERT OR IGNORE INTO addresses (address) VALUES (?)",
  ),
  updateStats: db.prepare(`
    UPDATE explorer_stats SET
      blocks    = (SELECT COUNT(*) FROM blocks),
      txs       = (SELECT COUNT(*) FROM txs),
      addresses = (SELECT COUNT(*) FROM addresses)
    WHERE id = 0
  `),
  getBlockHash: db.prepare("SELECT hash FROM blocks WHERE number = ?"),
};

function wipeDb() {
  db.exec(`
    DELETE FROM blocks;
    DELETE FROM txs;
    DELETE FROM address_activity;
    DELETE FROM addresses;
    DELETE FROM cursor;
    UPDATE explorer_stats SET blocks=0, txs=0, addresses=0 WHERE id=0;
  `);
}

// --- Indexing logic ---

async function processBlock(blockNum) {
  const [block, receipts] = await Promise.all([
    httpClient.getBlock({ blockNumber: blockNum, includeTransactions: true }),
    httpClient
      .request({
        method: "eth_getBlockReceipts",
        params: [`0x${blockNum.toString(16)}`],
      })
      .catch(() => null),
  ]);

  if (!block) return null;

  db.transaction(() => {
    stmts.insertBlock.run(
      Number(block.number),
      block.hash,
      Number(block.timestamp),
      block.miner.toLowerCase(),
      block.transactions.length,
      Number(block.gasUsed),
      Number(block.gasLimit),
      block.baseFeePerGas != null
        ? `0x${block.baseFeePerGas.toString(16)}`
        : null,
    );

    for (let i = 0; i < block.transactions.length; i++) {
      const tx = block.transactions[i];
      const receipt = receipts?.[i];
      const status = receipt ? (receipt.status === "0x1" ? 1 : 0) : 1;
      const to = tx.to ? tx.to.toLowerCase() : null;
      const from = tx.from.toLowerCase();

      stmts.insertTx.run(
        tx.hash,
        Number(block.number),
        i,
        from,
        to,
        `0x${tx.value.toString(16)}`,
        status,
        to === null ? (receipt?.contractAddress?.toLowerCase() ?? null) : null,
      );

      // sender
      stmts.insertActivity.run(
        from,
        Number(block.number),
        i,
        -1,
        tx.hash,
        0,
        null,
      );
      stmts.insertAddress.run(from);

      // recipient or creator
      if (to) {
        stmts.insertActivity.run(
          to,
          Number(block.number),
          i,
          -1,
          tx.hash,
          1,
          null,
        );
        stmts.insertAddress.run(to);
      } else if (receipt?.contractAddress) {
        const created = receipt.contractAddress.toLowerCase();
        stmts.insertActivity.run(
          created,
          Number(block.number),
          i,
          -1,
          tx.hash,
          2,
          null,
        );
        stmts.insertAddress.run(created);
      }

      // ERC-20/721 Transfer logs
      if (receipt?.logs) {
        for (const log of receipt.logs) {
          if (log.topics[0] === ERC20_TRANSFER && log.topics.length >= 3) {
            const token = log.address.toLowerCase();
            const logIdx = Number(log.logIndex);
            const fromLog = `0x${log.topics[1].slice(26)}`;
            const toLog = `0x${log.topics[2].slice(26)}`;
            stmts.insertActivity.run(
              fromLog,
              Number(block.number),
              i,
              logIdx,
              tx.hash,
              3,
              token,
            );
            stmts.insertActivity.run(
              toLog,
              Number(block.number),
              i,
              logIdx,
              tx.hash,
              4,
              token,
            );
            stmts.insertAddress.run(fromLog);
            stmts.insertAddress.run(toLog);
          }
        }
      }
    }

    stmts.upsertCursor.run(
      Number(block.number),
      block.hash,
      Math.floor(Date.now() / 1000),
    );
    stmts.updateStats.run();
  })();

  return block;
}

async function ensureGenesisConsistent() {
  const stored = stmts.getBlockHash.get(0);
  if (!stored) return;
  const upstream = await httpClient.getBlock({ blockNumber: 0n });
  if (!upstream) return;
  if (upstream.hash !== stored.hash) {
    console.log(
      `[indexer] genesis hash mismatch — chain reset detected, wiping DB`,
    );
    wipeDb();
  }
}

async function backfill(fromBlock, toBlock) {
  console.log(`[indexer] backfilling blocks ${fromBlock}–${toBlock}`);
  let i = fromBlock;
  while (i <= toBlock) {
    const batch = [];
    for (let j = 0; j < CONCURRENCY && i + BigInt(j) <= toBlock; j++) {
      batch.push(processBlock(i + BigInt(j)));
    }
    await Promise.all(batch);
    i += BigInt(CONCURRENCY);
    process.stdout.write(`\r[indexer] backfilled up to ${i - 1n}`);
  }
  console.log(`\n[indexer] backfill complete`);
}

async function streamLive() {
  console.log(`[indexer] subscribing to newHeads via ${RPC_WS}`);

  const wsClient = createPublicClient({ chain, transport: webSocket(RPC_WS) });

  const unwatch = wsClient.watchBlocks({
    onBlock: async (block) => {
      try {
        await processBlock(block.number);
        console.log(`[indexer] indexed block #${block.number}`);
      } catch (e) {
        console.error(`[indexer] error processing block #${block.number}:`, e);
      }
    },
    onError: (err) => {
      console.error(`[indexer] subscription error:`, err);
    },
  });

  // Keep running; signal handler below handles cleanup
  process.on("SIGTERM", () => {
    unwatch();
    process.exit(0);
  });
  process.on("SIGINT", () => {
    unwatch();
    process.exit(0);
  });
  await new Promise(() => {}); // block forever
}

async function main() {
  console.log(`[indexer] starting (chain=${CHAIN_ID}, rpc=${RPC_HTTP})`);

  // Wait for node to be reachable
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await httpClient.getChainId();
      break;
    } catch {
      console.log(`[indexer] waiting for node… (attempt ${attempt + 1}/30)`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  await ensureGenesisConsistent();

  const cursor = stmts.getCursor.get();
  const resumeFrom = cursor
    ? BigInt(cursor.last_indexed_block) + 1n
    : START_BLOCK;

  const latest = await httpClient.getBlockNumber();

  if (resumeFrom <= latest) {
    await backfill(resumeFrom, latest);
  }

  await streamLive();
}

main().catch((e) => {
  console.error("[indexer] fatal:", e);
  process.exit(1);
});
