"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface BlockRow {
  number: number;
  hash: string;
  timestamp: number;
  tx_count: number;
  gas_used: number;
}

interface TxRow {
  hash: string;
  block_num: number;
  from_addr: string;
  to_addr: string | null;
  value: string;
  status: number;
}

interface Stats {
  blocks: number;
  txs: number;
  addresses: number;
}

function timeAgo(ts: number): string {
  const s = Math.floor(Date.now() / 1000 - ts);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

const HOME_URL =
  typeof window !== "undefined" &&
  window.location.hostname === "explorer.vibes.base.org"
    ? "https://vibes.base.org"
    : "/";

const FAUCET_URL =
  typeof window !== "undefined" &&
  window.location.hostname === "explorer.vibes.base.org"
    ? "https://faucet.vibes.base.org"
    : "/faucet";

function classifyQuery(
  q: string,
): { kind: "block" | "tx" | "address"; value: string } | null {
  const v = q.trim();
  if (!v) return null;
  // 0x-prefixed: 40 hex chars = address, 64 hex chars = hash (block or tx)
  if (/^0x[a-fA-F0-9]{40}$/.test(v)) return { kind: "address", value: v };
  if (/^0x[a-fA-F0-9]{64}$/.test(v)) return { kind: "tx", value: v }; // try tx first; falls through to block on 404
  // Plain integer = block number
  if (/^\d+$/.test(v)) return { kind: "block", value: v };
  return null;
}

function SearchBar() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cls = classifyQuery(query);
    if (!cls) {
      setError("Enter a block number, block hash, tx hash, or address");
      return;
    }
    if (cls.kind === "address") {
      router.push(`/explorer/address/${cls.value}`);
      return;
    }
    if (cls.kind === "block") {
      router.push(`/explorer/block/${cls.value}`);
      return;
    }
    // 64-char hash: try tx first; if not found, try as block hash
    try {
      const res = await fetch(`/api/vibenet/explorer/tx/${cls.value}`);
      if (res.ok) {
        router.push(`/explorer/tx/${cls.value}`);
      } else {
        router.push(`/explorer/block/${cls.value}`);
      }
    } catch {
      router.push(`/explorer/block/${cls.value}`);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex gap-2">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Block number, block hash, tx hash, or address"
        className="flex-1 px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-blue-500 font-mono"
      />
      <button
        type="submit"
        className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
      >
        Search
      </button>
      {error && <p className="text-xs text-red-400 absolute mt-12">{error}</p>}
    </form>
  );
}

export default function ExplorerPage() {
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [txs, setTxs] = useState<TxRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [blocksRes, statsRes] = await Promise.all([
        fetch("/api/vibenet/explorer/blocks").then((r) => r.json()),
        fetch("/api/vibenet/explorer/stats").then((r) => r.json()),
      ]);
      setBlocks(blocksRes.blocks ?? []);
      setTxs(blocksRes.txs ?? []);
      setStats(statsRes);
      setLoading(false);
    };
    load().catch(() => setLoading(false));
    const t = setInterval(load, 5_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0b0f] text-gray-100">
      <header className="border-b border-white/10 px-6 h-14 flex items-center justify-between max-w-6xl mx-auto">
        <a href={HOME_URL} className="font-semibold text-white">
          base vibenet
        </a>
        <nav className="flex items-center gap-6 text-sm text-gray-400">
          <a href={HOME_URL} className="hover:text-white transition-colors">
            Home
          </a>
          <a
            href={FAUCET_URL}
            target="_blank"
            rel="noopener"
            className="hover:text-white transition-colors"
          >
            Faucet ↗
          </a>
          <span className="text-white">Explorer</span>
        </nav>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <SearchBar />

        {stats && (
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Blocks", value: stats.blocks.toLocaleString() },
              { label: "Transactions", value: stats.txs.toLocaleString() },
              { label: "Addresses", value: stats.addresses.toLocaleString() },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-lg border border-white/10 bg-white/5 p-5"
              >
                <div className="text-xs text-gray-500 mb-1">{s.label}</div>
                <div className="text-2xl font-semibold text-white">
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
              Latest Blocks
            </h2>
            <div className="rounded-lg border border-white/10 overflow-hidden">
              {loading ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  Indexing…
                </div>
              ) : blocks.length === 0 ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  No blocks yet
                </div>
              ) : (
                blocks.slice(0, 10).map((b, i) => (
                  <Link
                    key={b.hash}
                    href={`/explorer/block/${b.hash}`}
                    className={`flex items-center gap-4 px-4 py-3 hover:bg-white/5 transition-colors ${i < blocks.length - 1 ? "border-b border-white/10" : ""}`}
                  >
                    <div className="w-8 h-8 rounded bg-blue-900/50 flex items-center justify-center text-blue-300 text-xs font-mono shrink-0">
                      B
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-white">
                        #{b.number.toLocaleString()}
                      </div>
                      <div className="text-xs text-gray-500 font-mono truncate">
                        {b.hash.slice(0, 18)}…
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs text-gray-300">
                        {b.tx_count} txns
                      </div>
                      <div className="text-xs text-gray-500">
                        {timeAgo(b.timestamp)}
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
              Latest Transactions
            </h2>
            <div className="rounded-lg border border-white/10 overflow-hidden">
              {loading ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  Indexing…
                </div>
              ) : txs.length === 0 ? (
                <div className="py-8 text-center text-gray-500 text-sm">
                  No transactions yet
                </div>
              ) : (
                txs.slice(0, 10).map((tx, i) => (
                  <Link
                    key={tx.hash}
                    href={`/explorer/tx/${tx.hash}`}
                    className={`flex items-center gap-4 px-4 py-3 hover:bg-white/5 transition-colors ${i < txs.length - 1 ? "border-b border-white/10" : ""}`}
                  >
                    <div
                      className={`w-8 h-8 rounded flex items-center justify-center text-xs font-mono shrink-0 ${tx.status === 1 ? "bg-green-900/50 text-green-300" : "bg-red-900/50 text-red-300"}`}
                    >
                      T
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-mono text-gray-300 truncate">
                        {tx.hash.slice(0, 18)}…
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        {tx.from_addr.slice(0, 10)}…
                        {tx.to_addr
                          ? ` → ${tx.to_addr.slice(0, 10)}…`
                          : " (create)"}
                      </div>
                    </div>
                    <div className="text-xs text-gray-400 shrink-0">
                      #{tx.block_num.toLocaleString()}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
