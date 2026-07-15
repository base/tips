import { type NextRequest, NextResponse } from "next/server";
import {
  InvalidTransactionHashError,
  lookupTransaction,
  type TransactionLookupResponse,
} from "@/lib/transaction-lookup";

export type TransactionHistoryResponse = TransactionLookupResponse;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ hash: string }> },
) {
  try {
    const { hash } = await params;
    const lookup = await lookupTransaction(hash);
    if (!lookup.found) {
      return NextResponse.json(
        {
          error: lookup.unavailable
            ? "Transaction lookup unavailable"
            : "Transaction not found",
          coverage: lookup.response.coverage,
        },
        { status: lookup.unavailable ? 503 : 404 },
      );
    }

    return NextResponse.json(lookup.response);
  } catch (error) {
    if (error instanceof InvalidTransactionHashError) {
      return NextResponse.json(
        { error: "Invalid transaction hash" },
        { status: 400 },
      );
    }

    console.error("Error fetching transaction data:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
