const RPC_URL = process.env.TIPS_UI_RPC_URL || "http://localhost:8545";

export interface ReceiptSummary {
  gasUsed: bigint;
  effectiveGasPrice: bigint | null;
}

interface RpcReceipt {
  transactionHash?: unknown;
  gasUsed?: unknown;
  effectiveGasPrice?: unknown;
  error?: unknown;
  result?: RpcReceipt;
}

function quantity(value: unknown): bigint | null {
  if (typeof value !== "string") return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

function receiptFromResponse(value: RpcReceipt): ReceiptSummary | null {
  const gasUsed = quantity(value.gasUsed);
  if (gasUsed === null) return null;
  return {
    gasUsed,
    effectiveGasPrice: quantity(value.effectiveGasPrice),
  };
}

export async function getTransactionReceiptSummaries(
  hashes: string[],
): Promise<Map<string, ReceiptSummary>> {
  const receipts = new Map<string, ReceiptSummary>();
  if (hashes.length === 0) return receipts;

  try {
    const response = await fetch(RPC_URL, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        hashes.map((hash, index) => ({
          jsonrpc: "2.0",
          method: "eth_getTransactionReceipt",
          params: [hash],
          id: index + 1,
        })),
      ),
    });

    if (!response.ok) return receipts;
    const data = (await response.json()) as RpcReceipt[];
    if (!Array.isArray(data)) return receipts;

    for (const entry of data) {
      const receipt = entry.result ? receiptFromResponse(entry.result) : null;
      if (receipt && typeof entry.result?.transactionHash === "string") {
        receipts.set(entry.result.transactionHash, receipt);
      }
    }
  } catch {
    // Receipt data is enrichment; list and block queries remain usable without it.
  }

  return receipts;
}
