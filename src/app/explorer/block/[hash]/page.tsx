"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface PageProps {
  params: Promise<{ hash: string }>;
}

interface BlockDetail {
  number: string;
  hash: string;
  parentHash: string;
  timestamp: string;
  miner: string;
  gasUsed: string;
  gasLimit: string;
  baseFeePerGas: string | null;
  transactions: string[];
}

export default function ExplorerBlockPage({ params }: PageProps) {
  const [hash, setHash] = useState("");
  const [block, setBlock] = useState<BlockDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    params.then((p) => setHash(p.hash));
  }, [params]);

  useEffect(() => {
    if (!hash) return;
    setLoading(true);
    fetch(`/api/vibenet/explorer/block/${hash}`)
      .then(async (r) => {
        if (!r.ok)
          throw new Error(
            r.status === 404 ? "Block not found" : "Failed to fetch block",
          );
        return r.json();
      })
      .then(setBlock)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [hash]);

  const num = block ? parseInt(block.number, 16) : null;
  const ts = block
    ? new Date(parseInt(block.timestamp, 16) * 1000).toLocaleString()
    : null;

  return (
    <div className="min-h-screen bg-[#0a0b0f] text-gray-100">
      <header className="border-b border-white/10 px-6 h-14 flex items-center gap-4 max-w-6xl mx-auto">
        <Link
          href="/explorer"
          className="text-gray-400 hover:text-white transition-colors text-sm"
        >
          ← Explorer
        </Link>
        <span className="text-gray-600">/</span>
        <span className="text-sm text-gray-300">
          Block{" "}
          {num !== null ? `#${num.toLocaleString()}` : hash.slice(0, 12) + "…"}
        </span>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {loading && <p className="text-gray-400">Loading…</p>}
        {error && <p className="text-red-400">{error}</p>}
        {block && (
          <div className="space-y-6">
            <h1 className="text-xl font-semibold text-white">
              Block #{num?.toLocaleString()}
            </h1>
            <div className="rounded-lg border border-white/10 overflow-hidden">
              {[
                ["Hash", block.hash],
                ["Number", num?.toLocaleString() ?? "—"],
                ["Timestamp", ts ?? "—"],
                ["Miner", block.miner],
                ["Parent Hash", block.parentHash],
                ["Gas Used", parseInt(block.gasUsed, 16).toLocaleString()],
                ["Gas Limit", parseInt(block.gasLimit, 16).toLocaleString()],
                [
                  "Base Fee",
                  block.baseFeePerGas
                    ? `${parseInt(block.baseFeePerGas, 16)} wei`
                    : "—",
                ],
                ["Transactions", block.transactions.length.toString()],
              ].map(([label, value], i) => (
                <div
                  key={label}
                  className={`flex gap-4 px-5 py-3 ${i % 2 === 0 ? "bg-white/[0.02]" : ""} ${i < 8 ? "border-b border-white/10" : ""}`}
                >
                  <span className="text-sm text-gray-500 w-32 shrink-0">
                    {label}
                  </span>
                  <span className="text-sm font-mono text-gray-200 break-all">
                    {value}
                  </span>
                </div>
              ))}
            </div>

            {block.transactions.length > 0 && (
              <section>
                <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
                  Transactions ({block.transactions.length})
                </h2>
                <div className="rounded-lg border border-white/10 overflow-hidden">
                  {block.transactions.map((txHash, i) => (
                    <Link
                      key={txHash}
                      href={`/explorer/tx/${txHash}`}
                      className={`flex items-center px-5 py-3 hover:bg-white/5 transition-colors ${i < block.transactions.length - 1 ? "border-b border-white/10" : ""}`}
                    >
                      <span className="font-mono text-sm text-blue-400 hover:text-blue-300">
                        {txHash}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
