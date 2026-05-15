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

  const blockNum = tx ? Number.parseInt(tx.blockNumber, 16) : null;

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
        <h1 className="page-title">Transaction</h1>
        {loading && <p className="muted">Loading…</p>}
        {error && <div className="empty">{error}</div>}
        {tx && (
          <>
            {tx.status !== undefined && (
              <p className="subtitle">
                Status:{" "}
                <strong
                  style={{
                    color: tx.status === 1 ? "var(--ok)" : "var(--err)",
                  }}
                >
                  {tx.status === 1 ? "Success" : "Failed"}
                </strong>
              </p>
            )}
            <dl className="kv">
              <dt>Hash</dt>
              <dd>
                <code className="addr">{tx.hash}</code>
              </dd>
              <dt>Block</dt>
              <dd>
                <Link href={`/explorer/block/${tx.blockHash}`}>
                  #{blockNum?.toLocaleString()}
                </Link>
              </dd>
              <dt>From</dt>
              <dd>
                <Link href={`/explorer/address/${tx.from}`}>
                  <code className="addr">{tx.from}</code>
                </Link>
              </dd>
              <dt>To</dt>
              <dd>
                {tx.to ? (
                  <Link href={`/explorer/address/${tx.to}`}>
                    <code className="addr">{tx.to}</code>
                  </Link>
                ) : (
                  <span className="muted">(contract creation)</span>
                )}
              </dd>
              <dt>Value</dt>
              <dd>{weiToEth(tx.value)}</dd>
              <dt>Gas Limit</dt>
              <dd>{Number.parseInt(tx.gas, 16).toLocaleString()}</dd>
              <dt>Gas Price</dt>
              <dd>{Number.parseInt(tx.gasPrice, 16).toLocaleString()} wei</dd>
              <dt>Nonce</dt>
              <dd>{Number.parseInt(tx.nonce, 16).toString()}</dd>
              <dt>Index</dt>
              <dd>{Number.parseInt(tx.transactionIndex, 16).toString()}</dd>
            </dl>

            {tx.input && tx.input !== "0x" && (
              <>
                <h2>Input Data</h2>
                <div
                  className="empty"
                  style={{
                    textAlign: "left",
                    padding: 16,
                    fontFamily: "var(--mono)",
                    fontSize: 12,
                    wordBreak: "break-all",
                    background: "var(--bg-elev)",
                  }}
                >
                  {tx.input}
                </div>
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}
