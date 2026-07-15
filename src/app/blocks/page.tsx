"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BlockTable } from "@/components/explorer-tables";
import type { BlocksResponse } from "@/lib/block-list";

const PAGE_LIMIT = 25;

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

export default function BlocksPage() {
  const [cursor, setCursor] = useState<string | null>(null);
  const [data, setData] = useState<BlocksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCursor(new URLSearchParams(window.location.search).get("cursor"));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ limit: String(PAGE_LIMIT) });
    if (cursor !== null) query.set("cursor", cursor);

    setLoading(true);
    setError(null);
    fetch(`/api/blocks?${query.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? "Failed to fetch blocks");
        }
        return response.json() as Promise<BlocksResponse>;
      })
      .then(setData)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") {
          return;
        }
        setError(
          reason instanceof Error ? reason.message : "Failed to fetch blocks",
        );
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [cursor]);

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
            <span className="text-sm text-gray-400">Blocks</span>
          </div>
          <Link
            href="/txs"
            className="text-sm text-gray-500 hover:text-blue-600"
          >
            Transactions
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Blocks</h1>
            <p className="mt-1 text-sm text-gray-500">
              Browse recent Base blocks and their execution limits.
            </p>
          </div>
          {cursor !== null && (
            <Link
              href="/blocks"
              className="text-sm text-blue-600 hover:underline"
            >
              Latest blocks
            </Link>
          )}
        </div>

        {error && (
          <Card className="mb-6 border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">{error}</p>
          </Card>
        )}

        <Card>
          {loading ? (
            <div className="py-12 text-center text-gray-500">
              Loading blocks...
            </div>
          ) : data && data.blocks.length > 0 ? (
            <BlockTable blocks={data.blocks} />
          ) : (
            <div className="py-12 text-center text-gray-500">
              No blocks available
            </div>
          )}

          {data && (
            <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3 text-sm">
              <span className="text-gray-500">
                {data.blocks.length > 0
                  ? `Blocks ${data.blocks[0]?.number.toLocaleString()}–${data.blocks.at(-1)?.number.toLocaleString()}`
                  : "No blocks"}
              </span>
              {data.page.nextCursor !== null && (
                <Link
                  href={`/blocks?cursor=${data.page.nextCursor}`}
                  className="font-medium text-blue-600 hover:underline"
                >
                  Older blocks →
                </Link>
              )}
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}
