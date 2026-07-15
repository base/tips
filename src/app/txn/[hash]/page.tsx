"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { TransactionHistoryResponse } from "@/app/api/txn/[hash]/route";
import { EventHistoryRow } from "@/app/event-history-row";
import { formatEth, formatGwei, formatInteger } from "@/lib/explorer-format";
import type { BundleEvent, MeterBundleResponse } from "@/lib/transaction-data";

interface PageProps {
  params: Promise<{ hash: string }>;
}

const BLOCK_EXPLORER_URL = process.env.NEXT_PUBLIC_BLOCK_EXPLORER_URL;

function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

function shortHash(value: string): string {
  return `${value.slice(0, 10)}...${value.slice(-8)}`;
}

function formatHexInteger(value: string | null | undefined): string {
  if (!value) return "-";
  try {
    return BigInt(value).toLocaleString();
  } catch {
    return "-";
  }
}

function SourceBadge({ label, state }: { label: string; state: string }) {
  const positive = state === "available";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        positive
          ? "bg-emerald-50 text-emerald-700"
          : "bg-gray-100 text-gray-600"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          positive ? "bg-emerald-500" : "bg-gray-400"
        }`}
      />
      {label}: {state.replaceAll("_", " ")}
    </span>
  );
}

function ChainCard({
  data,
}: {
  data: NonNullable<TransactionHistoryResponse["chain"]>;
}) {
  const receipt = data.receipt;
  const included = receipt !== null;
  const succeeded = receipt?.status === "success";
  const blockHash = receipt?.blockHash ?? data.transaction.blockHash;
  const blockNumberValue = receipt?.blockNumber ?? data.transaction.blockNumber;

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <div>
          <h2 className="font-semibold text-gray-900">On-chain status</h2>
          <p className="mt-1 text-xs text-gray-500">
            Independently queried from the execution RPC
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            !included
              ? "bg-amber-50 text-amber-700"
              : succeeded
                ? "bg-emerald-50 text-emerald-700"
                : "bg-red-50 text-red-700"
          }`}
        >
          {!included ? "Pending receipt" : succeeded ? "Succeeded" : "Reverted"}
        </span>
      </div>
      <div className="grid gap-4 px-5 py-4 text-sm sm:grid-cols-3">
        <div>
          <div className="text-xs text-gray-500">Block</div>
          {blockHash ? (
            <Link
              href={`/block/${blockHash}`}
              className="mt-1 block font-mono text-blue-600 hover:underline"
            >
              #{formatHexInteger(blockNumberValue)}
            </Link>
          ) : (
            <div className="mt-1 text-gray-900">Pending</div>
          )}
        </div>
        <div>
          <div className="text-xs text-gray-500">Transaction index</div>
          <div className="mt-1 text-gray-900">
            {formatHexInteger(
              receipt?.transactionIndex ?? data.transaction.transactionIndex,
            )}
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Gas used</div>
          <div className="mt-1 font-mono text-gray-900">
            {formatHexInteger(receipt?.gasUsed)}
          </div>
        </div>
      </div>
      {BLOCK_EXPLORER_URL && (
        <div className="border-t border-gray-100 px-5 py-3">
          <a
            href={`${BLOCK_EXPLORER_URL}/tx/${data.transaction.hash}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium text-blue-600 hover:underline"
          >
            View on block explorer ↗
          </a>
        </div>
      )}
    </Card>
  );
}

function simulationMeter(history: BundleEvent[]): MeterBundleResponse | null {
  const simulationEvent = [...history]
    .reverse()
    .find(
      (event) =>
        event.event === "SIMULATION_SUCCEEDED" &&
        event.data.bundle?.meter_bundle_response,
    );
  if (simulationEvent?.data.bundle?.meter_bundle_response) {
    return simulationEvent.data.bundle.meter_bundle_response;
  }

  const fallbackEvent = [...history]
    .reverse()
    .find((event) => event.data.bundle?.meter_bundle_response);
  return fallbackEvent?.data.bundle?.meter_bundle_response ?? null;
}

function SimulationCard({ meter }: { meter: MeterBundleResponse | null }) {
  if (!meter) {
    return (
      <Card>
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h2 className="font-semibold text-gray-900">Simulation results</h2>
            <p className="mt-1 text-xs text-gray-500">
              Audit or archive metering data for this transaction
            </p>
          </div>
          <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
            Unavailable
          </span>
        </div>
        <div className="px-5 py-6 text-sm text-gray-500">
          No simulation result is available from the configured sources.
        </div>
      </Card>
    );
  }

  const executionTimeUs = meter.results.reduce(
    (sum, result) => sum + result.executionTimeUs,
    0,
  );
  const stateRootTimeUs = meter.stateRootTimeUs ?? 0;
  const totalTimeUs = executionTimeUs + stateRootTimeUs;
  const accountTrieNodes =
    (meter.stateRootAccountLeafCount ?? 0) +
    (meter.stateRootAccountBranchCount ?? 0);
  const storageTrieNodes =
    (meter.stateRootStorageLeafCount ?? 0) +
    (meter.stateRootStorageBranchCount ?? 0);

  return (
    <Card>
      <div className="border-b border-gray-100 px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">Simulation results</h2>
            <p className="mt-1 text-xs text-gray-500">
              Metering data from Audit or the legacy archive
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            Available
          </span>
        </div>
      </div>
      <div className="grid gap-6 px-5 py-5 sm:grid-cols-3">
        <div>
          <div className="text-xs text-gray-500">Execution</div>
          <div className="mt-1 text-xl font-semibold text-gray-900">
            {formatInteger(executionTimeUs)}μs
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-500">State root</div>
          <div className="mt-1 text-xl font-semibold text-gray-900">
            {formatInteger(stateRootTimeUs)}μs
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Total time</div>
          <div className="mt-1 text-xl font-semibold text-gray-900">
            {formatInteger(totalTimeUs)}μs
          </div>
        </div>
      </div>
      {(accountTrieNodes > 0 || storageTrieNodes > 0) && (
        <div className="grid grid-cols-2 gap-6 border-t border-gray-100 px-5 py-4">
          <div>
            <div className="text-xs text-gray-500">Account trie nodes</div>
            <div className="mt-1 text-lg font-semibold text-gray-900">
              {formatInteger(accountTrieNodes)}
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Storage trie nodes</div>
            <div className="mt-1 text-lg font-semibold text-gray-900">
              {formatInteger(storageTrieNodes)}
            </div>
          </div>
        </div>
      )}
      <div className="grid gap-3 border-t border-gray-100 bg-gray-50/50 px-5 py-4 text-xs sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <span className="text-gray-500">Total gas</span>
          <span className="ml-2 font-medium text-gray-900">
            {formatInteger(meter.totalGasUsed)}
          </span>
        </div>
        <div>
          <span className="text-gray-500">Gas price</span>
          <span className="ml-2 font-medium text-gray-900">
            {formatGwei(meter.bundleGasPrice)}
          </span>
        </div>
        <div>
          <span className="text-gray-500">Gas fees</span>
          <span className="ml-2 font-medium text-gray-900">
            {formatEth(meter.gasFees)}
          </span>
        </div>
        <div>
          <span className="text-gray-500">Coinbase diff</span>
          <span className="ml-2 font-medium text-gray-900">
            {formatEth(meter.coinbaseDiff)}
          </span>
        </div>
        <div>
          <span className="text-gray-500">State block</span>
          <span className="ml-2 font-medium text-gray-900">
            #{formatInteger(meter.stateBlockNumber)}
          </span>
        </div>
      </div>
    </Card>
  );
}

export default function TransactionPage({ params }: PageProps) {
  const [hash, setHash] = useState<string>("");
  const [data, setData] = useState<TransactionHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    params.then((resolvedParams) => setHash(resolvedParams.hash));
  }, [params]);

  useEffect(() => {
    if (!hash) return;

    const fetchData = async () => {
      try {
        const response = await fetch(`/api/txn/${hash}`);
        if (!response.ok) {
          if (response.status === 404) {
            setError("Transaction not found");
          } else {
            setError("Failed to fetch transaction data");
          }
          return;
        }
        setData((await response.json()) as TransactionHistoryResponse);
        setError(null);
      } catch {
        setError("Failed to fetch transaction data");
        setData(null);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [hash]);

  if (!hash || (loading && !data)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="flex items-center gap-3 text-gray-600">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          Loading transaction...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
              title="Back to search"
            >
              ←
            </Link>
            <div className="h-6 w-px bg-gray-200" />
            <Link
              href="/"
              className="font-semibold text-gray-900 transition-colors hover:text-blue-600"
            >
              TIPS
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <code className="max-w-[16rem] truncate rounded bg-gray-100 px-2 py-1 font-mono text-xs text-gray-600 sm:max-w-none">
              {hash}
            </code>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-6 py-8">
        <section>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-blue-600">Transaction</p>
              <h1 className="mt-1 break-all font-mono text-xl font-semibold text-gray-900">
                {hash}
              </h1>
            </div>
            {BLOCK_EXPLORER_URL && (
              <a
                href={`${BLOCK_EXPLORER_URL}/tx/${hash}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:border-gray-300 hover:text-gray-900"
              >
                Explorer ↗
              </a>
            )}
          </div>
          {loading && data && (
            <p className="mt-2 text-xs text-gray-500">Refreshing...</p>
          )}
        </section>

        {error && (
          <Card className="border-red-200 bg-red-50 p-6">
            <h2 className="font-medium text-red-900">
              Unable to load transaction
            </h2>
            <p className="mt-1 text-sm text-red-700">{error}</p>
          </Card>
        )}

        {data && (
          <>
            {data.chain && <ChainCard data={data.chain} />}
            <SimulationCard meter={simulationMeter(data.history)} />

            <section>
              <h2 className="mb-4 text-base font-semibold text-gray-900">
                Audit and archive timeline
              </h2>
              <Card className="p-6">
                {data.history.length > 0 ? (
                  data.history.map((event, index) => (
                    <EventHistoryRow
                      key={`${event.event}-${event.data.key ?? index}`}
                      event={event}
                      isLast={index === data.history.length - 1}
                      startTimestamp={
                        data.history[0]?.data.timestamp ?? event.data.timestamp
                      }
                      highlightIncluded
                    />
                  ))
                ) : (
                  <div className="py-8 text-center text-sm text-gray-500">
                    No journal or archive events are available for this
                    transaction.
                  </div>
                )}
              </Card>
            </section>

            <footer className="border-t border-gray-200 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-gray-700">
                    Data provenance
                  </h2>
                  <p className="mt-1 text-xs text-gray-500">
                    These sources answer different questions and may be
                    available independently.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <SourceBadge label="Audit" state={data.coverage.audit} />
                  <SourceBadge label="Chain" state={data.coverage.chain} />
                  <SourceBadge label="Archive" state={data.coverage.archive} />
                  <SourceBadge
                    label="Block journal"
                    state={data.coverage.block_events}
                  />
                </div>
              </div>
              <div className="mt-4 grid gap-4 text-xs text-gray-500 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <div className="font-medium text-gray-700">Audit</div>
                  <p className="mt-1">
                    Persisted transaction and proxy lifecycle events.
                  </p>
                </div>
                <div>
                  <div className="font-medium text-gray-700">Chain</div>
                  <p className="mt-1">
                    Execution RPC transaction and receipt; proves inclusion.
                  </p>
                </div>
                <div>
                  <div className="font-medium text-gray-700">Archive</div>
                  <p className="mt-1">
                    Legacy S3 metadata and bundle history during migration.
                  </p>
                </div>
                <div>
                  <div className="font-medium text-gray-700">Block journal</div>
                  <p className="mt-1">
                    Audit block events matched to this transaction after RPC
                    lookup.
                  </p>
                </div>
              </div>
              {data.bundle_ids.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-200 pt-4 text-xs">
                  <span className="font-medium text-gray-700">Bundle keys</span>
                  {data.bundle_ids.map((bundleId) => (
                    <code
                      key={bundleId}
                      className="rounded bg-gray-100 px-2 py-1 font-mono text-gray-700"
                    >
                      {shortHash(bundleId)}
                    </code>
                  ))}
                </div>
              )}
              {data.chain?.receipt &&
                data.coverage.block_events !== "available" && (
                  <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    On-chain inclusion is confirmed independently, but the audit
                    journal has no matching block-correlation event.
                  </p>
                )}
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
