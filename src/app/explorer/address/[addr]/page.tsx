"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface PageProps {
  params: Promise<{ addr: string }>;
}

interface ActivityRow {
  tx_hash: string;
  block_num: number;
  role: number;
}

const ROLE_LABELS: Record<number, string> = {
  0: "Sender",
  1: "Recipient",
  2: "Creator",
  3: "Token from",
  4: "Token to",
};

export default function ExplorerAddressPage({ params }: PageProps) {
  const [addr, setAddr] = useState("");
  const [balance, setBalance] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    params.then((p) => setAddr(p.addr));
  }, [params]);

  useEffect(() => {
    if (!addr) return;
    setLoading(true);
    fetch(`/api/vibenet/explorer/address/${addr}`)
      .then((r) => r.json())
      .then((data) => {
        setBalance(data.balance_wei ?? null);
        setActivity(data.activity ?? []);
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, [addr]);

  const ethBalance = balance
    ? (Number(BigInt(balance)) / 1e18).toFixed(6)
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
        <span className="text-sm text-gray-300 font-mono">
          {addr.slice(0, 14)}…
        </span>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-white mb-1">Address</h1>
          <p className="font-mono text-sm text-gray-400 break-all">{addr}</p>
        </div>

        {ethBalance !== null && (
          <div className="rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="text-xs text-gray-500 mb-1">Balance</div>
            <div className="text-2xl font-semibold text-white">
              {ethBalance} ETH
            </div>
          </div>
        )}

        <section>
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
            Activity ({activity.length})
          </h2>
          {loading ? (
            <p className="text-gray-500 text-sm">Loading…</p>
          ) : activity.length === 0 ? (
            <p className="text-gray-500 text-sm">No activity found</p>
          ) : (
            <div className="rounded-lg border border-white/10 overflow-hidden">
              {activity.map((row, i) => (
                <Link
                  key={`${row.tx_hash}-${row.role}`}
                  href={`/explorer/tx/${row.tx_hash}`}
                  className={`flex items-center gap-4 px-5 py-3 hover:bg-white/5 transition-colors ${i < activity.length - 1 ? "border-b border-white/10" : ""}`}
                >
                  <span className="text-xs text-gray-500 w-20 shrink-0">
                    {ROLE_LABELS[row.role] ?? "—"}
                  </span>
                  <span className="font-mono text-sm text-blue-400 hover:text-blue-300 truncate">
                    {row.tx_hash}
                  </span>
                  <span className="text-xs text-gray-500 shrink-0">
                    #{row.block_num.toLocaleString()}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
