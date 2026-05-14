"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface PageProps {
  params: Promise<{ hash: string }>;
}

interface TxDetail {
  hash: string;
  blockHash: string;
  blockNumber: string;
  from: string;
  to: string | null;
  value: string;
  gas: string;
  gasPrice: string;
  nonce: string;
  input: string;
  transactionIndex: string;
  status?: number;
}

function weiToEth(hex: string): string {
  const n = BigInt(hex);
  if (n === 0n) return "0 ETH";
  const eth = Number(n) / 1e18;
  return `${eth.toFixed(6)} ETH`;
}

export default function ExplorerTxPage({ params }: PageProps) {
  const [hash, setHash] = useState("");
  const [tx, setTx] = useState<TxDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    params.then((p) => setHash(p.hash));
  }, [params]);

  useEffect(() => {
    if (!hash) return;
    setLoading(true);
    fetch(`/api/vibenet/explorer/tx/${hash}`)
      .then(async (r) => {
        if (!r.ok)
          throw new Error(
            r.status === 404
              ? "Transaction not found"
              : "Failed to fetch transaction",
          );
        return r.json();
      })
      .then(setTx)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [hash]);

  const blockNum = tx ? parseInt(tx.blockNumber, 16) : null;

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
          {hash.slice(0, 14)}…
        </span>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {loading && <p className="text-gray-400">Loading…</p>}
        {error && <p className="text-red-400">{error}</p>}
        {tx && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-semibold text-white">Transaction</h1>
              {tx.status !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded text-xs font-medium ${tx.status === 1 ? "bg-green-900 text-green-300" : "bg-red-900 text-red-300"}`}
                >
                  {tx.status === 1 ? "Success" : "Failed"}
                </span>
              )}
            </div>
            <div className="rounded-lg border border-white/10 overflow-hidden">
              {[
                ["Hash", tx.hash],
                [
                  "Block",
                  blockNum !== null
                    ? `#${blockNum.toLocaleString()}`
                    : tx.blockHash,
                ],
                ["From", tx.from],
                ["To", tx.to ?? "(contract creation)"],
                ["Value", weiToEth(tx.value)],
                ["Gas Limit", parseInt(tx.gas, 16).toLocaleString()],
                ["Gas Price", `${parseInt(tx.gasPrice, 16)} wei`],
                ["Nonce", parseInt(tx.nonce, 16).toString()],
                ["Index", parseInt(tx.transactionIndex, 16).toString()],
              ].map(([label, value], i) => (
                <div
                  key={label}
                  className={`flex gap-4 px-5 py-3 ${i % 2 === 0 ? "bg-white/[0.02]" : ""} ${i < 8 ? "border-b border-white/10" : ""}`}
                >
                  <span className="text-sm text-gray-500 w-28 shrink-0">
                    {label}
                  </span>
                  <span className="text-sm font-mono text-gray-200 break-all">
                    {label === "Block" && blockNum !== null ? (
                      <Link
                        href={`/explorer/block/${tx.blockHash}`}
                        className="text-blue-400 hover:text-blue-300"
                      >
                        {value}
                      </Link>
                    ) : label === "From" ? (
                      <Link
                        href={`/explorer/address/${tx.from}`}
                        className="text-blue-400 hover:text-blue-300"
                      >
                        {value}
                      </Link>
                    ) : label === "To" && tx.to ? (
                      <Link
                        href={`/explorer/address/${tx.to}`}
                        className="text-blue-400 hover:text-blue-300"
                      >
                        {value}
                      </Link>
                    ) : (
                      value
                    )}
                  </span>
                </div>
              ))}
            </div>

            {tx.input && tx.input !== "0x" && (
              <section>
                <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
                  Input Data
                </h2>
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <code className="text-xs font-mono text-gray-400 break-all">
                    {tx.input}
                  </code>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
