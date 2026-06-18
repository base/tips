import { type NextRequest, NextResponse } from "next/server";
import { type Block, createPublicClient, type Hash, http } from "viem";
import { mainnet } from "viem/chains";
import {
  bundleHistoryFromAuditEvents,
  getAuditEventsByBlockNumber,
  getAuditEventsByTransactionHash,
  meterBundleResponseFromAuditEvent,
  transactionMetadataFromAuditEvents,
} from "@/lib/audit-events";
import type { BlockData, BlockTransaction } from "@/lib/transaction-data";
import { getBlockFromCache } from "@/lib/s3";

const BLOCK_EVENT_TYPES = new Set([
  "BUILDER_FLASHBLOCK_STARTED",
  "BUILDER_FLASHBLOCK_PUBLISHED",
  "BUILDER_FLASHBLOCK_BUILD_STOPPED",
  "BUILDER_PAYLOAD_FINALIZED",
]);

function serializeBlockData(block: BlockData) {
  return {
    ...block,
    number: block.number.toString(),
    timestamp: block.timestamp.toString(),
    gasUsed: block.gasUsed.toString(),
    gasLimit: block.gasLimit.toString(),
    transactions: block.transactions.map((tx) => {
      let metering: { transaction: unknown; bundle: unknown } | null = null;
      if (tx.meterBundleResponse) {
        const { results, ...bundle } = tx.meterBundleResponse;
        const txResults = results as unknown[] | undefined;
        metering = { transaction: txResults?.[0] ?? null, bundle };
      }
      return {
        hash: tx.hash,
        from: tx.from,
        to: tx.to,
        gasLimit: tx.gasLimit.toString(),
        bundleId: tx.bundleId,
        index: tx.index,
        metering,
      };
    }),
    eventHistory: block.eventHistory ?? [],
  };
}

const RPC_URL = process.env.TIPS_UI_RPC_URL || "http://localhost:8545";

const client = createPublicClient({
  chain: mainnet,
  transport: http(RPC_URL),
});

async function fetchBlockFromRpc(
  blockHash: string,
): Promise<Block<bigint, true> | null> {
  try {
    const block = await client.getBlock({
      blockHash: blockHash as Hash,
      includeTransactions: true,
    });
    return block;
  } catch (error) {
    console.error("Failed to fetch block from RPC:", error);
    return null;
  }
}

function isBlockNumber(identifier: string): boolean {
  return /^\d+$/.test(identifier);
}

async function fetchBlockFromRpcByNumber(
  blockNumber: string,
): Promise<Block<bigint, true> | null> {
  try {
    const block = await client.getBlock({
      blockNumber: BigInt(blockNumber),
      includeTransactions: true,
    });
    return block;
  } catch (error) {
    console.error("Failed to fetch block from RPC by number:", error);
    return null;
  }
}

async function enrichTransactionWithBundleData(txHash: string): Promise<{
  bundleId: string | null;
  meterBundleResponse: Record<string, unknown> | null;
}> {
  const events = await getAuditEventsByTransactionHash(txHash);
  const metadata = transactionMetadataFromAuditEvents(events);
  const accepted = events.find(
    (event) => event.event_type === "SIMULATION_SUCCEEDED",
  );
  return {
    bundleId: metadata?.bundle_ids[0] ?? null,
    meterBundleResponse: accepted
      ? (meterBundleResponseFromAuditEvent(accepted) as unknown as Record<
          string,
          unknown
        >)
      : null,
  };
}

async function buildAndCacheBlockData(
  rpcBlock: Block<bigint, true>,
  hash: Hash,
  number: bigint,
): Promise<BlockData> {
  const transactions: BlockTransaction[] = await Promise.all(
    rpcBlock.transactions.map(async (tx, index) => {
      const enriched = await enrichTransactionWithBundleData(tx.hash);
      return {
        hash: tx.hash,
        from: tx.from,
        to: tx.to,
        gasLimit: tx.gas,
        bundleId: enriched.bundleId,
        index,
        meterBundleResponse: enriched.meterBundleResponse,
      };
    }),
  );

  const blockData: BlockData = {
    hash,
    number,
    timestamp: rpcBlock.timestamp,
    transactions,
    eventHistory:
      bundleHistoryFromAuditEvents(
        hash,
        (await getAuditEventsByBlockNumber(Number(number))).filter((event) =>
          BLOCK_EVENT_TYPES.has(event.event_type),
        ),
      )?.history ?? [],
    gasUsed: rpcBlock.gasUsed,
    gasLimit: rpcBlock.gasLimit,
    cachedAt: Date.now(),
  };

  return blockData;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ hash: string }> },
) {
  try {
    const { hash: identifier } = await params;

    // If the identifier is a block number, resolve it to a hash first
    if (isBlockNumber(identifier)) {
      const rpcBlock = await fetchBlockFromRpcByNumber(identifier);
      if (!rpcBlock || !rpcBlock.hash || !rpcBlock.number) {
        return NextResponse.json({ error: "Block not found" }, { status: 404 });
      }

      const blockData = await buildAndCacheBlockData(
        rpcBlock,
        rpcBlock.hash,
        rpcBlock.number,
      );
      return NextResponse.json(serializeBlockData(blockData));
    }

    const rpcBlock = await fetchBlockFromRpc(identifier);
    if (!rpcBlock || !rpcBlock.hash || !rpcBlock.number) {
      const cachedBlock = await getBlockFromCache(identifier);
      if (cachedBlock) {
        return NextResponse.json(serializeBlockData(cachedBlock));
      }
      return NextResponse.json({ error: "Block not found" }, { status: 404 });
    }

    const blockData = await buildAndCacheBlockData(
      rpcBlock,
      rpcBlock.hash,
      rpcBlock.number,
    );
    return NextResponse.json(serializeBlockData(blockData));
  } catch (error) {
    console.error("Error fetching block data:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
