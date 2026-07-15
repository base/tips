import { createPublicClient, http } from "viem";
import { mainnet } from "viem/chains";
import { calculateTransactionFee } from "@/lib/explorer-format";
import {
  getTransactionReceiptSummaries,
  type ReceiptSummary,
} from "@/lib/receipts";

const RPC_URL = process.env.TIPS_UI_RPC_URL || "http://localhost:8545";
export const DEFAULT_TRANSACTION_PAGE_LIMIT = 50;
export const MAX_TRANSACTION_PAGE_LIMIT = 100;

const client = createPublicClient({
  chain: mainnet,
  transport: http(RPC_URL),
});

export interface TransactionPosition {
  blockNumber: number;
  transactionIndex: number;
}

export interface TransactionListItem {
  hash: string;
  blockHash: string;
  blockNumber: number;
  transactionIndex: number;
  blockTimestamp: number;
  from: string;
  to: string | null;
  input: string;
  value: string;
  gasLimit: string;
  gasUsed: string | null;
  effectiveGasPrice: string | null;
  transactionFee: string | null;
  bundleId: string | null;
  metering: {
    transaction: unknown;
    bundle: unknown;
  } | null;
}

export interface TransactionsResponse {
  transactions: TransactionListItem[];
  nextCursor: string | null;
  hasMore: boolean;
  latestBlockNumber: number;
}

export interface TransactionListQuery {
  cursor: TransactionPosition | null;
  limit: number;
}

export class InvalidTransactionListQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTransactionListQueryError";
  }
}

export class TransactionListUnavailableError extends Error {
  constructor(message = "transaction list unavailable") {
    super(message);
    this.name = "TransactionListUnavailableError";
  }
}

function parseNonNegativeInteger(value: string, name: string): number {
  if (!/^(0|[1-9]\d*)$/.test(value)) {
    throw new InvalidTransactionListQueryError(
      `${name} must be a non-negative integer`,
    );
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new InvalidTransactionListQueryError(`${name} is too large`);
  }
  return parsed;
}

export function formatTransactionCursor(position: TransactionPosition): string {
  return `${position.blockNumber}:${position.transactionIndex}`;
}

export function parseTransactionCursor(
  value: string | null,
): TransactionPosition | null {
  if (value === null) return null;
  const parts = value.split(":");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new InvalidTransactionListQueryError(
      "cursor must be formatted as blockNumber:transactionIndex",
    );
  }

  return {
    blockNumber: parseNonNegativeInteger(parts[0], "cursor block number"),
    transactionIndex: parseNonNegativeInteger(
      parts[1],
      "cursor transaction index",
    ),
  };
}

export function parseTransactionListQuery(
  searchParams: URLSearchParams,
): TransactionListQuery {
  const rawLimit = searchParams.get("limit");
  const limit =
    rawLimit === null
      ? DEFAULT_TRANSACTION_PAGE_LIMIT
      : parseNonNegativeInteger(rawLimit, "limit");
  if (limit < 1 || limit > MAX_TRANSACTION_PAGE_LIMIT) {
    throw new InvalidTransactionListQueryError(
      `limit must be between 1 and ${MAX_TRANSACTION_PAGE_LIMIT}`,
    );
  }

  return {
    cursor: parseTransactionCursor(searchParams.get("cursor")),
    limit,
  };
}

function serializeTransaction(
  block: Awaited<ReturnType<typeof client.getBlock>> & {
    transactions: readonly unknown[];
  },
  transaction: {
    hash: string;
    from: string;
    to: string | null;
    input: string;
    value: bigint;
    gas: bigint;
  },
  transactionIndex: number,
  receipt: ReceiptSummary | null,
): TransactionListItem {
  const effectiveGasPrice = receipt?.effectiveGasPrice ?? null;
  const transactionFee = calculateTransactionFee(
    receipt?.gasUsed,
    effectiveGasPrice,
  );

  return {
    hash: transaction.hash,
    blockHash: block.hash ?? "0x",
    blockNumber: Number(block.number),
    transactionIndex,
    blockTimestamp: Number(block.timestamp),
    from: transaction.from,
    to: transaction.to,
    input: transaction.input,
    value: transaction.value.toString(),
    gasLimit: transaction.gas.toString(),
    gasUsed: receipt?.gasUsed.toString() ?? null,
    effectiveGasPrice: effectiveGasPrice?.toString() ?? null,
    transactionFee: transactionFee?.toString() ?? null,
    bundleId: null,
    metering: null,
  };
}

export async function listTransactions(
  query: TransactionListQuery,
): Promise<TransactionsResponse> {
  let latestBlockNumber: bigint;
  try {
    latestBlockNumber = await client.getBlockNumber();
  } catch {
    throw new TransactionListUnavailableError("failed to fetch latest block");
  }

  const latestBlockNumberAsNumber = Number(latestBlockNumber);
  if (!Number.isSafeInteger(latestBlockNumberAsNumber)) {
    throw new TransactionListUnavailableError("latest block is too large");
  }

  let currentBlockNumber = BigInt(
    Math.min(
      query.cursor?.blockNumber ?? latestBlockNumberAsNumber,
      latestBlockNumberAsNumber,
    ),
  );
  let maxTransactionIndex = query.cursor
    ? query.cursor.transactionIndex - 1
    : Number.POSITIVE_INFINITY;
  const rawTransactions: Array<{
    block: Awaited<ReturnType<typeof client.getBlock>> & {
      transactions: readonly unknown[];
    };
    transaction: {
      hash: string;
      from: string;
      to: string | null;
      input: string;
      value: bigint;
      gas: bigint;
    };
    transactionIndex: number;
  }> = [];

  while (rawTransactions.length < query.limit && currentBlockNumber >= 0n) {
    let block: Awaited<ReturnType<typeof client.getBlock>>;
    try {
      block = await client.getBlock({
        blockNumber: currentBlockNumber,
        includeTransactions: true,
      });
    } catch {
      throw new TransactionListUnavailableError(
        `failed to fetch block ${currentBlockNumber.toString()}`,
      );
    }

    const transactions = block.transactions;
    const startIndex = Math.min(maxTransactionIndex, transactions.length - 1);
    for (
      let transactionIndex = startIndex;
      transactionIndex >= 0 && rawTransactions.length < query.limit;
      transactionIndex -= 1
    ) {
      const transaction = transactions[transactionIndex];
      if (!transaction || typeof transaction !== "object") continue;
      rawTransactions.push({
        block: block as (typeof rawTransactions)[number]["block"],
        transaction:
          transaction as (typeof rawTransactions)[number]["transaction"],
        transactionIndex,
      });
    }

    currentBlockNumber -= 1n;
    maxTransactionIndex = Number.POSITIVE_INFINITY;
  }

  const receiptByHash = await getTransactionReceiptSummaries(
    rawTransactions.map(({ transaction }) => transaction.hash),
  );
  const transactions = rawTransactions.map(
    ({ block, transaction, transactionIndex }) => {
      const receipt = receiptByHash.get(transaction.hash) ?? null;
      return serializeTransaction(
        block,
        transaction,
        transactionIndex,
        receipt,
      );
    },
  );
  const hasMore =
    transactions.length === query.limit && currentBlockNumber >= 0n;

  return {
    transactions,
    nextCursor:
      hasMore && transactions.length > 0
        ? formatTransactionCursor({
            blockNumber: transactions.at(-1)?.blockNumber ?? 0,
            transactionIndex: transactions.at(-1)?.transactionIndex ?? 0,
          })
        : null,
    hasMore,
    latestBlockNumber: latestBlockNumberAsNumber,
  };
}
