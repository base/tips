"use client";

import Link from "next/link";
import { useState } from "react";
import type { BundleEvent } from "@/lib/transaction-data";

function EventChip({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <span
      className="inline-flex items-center rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs font-medium text-gray-600"
    >
      {children}
    </span>
  );
}

function EventMarker({
  success,
  isLast,
}: {
  success: boolean;
  isLast: boolean;
}) {
  return (
    <div className="relative flex w-7 shrink-0 justify-center">
      {!isLast && <div className="absolute bottom-0 top-7 w-px bg-gray-200" />}
      <div
        className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border bg-white ${
          success ? "border-emerald-200" : "border-gray-200"
        }`}
      >
        <div
          className={`h-2 w-2 rounded-full ${
            success ? "bg-emerald-500" : "bg-gray-400"
          }`}
        />
      </div>
    </div>
  );
}

function metadataChips(event: BundleEvent) {
  return [
    event.data.producer ? `source: ${event.data.producer}` : null,
    event.data.target ? `target: ${event.data.target}` : null,
    event.data.reason ? `reason: ${event.data.reason}` : null,
  ].filter((value): value is string => value !== null);
}

function formatLatency(milliseconds: number): string {
  if (milliseconds < 1000) {
    return `${Math.round(milliseconds)} ms`;
  }
  return `${(milliseconds / 1000).toFixed(2)} s`;
}

function BlockFlashblockContext({ event }: { event: BundleEvent }) {
  const blockNumber = event.data.block_number;
  const flashblockIndex = event.data.flashblock_index;

  if (blockNumber === undefined && flashblockIndex === undefined) {
    return null;
  }

  const label = [
    blockNumber !== undefined ? `Block #${blockNumber}` : null,
    flashblockIndex !== undefined ? `FB${flashblockIndex}` : null,
  ]
    .filter((value): value is string => value !== null)
    .join(" · ");

  const className =
    "mt-1 inline-flex text-xs font-medium text-gray-500 tabular-nums";

  if (event.data.block_hash) {
    return (
      <Link
        href={`/block/${event.data.block_hash}`}
        className={`${className} hover:text-blue-600 hover:underline`}
      >
        {label}
      </Link>
    );
  }

  return <span className={className}>{label}</span>;
}

function JsonToggle({
  expanded,
  onClick,
}: {
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-600 shadow-sm transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-900"
      aria-expanded={expanded}
    >
      <svg
        className={`h-3.5 w-3.5 transition-transform ${
          expanded ? "rotate-90" : ""
        }`}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <title>Toggle JSON</title>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 5l7 7-7 7"
        />
      </svg>
      <svg
        className="h-3.5 w-3.5 text-gray-400"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <title>JSON</title>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M8 9l-3 3 3 3m8-6 3 3-3 3M14 5l-4 14"
        />
      </svg>
      JSON
    </button>
  );
}

export function EventHistoryRow({
  event,
  isLast,
  startTimestamp,
  highlightIncluded = false,
}: {
  event: BundleEvent;
  isLast: boolean;
  startTimestamp: number;
  highlightIncluded?: boolean;
}) {
  const [jsonExpanded, setJsonExpanded] = useState(false);
  const success =
    highlightIncluded &&
    (event.event === "BUILDER_INCLUDED" ||
      event.event === "BUILDER_FLASHBLOCK_PUBLISHED");
  const chips = metadataChips(event);
  const elapsedMs = event.data.timestamp - startTimestamp;

  return (
    <div className="flex gap-3">
      <EventMarker success={success} isLast={isLast} />
      <div className="min-w-0 flex-1 pb-5">
        <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm transition-colors hover:border-gray-300 hover:bg-gray-50/40">
          <div className="grid gap-3 lg:grid-cols-[minmax(12rem,1.1fr)_minmax(12rem,1fr)_auto] lg:items-start">
            <div className="min-w-0">
              <div
                className={`break-words text-sm font-semibold ${
                  success ? "text-emerald-700" : "text-gray-900"
                }`}
              >
                {event.event}
              </div>
              <BlockFlashblockContext event={event} />
            </div>
            <div className="flex min-w-0 flex-wrap items-start gap-2">
              {chips.map((chip) => (
                <EventChip key={chip}>{chip}</EventChip>
              ))}
            </div>
            <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
              <time className="text-xs font-medium text-gray-500 tabular-nums sm:text-sm">
                {elapsedMs > 0
                  ? `T + ${formatLatency(elapsedMs)}`
                  : event.data.timestamp
                    ? new Date(event.data.timestamp).toLocaleString()
                    : "-"}
              </time>
              {event.data.originalEvent !== undefined && (
                <JsonToggle
                  expanded={jsonExpanded}
                  onClick={() => setJsonExpanded((value) => !value)}
                />
              )}
            </div>
          </div>
          {event.data.originalEvent !== undefined && jsonExpanded && (
            <pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-gray-950 p-3 text-xs text-gray-100">
              {JSON.stringify(event.data.originalEvent, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
