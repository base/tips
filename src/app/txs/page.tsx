"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  TransactionTable,
  type TransactionTableItem,
} from "@/components/explorer-tables";
import type {
  TransactionListItem,
  TransactionsResponse,
} from "@/lib/transaction-list";

const PAGE_LIMIT = 50;

function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

function asTableItems(
  transactions: TransactionListItem[],
): TransactionTableItem[] {
  return transactions.map((transaction) => ({
    hash: transaction.hash,
    blockNumber: transaction.blockNumber,
    transactionIndex: transaction.transactionIndex,
    blockTimestamp: transaction.blockTimestamp,
    from: transaction.from,
    to: transaction.to,
    input: transaction.input,
    value: transaction.value,
    transactionFee: transaction.transactionFee,
  }));
}

export default function TransactionsPage() {
  const [initialCursor, setInitialCursor] = useState<string | null | undefined>(
    undefined,
  );
  const [transactions, setTransactions] = useState<TransactionListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInitialCursor(new URLSearchParams(window.location.search).get("cursor"));
  }, []);

  useEffect(() => {
    if (initialCursor === undefined) return;

    const controller = new AbortController();
    const query = new URLSearchParams({ limit: String(PAGE_LIMIT) });
    if (initialCursor !== null) query.set("cursor", initialCursor);

    setLoading(true);
    setError(null);
    fetch(`/api/txs?${query.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? "Failed to fetch transactions");
        }
        return response.json() as Promise<TransactionsResponse>;
      })
      .then((result) => {
        setTransactions(result.transactions);
        setNextCursor(result.nextCursor);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") {
          return;
        }
        setError(
          reason instanceof Error
            ? reason.message
            : "Failed to fetch transactions",
        );
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [initialCursor]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;

    setLoadingMore(true);
    setError(null);
    try {
      const query = new URLSearchParams({
        limit: String(PAGE_LIMIT),
        cursor: nextCursor,
      });
      const response = await fetch(`/api/txs?${query.toString()}`);
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to fetch older transactions");
      }

      const result = (await response.json()) as TransactionsResponse;
      setTransactions((current) => [...current, ...result.transactions]);
      setNextCursor(result.nextCursor);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Failed to fetch older transactions",
      );
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="font-semibold text-gray-900 hover:text-blue-600"
            >
              TIPS
            </Link>
            <span className="text-sm text-gray-400">Transactions</span>
          </div>
          <Link
            href="/blocks"
            className="text-sm text-gray-500 hover:text-blue-600"
          >
            Blocks
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-4">
          <h1 className="text-xl font-semibold text-gray-900">Transactions</h1>
          <p className="mt-1 text-sm text-gray-500">
            Browse confirmed Base transactions from newest to oldest.
          </p>
        </div>

        {error && (
          <Card className="mb-6 border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">{error}</p>
          </Card>
        )}

        <Card>
          {loading ? (
            <div className="py-12 text-center text-gray-500">
              Loading transactions...
            </div>
          ) : (
            <TransactionTable
              transactions={asTableItems(transactions)}
              emptyMessage="No confirmed transactions found"
            />
          )}

          {!loading && (
            <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
              <span className="text-sm text-gray-500">
                {transactions.length.toLocaleString()} transactions loaded
              </span>
              {nextCursor && (
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="text-sm font-medium text-blue-600 hover:underline disabled:cursor-wait disabled:opacity-50"
                >
                  {loadingMore ? "Loading..." : "Load older transactions →"}
                </button>
              )}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
