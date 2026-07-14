import { NextResponse } from "next/server";
import {
  getAuditRejectedTransactionEvents,
  isAuditConfigured,
  rejectedTransactionFromAuditEvent,
} from "@/lib/audit-events";
import { getRejectedTransaction, listRejectedTransactions } from "@/lib/s3";
import type { RejectedTransaction } from "@/lib/transaction-data";

export interface RejectedTransactionsResponse {
  transactions: RejectedTransaction[];
}

export async function GET() {
  try {
    const auditTransactions = await getAuditRejectedTransactions();
    const transactions =
      auditTransactions.length > 0
        ? auditTransactions
        : await getS3RejectedTransactions();

    const response: RejectedTransactionsResponse = { transactions };
    return NextResponse.json(response);
  } catch (error) {
    console.error("Error fetching rejected transactions:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

async function getAuditRejectedTransactions(): Promise<RejectedTransaction[]> {
  if (!isAuditConfigured()) {
    return [];
  }

  try {
    return (await getAuditRejectedTransactionEvents(100))
      .map(rejectedTransactionFromAuditEvent)
      .filter((tx): tx is RejectedTransaction => tx !== null);
  } catch (error) {
    console.error("Falling back to S3 rejected transactions:", error);
    return [];
  }
}

async function getS3RejectedTransactions(): Promise<RejectedTransaction[]> {
  const summaries = await listRejectedTransactions(100);
  const transactions = await Promise.all(
    summaries.map((summary) =>
      getRejectedTransaction(summary.blockNumber, summary.txHash),
    ),
  );
  return transactions.filter((tx): tx is RejectedTransaction => tx !== null);
}
