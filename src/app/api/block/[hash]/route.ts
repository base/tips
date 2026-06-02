import { type NextRequest, NextResponse } from "next/server";
import { type Block, createPublicClient, type Hash, http } from "viem";
import { mainnet } from "viem/chains";
import {
  getAuditEventsByTransactionHash,
  isAuditEventBackend,
  meterBundleResponseFromAuditEvent,
  transactionMetadataFromAuditEvents,
} from "@/lib/audit-events";
import {
  type BlockData,
  type BlockTransaction,
  cacheBlockData,
  getBlockFromCache,
  getBundleHistory,
  getTransactionMetadataByHash,
} from "@/lib/s3";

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
  if (isAuditEventBackend()) {
    const events = await getAuditEventsByTransactionHash(txHash);
    const metadata = transactionMetadataFromAuditEvents(events);
    const accepted = events.find(
      (event) => event.event_type === "SIMULATION_ACCEPTED",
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

  const metadata = await getTransactionMetadataByHash(txHash);
  if (!metadata || metadata.bundle_ids.length === 0) {
    return { bundleId: null, meterBundleResponse: null };
  }

  const bundleId = metadata.bundle_ids[0];
  const bundleHistory = await getBundleHistory(bundleId);
  if (!bundleHistory) {
    return { bundleId, meterBundleResponse: null };
  }

  const receivedEvent = bundleHistory.history.find(
    (e) => e.event === "Received",
  );
  if (!receivedEvent?.data?.bundle?.meter_bundle_response) {
    return { bundleId, meterBundleResponse: null };
  }

  return {
    bundleId,
    meterBundleResponse: receivedEvent.data.bundle
      .meter_bundle_response as unknown as Record<string, unknown>,
  };
}

async function buildAndCacheBlockData(
  rpcBlock: Block<bigint, true>,
  hash: Hash,
  number: bigint,
  shouldCache = true,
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
    gasUsed: rpcBlock.gasUsed,
    gasLimit: rpcBlock.gasLimit,
    cachedAt: Date.now(),
  };

  if (shouldCache) {
    await cacheBlockData(blockData);
  }

  return blockData;
}

// On OP Stack, the first transaction (index 0) is the L1 attributes deposit transaction.
// This is not a perfect check (ideally we'd check tx.type === 'deposit' or type 0x7e),
// but sufficient for filtering out system transactions that don't need simulation data.
function isSystemTransaction(tx: BlockTransaction): boolean {
  return tx.index === 0;
}

async function refetchMissingTransactionSimulations(
  block: BlockData,
): Promise<{ updatedBlock: BlockData; hasUpdates: boolean }> {
  const transactionsToRefetch = block.transactions.filter(
    (tx) => tx.bundleId === null && !isSystemTransaction(tx),
  );

  if (transactionsToRefetch.length === 0) {
    return { updatedBlock: block, hasUpdates: false };
  }

  const refetchResults = await Promise.all(
    transactionsToRefetch.map(async (tx) => {
      const enriched = await enrichTransactionWithBundleData(tx.hash);
      return { hash: tx.hash, ...enriched };
    }),
  );

  let hasUpdates = false;
  const updatedTransactions = block.transactions.map((tx) => {
    const refetchResult = refetchResults.find((r) => r.hash === tx.hash);
    if (refetchResult && refetchResult.bundleId !== null) {
      hasUpdates = true;
      return {
        ...tx,
        bundleId: refetchResult.bundleId,
        meterBundleResponse: refetchResult.meterBundleResponse,
      };
    }
    return tx;
  });

  return {
    updatedBlock: {
      ...block,
      transactions: updatedTransactions,
      cachedAt: hasUpdates ? Date.now() : block.cachedAt,
    },
    hasUpdates,
  };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ hash: string }> },
) {
  try {
    const { hash: identifier } = await params;
    const auditBackend = isAuditEventBackend();

    // If the identifier is a block number, resolve it to a hash first
    if (isBlockNumber(identifier)) {
      const rpcBlock = await fetchBlockFromRpcByNumber(identifier);
      if (!rpcBlock || !rpcBlock.hash || !rpcBlock.number) {
        return NextResponse.json({ error: "Block not found" }, { status: 404 });
      }

      // Check cache by resolved hash
      const cachedBlock = auditBackend
        ? null
        : await getBlockFromCache(rpcBlock.hash);
      if (cachedBlock) {
        const { updatedBlock, hasUpdates } =
          await refetchMissingTransactionSimulations(cachedBlock);
        if (hasUpdates) {
          await cacheBlockData(updatedBlock);
        }
        return NextResponse.json(serializeBlockData(updatedBlock));
      }

      const blockData = await buildAndCacheBlockData(
        rpcBlock,
        rpcBlock.hash,
        rpcBlock.number,
        !auditBackend,
      );
      return NextResponse.json(serializeBlockData(blockData));
    }

    const cachedBlock = auditBackend
      ? null
      : await getBlockFromCache(identifier);
    if (cachedBlock) {
      const { updatedBlock, hasUpdates } =
        await refetchMissingTransactionSimulations(cachedBlock);

      if (hasUpdates) {
        await cacheBlockData(updatedBlock);
      }

      return NextResponse.json(serializeBlockData(updatedBlock));
    }

    const rpcBlock = await fetchBlockFromRpc(identifier);
    if (!rpcBlock || !rpcBlock.hash || !rpcBlock.number) {
      return NextResponse.json({ error: "Block not found" }, { status: 404 });
    }

    const blockData = await buildAndCacheBlockData(
      rpcBlock,
      rpcBlock.hash,
      rpcBlock.number,
      !auditBackend,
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
