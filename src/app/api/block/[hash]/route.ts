import { type NextRequest, NextResponse } from "next/server";
import { type Block, createPublicClient, type Hash, http } from "viem";
import { mainnet } from "viem/chains";
import {
  bundleHistoryFromAuditEvents,
  getAuditEventsByBlockNumber,
  getAuditEventsByTransactionHash,
  isAuditConfigured,
  meterBundleResponseFromAuditEvent,
  transactionMetadataFromAuditEvents,
} from "@/lib/audit-events";
import { calculateTransactionFee } from "@/lib/explorer-format";
import { getTransactionReceiptSummaries } from "@/lib/receipts";
import {
  getBlockFromCache,
  getBundleHistory,
  getTransactionMetadataByHash,
} from "@/lib/s3";
import type {
  BlockData,
  BlockTransaction,
  BundleEvent,
} from "@/lib/transaction-data";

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
    baseFeePerGas: block.baseFeePerGas?.toString() ?? null,
    transactions: block.transactions.map((tx) => {
      let metering: { transaction: unknown; bundle: unknown } | null = null;
      if (tx.meterBundleResponse) {
        const { results, ...bundle } = tx.meterBundleResponse;
        const txResults = results as unknown[] | undefined;
        metering = { transaction: txResults?.[0] ?? null, bundle };
      }
      return {
        hash: tx.hash,
        blockHash: tx.blockHash,
        blockNumber: tx.blockNumber.toString(),
        blockTimestamp: tx.blockTimestamp.toString(),
        from: tx.from,
        to: tx.to,
        input: tx.input,
        value: tx.value.toString(),
        gasLimit: tx.gasLimit.toString(),
        gasUsed: tx.gasUsed?.toString() ?? null,
        effectiveGasPrice: tx.effectiveGasPrice?.toString() ?? null,
        transactionFee: tx.transactionFee?.toString() ?? null,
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

async function enrichTransactionFromS3(txHash: string): Promise<{
  bundleId: string | null;
  meterBundleResponse: Record<string, unknown> | null;
}> {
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
    (event) => event.event === "Received",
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

async function enrichTransactionWithBundleData(txHash: string): Promise<{
  bundleId: string | null;
  meterBundleResponse: Record<string, unknown> | null;
}> {
  if (!isAuditConfigured()) {
    return enrichTransactionFromS3(txHash);
  }

  try {
    const events = await getAuditEventsByTransactionHash(txHash);
    const metadata = transactionMetadataFromAuditEvents(events);
    const bundleId = metadata?.bundle_ids[0] ?? null;
    if (bundleId !== null) {
      const accepted = events.find(
        (event) => event.event_type === "SIMULATION_SUCCEEDED",
      );
      return {
        bundleId,
        meterBundleResponse: accepted
          ? (meterBundleResponseFromAuditEvent(accepted) as unknown as Record<
              string,
              unknown
            >)
          : null,
      };
    }
  } catch {
    // Audit is an optional read path; retain the S3-backed behavior on errors.
  }

  return enrichTransactionFromS3(txHash);
}

async function getBlockEventHistory(
  hash: Hash,
  number: bigint,
): Promise<BundleEvent[]> {
  if (!isAuditConfigured()) {
    return [];
  }

  try {
    return (
      bundleHistoryFromAuditEvents(
        hash,
        (await getAuditEventsByBlockNumber(Number(number))).filter((event) =>
          BLOCK_EVENT_TYPES.has(event.event_type),
        ),
      )?.history ?? []
    );
  } catch (error) {
    console.error("Failed to fetch block event history from audit RPC:", error);
    return [];
  }
}

async function buildAndCacheBlockData(
  rpcBlock: Block<bigint, true>,
  hash: Hash,
  number: bigint,
): Promise<BlockData> {
  const receiptByHash = await getTransactionReceiptSummaries(
    rpcBlock.transactions.map((tx) => tx.hash),
  );
  const transactions: BlockTransaction[] = await Promise.all(
    rpcBlock.transactions.map(async (tx, index) => {
      const enriched = await enrichTransactionWithBundleData(tx.hash);
      const receipt = receiptByHash.get(tx.hash);
      const effectiveGasPrice = receipt?.effectiveGasPrice ?? null;
      return {
        hash: tx.hash,
        blockHash: hash,
        blockNumber: number,
        blockTimestamp: rpcBlock.timestamp,
        from: tx.from,
        to: tx.to,
        input: tx.input,
        value: tx.value,
        gasLimit: tx.gas,
        gasUsed: receipt?.gasUsed ?? null,
        effectiveGasPrice,
        transactionFee: calculateTransactionFee(
          receipt?.gasUsed ?? null,
          effectiveGasPrice,
        ),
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
    eventHistory: await getBlockEventHistory(hash, number),
    gasUsed: rpcBlock.gasUsed,
    gasLimit: rpcBlock.gasLimit,
    baseFeePerGas: rpcBlock.baseFeePerGas ?? null,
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
