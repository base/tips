import { NextResponse } from "next/server";
import {
  getAuditRejectedTransactionEvents,
  rejectedTransactionFromAuditEvent,
} from "@/lib/audit-events";
import type { RejectedTransaction } from "@/lib/transaction-data";

export interface RejectedTransactionsResponse {
  transactions: RejectedTransaction[];
}

export async function GET() {
  try {
    const transactions = (await getAuditRejectedTransactionEvents(100))
      .map(rejectedTransactionFromAuditEvent)
      .filter((tx): tx is RejectedTransaction => tx !== null);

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
