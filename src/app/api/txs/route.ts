import { type NextRequest, NextResponse } from "next/server";
import {
  InvalidTransactionListQueryError,
  listTransactions,
  parseTransactionListQuery,
  TransactionListUnavailableError,
} from "@/lib/transaction-list";

export type {
  TransactionListItem,
  TransactionsResponse,
} from "@/lib/transaction-list";

export async function GET(request: NextRequest) {
  try {
    const query = parseTransactionListQuery(request.nextUrl.searchParams);
    return NextResponse.json(await listTransactions(query));
  } catch (error) {
    if (error instanceof InvalidTransactionListQueryError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("Error fetching transaction list:", error);
    return NextResponse.json(
      {
        error:
          error instanceof TransactionListUnavailableError
            ? "Transaction list unavailable"
            : "Internal server error",
      },
      {
        status: error instanceof TransactionListUnavailableError ? 503 : 500,
      },
    );
  }
}
