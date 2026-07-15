export const HOME_BLOCK_LIMIT = 10;
export const DEFAULT_BLOCKS_PAGE_LIMIT = 25;
export const MAX_BLOCKS_PAGE_LIMIT = 100;

const RPC_URL = process.env.TIPS_UI_RPC_URL || "http://localhost:8545";

export interface BlockSummary {
  hash: string;
  number: number;
  timestamp: number;
  transactionCount: number;
  gasUsed: string | null;
  gasLimit: string | null;
  baseFeePerGas: string | null;
}

export interface BlocksPage {
  cursor: number | null;
  limit: number;
  latestBlockNumber: number;
  nextCursor: number | null;
  hasMore: boolean;
}

export interface BlocksResponse {
  blocks: BlockSummary[];
  page: BlocksPage;
}

export interface BlockListQuery {
  cursor: number | null;
  limit: number;
}

export class InvalidBlockListQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidBlockListQueryError";
  }
}

export class BlockListUnavailableError extends Error {
  constructor(message = "block list unavailable") {
    super(message);
    this.name = "BlockListUnavailableError";
  }
}

function parseNonNegativeInteger(
  value: string | null,
  name: string,
): number | null {
  if (value === null) return null;
  if (!/^(0|[1-9]\d*)$/.test(value)) {
    throw new InvalidBlockListQueryError(
      `${name} must be a non-negative integer`,
    );
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new InvalidBlockListQueryError(`${name} is too large`);
  }
  return parsed;
}

export function parseBlockListQuery(
  searchParams: URLSearchParams,
): BlockListQuery {
  const cursor = parseNonNegativeInteger(searchParams.get("cursor"), "cursor");
  const rawLimit = searchParams.get("limit");
  const limit =
    rawLimit === null
      ? HOME_BLOCK_LIMIT
      : parseNonNegativeInteger(rawLimit, "limit");

  if (limit === null || limit < 1 || limit > MAX_BLOCKS_PAGE_LIMIT) {
    throw new InvalidBlockListQueryError(
      `limit must be between 1 and ${MAX_BLOCKS_PAGE_LIMIT}`,
    );
  }

  return { cursor, limit };
}

export function blockNumbersForPage(
  latestBlockNumber: number,
  cursor: number | null,
  limit: number,
): number[] {
  const start = Math.min(cursor ?? latestBlockNumber, latestBlockNumber);
  return Array.from({ length: limit }, (_, index) => start - index).filter(
    (number) => number >= 0,
  );
}

export function nextBlockCursor(
  blocks: Pick<BlockSummary, "number">[],
): number | null {
  const oldest = blocks.at(-1)?.number;
  return oldest === undefined || oldest === 0 ? null : oldest - 1;
}

interface RpcResponse {
  result?: unknown;
  error?: { message?: string };
}

async function rpcRequest(
  method: string,
  params: unknown[],
): Promise<unknown | null> {
  try {
    const response = await fetch(RPC_URL, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method,
        params,
        id: 1,
      }),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as RpcResponse;
    return data.error || data.result === undefined ? null : data.result;
  } catch {
    return null;
  }
}

function decimalQuantity(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return BigInt(value).toString();
  } catch {
    return null;
  }
}

function numberQuantity(value: unknown): number | null {
  const decimal = decimalQuantity(value);
  if (decimal === null) return null;
  const parsed = Number(decimal);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

async function fetchLatestBlockNumber(): Promise<number | null> {
  const result = await rpcRequest("eth_blockNumber", []);
  return numberQuantity(result);
}

async function fetchBlockByNumber(
  blockNumber: number,
): Promise<BlockSummary | null> {
  const result = await rpcRequest("eth_getBlockByNumber", [
    `0x${blockNumber.toString(16)}`,
    false,
  ]);

  if (!result || typeof result !== "object") return null;
  const block = result as Record<string, unknown>;
  const number = numberQuantity(block.number);
  const timestamp = numberQuantity(block.timestamp);
  if (block.hash === undefined || number === null || timestamp === null) {
    return null;
  }

  return {
    hash: String(block.hash),
    number,
    timestamp,
    transactionCount: Array.isArray(block.transactions)
      ? block.transactions.length
      : 0,
    gasUsed: decimalQuantity(block.gasUsed),
    gasLimit: decimalQuantity(block.gasLimit),
    baseFeePerGas: decimalQuantity(block.baseFeePerGas),
  };
}

export async function listBlocks(
  query: BlockListQuery,
): Promise<BlocksResponse> {
  const latestBlockNumber = await fetchLatestBlockNumber();
  if (latestBlockNumber === null) {
    throw new BlockListUnavailableError("failed to fetch latest block");
  }

  const blockNumbers = blockNumbersForPage(
    latestBlockNumber,
    query.cursor,
    query.limit,
  );
  const blocks = await Promise.all(blockNumbers.map(fetchBlockByNumber));

  if (blocks.some((block) => block === null)) {
    throw new BlockListUnavailableError("failed to fetch one or more blocks");
  }

  const validBlocks = blocks as BlockSummary[];
  const nextCursor = nextBlockCursor(validBlocks);

  return {
    blocks: validBlocks,
    page: {
      cursor: query.cursor,
      limit: query.limit,
      latestBlockNumber,
      nextCursor,
      hasMore: nextCursor !== null,
    },
  };
}
