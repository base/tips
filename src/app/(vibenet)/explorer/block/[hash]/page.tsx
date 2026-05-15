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

  const num = block ? Number.parseInt(block.number, 16) : null;
  const ts = block
    ? new Date(Number.parseInt(block.timestamp, 16) * 1000).toLocaleString()
    : null;

  return (
    <>
      <header className="site-header">
        <a className="brand" href="/explorer">
          <span className="brand-mark" aria-hidden="true" />
          <span>vibescan</span>
        </a>
        <nav className="site-nav">
          <Link href="/explorer">← Back to Explorer</Link>
        </nav>
      </header>

      <main className="wide">
        <h1 className="page-title">
          {num !== null ? `Block #${num.toLocaleString()}` : "Block"}
        </h1>
        {loading && <p className="muted">Loading…</p>}
        {error && <div className="empty">{error}</div>}
        {block && (
          <>
            <dl className="kv">
              <dt>Hash</dt>
              <dd>
                <code className="addr">{block.hash}</code>
              </dd>
              <dt>Number</dt>
              <dd>{num?.toLocaleString()}</dd>
              <dt>Timestamp</dt>
              <dd>{ts}</dd>
              <dt>Miner</dt>
              <dd>
                <Link href={`/explorer/address/${block.miner}`}>
                  <code className="addr">{block.miner}</code>
                </Link>
              </dd>
              <dt>Parent</dt>
              <dd>
                {num && num > 0 ? (
                  <Link href={`/explorer/block/${block.parentHash}`}>
                    <code className="addr">{block.parentHash}</code>
                  </Link>
                ) : (
                  <code className="addr">{block.parentHash}</code>
                )}
              </dd>
              <dt>Gas Used</dt>
              <dd>{Number.parseInt(block.gasUsed, 16).toLocaleString()}</dd>
              <dt>Gas Limit</dt>
              <dd>{Number.parseInt(block.gasLimit, 16).toLocaleString()}</dd>
              <dt>Base Fee</dt>
              <dd>
                {block.baseFeePerGas
                  ? `${Number.parseInt(block.baseFeePerGas, 16).toLocaleString()} wei`
                  : "—"}
              </dd>
            </dl>

            <h2>Transactions ({block.transactions.length})</h2>
            {block.transactions.length === 0 ? (
              <div className="empty">No transactions in this block</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Hash</th>
                  </tr>
                </thead>
                <tbody>
                  {block.transactions.map((txHash, i) => (
                    <tr key={txHash}>
                      <td className="muted">{i}</td>
                      <td>
                        <Link href={`/explorer/tx/${txHash}`}>
                          <code className="addr">{txHash}</code>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </main>
    </>
  );
}
