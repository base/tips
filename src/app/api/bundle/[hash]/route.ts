import { type NextRequest, NextResponse } from "next/server";
import { createPublicClient, type Hash, http } from "viem";
import { mainnet } from "viem/chains";
import {
  bundleHistoryFromAuditEvents,
  getJoinedAuditEventsByBundle,
  isAuditConfigured,
} from "@/lib/audit-events";
import { getBundleHistory } from "@/lib/s3";
import type { BundleEvent, BundleTransaction } from "@/lib/transaction-data";

const RPC_URL = process.env.TIPS_UI_RPC_URL || "http://localhost:8545";

const client = createPublicClient({
  chain: mainnet,
  transport: http(RPC_URL),
});

export interface BundleHistoryResponse {
  hash: string;
  history: BundleEvent[];
}

function bigintToHex(value: bigint | null | undefined): string {
  return value === null || value === undefined
    ? "0x0"
    : `0x${value.toString(16)}`;
}

function numberToHex(value: number | null | undefined): string {
  return value === null || value === undefined
    ? "0x0"
    : `0x${value.toString(16)}`;
}

async function enrichBundleTransactionsFromRpc(
  history: BundleEvent[],
): Promise<BundleEvent[]> {
  const hashes = Array.from(
    new Set(
      history.flatMap(
        (event) =>
          event.data.bundle?.txs.map((tx) => tx.hash).filter(Boolean) ?? [],
      ),
    ),
  );
  const transactions = new Map<string, BundleTransaction>();

  await Promise.all(
    hashes.map(async (hash) => {
      try {
        const tx = await client.getTransaction({ hash: hash as Hash });
        transactions.set(hash, {
          signer: tx.from,
          type: tx.typeHex ?? "",
          chainId: numberToHex(tx.chainId),
          nonce: numberToHex(tx.nonce),
          gas: bigintToHex(tx.gas),
          maxFeePerGas: bigintToHex(tx.maxFeePerGas ?? tx.gasPrice),
          maxPriorityFeePerGas: bigintToHex(tx.maxPriorityFeePerGas),
          to: tx.to,
          value: bigintToHex(tx.value),
          accessList: [...(tx.accessList ?? [])],
          input: tx.input,
          r: tx.r,
          s: tx.s,
          yParity: numberToHex(tx.yParity),
          v: bigintToHex(tx.v),
          hash: tx.hash,
        });
      } catch (error) {
        console.error(`Failed to fetch transaction ${hash} from RPC:`, error);
      }
    }),
  );

  return history.map((event) => {
    if (!event.data.bundle) return event;
    return {
      ...event,
      data: {
        ...event.data,
        bundle: {
          ...event.data.bundle,
          txs: event.data.bundle.txs.map(
            (tx) => transactions.get(tx.hash) ?? tx,
          ),
        },
      },
    };
  });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ hash: string }> },
) {
  try {
    const { hash } = await params;

    const bundle = await getAuditBundleHistory(hash);
    if (!bundle) {
      return NextResponse.json({ error: "Bundle not found" }, { status: 404 });
    }

    const history = await enrichBundleTransactionsFromRpc(bundle.history);
    history.sort((lhs, rhs) =>
      lhs.data.timestamp < rhs.data.timestamp ? -1 : 1,
    );

    const response: BundleHistoryResponse = {
      hash,
      history,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching bundle data:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

async function getAuditBundleHistory(hash: string) {
  if (!isAuditConfigured()) {
    return getBundleHistory(hash);
  }

  try {
    const events = await getJoinedAuditEventsByBundle(hash);
    return bundleHistoryFromAuditEvents(hash, events) ?? getBundleHistory(hash);
  } catch (error) {
    console.error("Falling back to S3 bundle history:", error);
    return getBundleHistory(hash);
  }
}
