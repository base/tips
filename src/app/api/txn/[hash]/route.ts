import { type NextRequest, NextResponse } from "next/server";
import {
  bundleHistoryFromAuditEvents,
  getAuditEventsByTransactionHash,
  getJoinedAuditEventsByBundle,
  isAuditConfigured,
  mergeAuditEvents,
  transactionMetadataFromAuditEvents,
} from "@/lib/audit-events";
import { getBundleHistory, getTransactionMetadataByHash } from "@/lib/s3";
import type { BundleEvent } from "@/lib/transaction-data";

export interface TransactionEvent {
  type: string;
  data: {
    bundle_id?: string;
    transactions?: Array<{
      id: {
        sender: string;
        nonce: string;
        hash: string;
      };
      data: string;
    }>;
    transaction_ids?: Array<{
      sender: string;
      nonce: string;
      hash: string;
    }>;
    block_number?: number;
    flashblock_index?: number;
    block_hash?: string;
  };
}

export interface TransactionHistoryResponse {
  hash: string;
  bundle_ids: string[];
  history: BundleEvent[];
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ hash: string }> },
) {
  try {
    const { hash } = await params;

    const audit = await getAuditTransactionHistory(hash);
    if (audit) {
      return NextResponse.json(audit);
    }

    const metadata = await getTransactionMetadataByHash(hash);
    if (!metadata) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 },
      );
    }

    const bundleId = metadata.bundle_ids[0];
    const bundle = bundleId ? await getBundleHistory(bundleId) : null;
    if (!bundle) {
      return NextResponse.json({ error: "Bundle not found" }, { status: 404 });
    }

    const response: TransactionHistoryResponse = {
      hash,
      bundle_ids: metadata.bundle_ids,
      history: bundle.history,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching transaction data:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

async function getAuditTransactionHistory(
  hash: string,
): Promise<TransactionHistoryResponse | null> {
  if (!isAuditConfigured()) {
    return null;
  }

  try {
    const events = await getAuditEventsByTransactionHash(hash);
    const metadata = transactionMetadataFromAuditEvents(events);
    if (!metadata || metadata.bundle_ids.length === 0) return null;

    const bundleId = metadata.bundle_ids[0];
    let history: BundleEvent[] = [];
    if (bundleId !== undefined) {
      const bundle = bundleHistoryFromAuditEvents(
        bundleId,
        mergeAuditEvents([
          await getJoinedAuditEventsByBundle(bundleId),
          events,
        ]),
      );
      history = bundle?.history ?? [];
    }

    return {
      hash,
      bundle_ids: metadata.bundle_ids,
      history,
    };
  } catch (error) {
    console.error("Falling back to S3 transaction history:", error);
    return null;
  }
}
