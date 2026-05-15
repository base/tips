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
        <h1>Block {num !== null ? num.toLocaleString() : ""}</h1>
        {block && (
          <p className="hash">
            <code>{block.hash}</code>
          </p>
        )}
        {loading && <p className="muted">Loading…</p>}
        {error && <div className="empty">{error}</div>}
        {block && (
          <>
            <dl className="detail">
              <dt>Number</dt>
              <dd>{num?.toLocaleString()}</dd>
              <dt>Timestamp</dt>
              <dd>{ts}</dd>
              <dt>Miner</dt>
              <dd>
                <code>
                  <Link href={`/explorer/address/${block.miner}`}>
                    {block.miner}
                  </Link>
                </code>
              </dd>
              <dt>Parent</dt>
              <dd>
                {num && num > 0 ? (
                  <code>
                    <Link href={`/explorer/block/${block.parentHash}`}>
                      {block.parentHash}
                    </Link>
                  </code>
                ) : (
                  <code>{block.parentHash}</code>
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
              <p className="empty">No transactions in this block.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th>Hash</th>
                  </tr>
                </thead>
                <tbody>
                  {block.transactions.map((txHash, i) => (
                    <tr key={txHash}>
                      <td className="muted">{i}</td>
                      <td>
                        <code>
                          <Link href={`/explorer/tx/${txHash}`}>{txHash}</Link>
                        </code>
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
