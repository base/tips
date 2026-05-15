"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface PageProps {
  params: Promise<{ hash: string }>;
}

interface LogEntry {
  address: string;
  topics: string[];
  data: string;
  logIndex: number;
}

interface TxDetail {
  hash: string;
  blockHash: string;
  blockNumber: string;
  timestamp: string | null;
  from: string;
  to: string | null;
  value: string;
  gas: string;
  gasUsed: string | null;
  gasPrice: string;
  effectiveGasPrice: string | null;
  fee: string | null;
  type: number | string | null;
  typeHex?: string | null;
  nonce: string;
  input: string;
  transactionIndex: string;
  status: "ok" | "fail" | "pending";
  contractAddress: string | null;
  logs: LogEntry[];
}

const ERC20_TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

function fmtHexInt(hex: string | null): string {
  if (!hex) return "—";
  try {
    return Number.parseInt(hex, 16).toLocaleString();
  } catch {
    return hex;
  }
}

function weiToEth(hex: string | null): string {
  if (!hex) return "—";
  const n = BigInt(hex);
  if (n === 0n) return "0 ETH";
  const eth = Number(n) / 1e18;
  return `${eth.toFixed(6)} ETH`;
}

function weiToGwei(hex: string | null): string {
  if (!hex) return "—";
  const n = BigInt(hex);
  const gwei = Number(n) / 1e9;
  return `${gwei.toFixed(4)} Gwei`;
}

function tsHumanAndAge(
  hex: string | null,
): { human: string; age: string } | null {
  if (!hex) return null;
  const ts = Number.parseInt(hex, 16);
  const date = new Date(ts * 1000);
  const seconds = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  const age =
    seconds < 60
      ? `${seconds}s ago`
      : seconds < 3600
        ? `${Math.floor(seconds / 60)}m ago`
        : seconds < 86400
          ? `${Math.floor(seconds / 3600)}h ago`
          : `${Math.floor(seconds / 86400)}d ago`;
  return { human: date.toLocaleString(), age };
}

function shortHash(h: string, n = 12): string {
  if (!h || h.length <= n + 4) return h;
  return `${h.slice(0, n)}…${h.slice(-4)}`;
}

const TYPE_BY_HEX: Record<string, string> = {
  "0x0": "Legacy",
  "0x1": "EIP-2930 (Access List)",
  "0x2": "EIP-1559",
  "0x3": "EIP-4844 (Blob)",
  "0x4": "EIP-7702 (Set Code)",
  "0x7e": "Deposit (OP-stack)",
};

const TYPE_BY_NAME: Record<string, { hex: string; label: string }> = {
  legacy: { hex: "0x0", label: "Legacy" },
  eip2930: { hex: "0x1", label: "EIP-2930 (Access List)" },
  eip1559: { hex: "0x2", label: "EIP-1559" },
  eip4844: { hex: "0x3", label: "EIP-4844 (Blob)" },
  eip7702: { hex: "0x4", label: "EIP-7702 (Set Code)" },
  deposit: { hex: "0x7e", label: "Deposit (OP-stack)" },
};

function txTypeLabel(
  type: number | string | null,
  typeHex: string | null,
): { hex: string; label: string } | null {
  if (typeof type === "string" && TYPE_BY_NAME[type]) return TYPE_BY_NAME[type];
  if (typeof type === "number") {
    const hex = `0x${type.toString(16)}`;
    return { hex, label: TYPE_BY_HEX[hex] ?? "Unknown" };
  }
  if (typeHex) {
    return { hex: typeHex, label: TYPE_BY_HEX[typeHex] ?? "Unknown" };
  }
  return null;
}

function decodeErc20Transfer(log: LogEntry) {
  if (log.topics[0] !== ERC20_TRANSFER_TOPIC || log.topics.length < 3)
    return null;
  return {
    token: log.address,
    from: `0x${log.topics[1].slice(26)}`,
    to: `0x${log.topics[2].slice(26)}`,
    amount: log.data && log.data !== "0x" ? BigInt(log.data).toString() : "0",
  };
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
  const tsInfo = tx ? tsHumanAndAge(tx.timestamp) : null;
  const inputBytes =
    tx?.input && tx.input !== "0x" ? (tx.input.length - 2) / 2 : 0;
  const selector =
    tx?.input && tx.input.length >= 10 ? tx.input.slice(0, 10) : null;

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
        <h1>Transaction</h1>
        {loading && <p className="muted">Loading…</p>}
        {error && <div className="empty">{error}</div>}
        {tx && (
          <>
            <p className="hash">
              <code>{tx.hash}</code>
            </p>

            <dl className="detail">
              <dt>Block</dt>
              <dd>
                <Link href={`/explorer/block/${tx.blockHash}`}>
                  {blockNum?.toLocaleString()}
                </Link>
              </dd>
              {tsInfo && (
                <>
                  <dt>Timestamp</dt>
                  <dd>
                    {tsInfo.human} <span className="dim">({tsInfo.age})</span>
                  </dd>
                </>
              )}
              <dt>Status</dt>
              <dd>
                <span className={`status-${tx.status}`}>
                  {tx.status === "ok"
                    ? "success"
                    : tx.status === "fail"
                      ? "failed"
                      : "pending"}
                </span>
              </dd>
              {(() => {
                const tt = txTypeLabel(tx.type, tx.typeHex ?? null);
                if (!tt) return null;
                return (
                  <>
                    <dt>Type</dt>
                    <dd>
                      <code>{tt.hex}</code>{" "}
                      <span className="dim">({tt.label})</span>
                    </dd>
                  </>
                );
              })()}
              <dt>From</dt>
              <dd>
                <code>
                  <Link href={`/explorer/address/${tx.from}`}>{tx.from}</Link>
                </code>
              </dd>
              <dt>To</dt>
              <dd>
                {tx.to ? (
                  <code>
                    <Link href={`/explorer/address/${tx.to}`}>{tx.to}</Link>
                  </code>
                ) : tx.contractAddress ? (
                  <>
                    <em>contract created:</em>{" "}
                    <code>
                      <Link href={`/explorer/address/${tx.contractAddress}`}>
                        {tx.contractAddress}
                      </Link>
                    </code>
                  </>
                ) : (
                  <em>(contract create, not yet mined)</em>
                )}
              </dd>
              <dt>Value</dt>
              <dd>{weiToEth(tx.value)}</dd>
              <dt>Nonce</dt>
              <dd>{Number.parseInt(tx.nonce, 16).toString()}</dd>
              {tx.fee && (
                <>
                  <dt>Fee</dt>
                  <dd>{weiToEth(tx.fee)}</dd>
                </>
              )}
              <dt>Gas limit</dt>
              <dd>{fmtHexInt(tx.gas)}</dd>
              {tx.gasUsed && (
                <>
                  <dt>Gas used</dt>
                  <dd>
                    {fmtHexInt(tx.gasUsed)} {(() => {
                      const used = Number.parseInt(tx.gasUsed, 16);
                      const limit = Number.parseInt(tx.gas, 16);
                      if (!limit) return null;
                      const pct = ((used / limit) * 100).toFixed(1);
                      return <span className="dim">({pct}% of limit)</span>;
                    })()}
                  </dd>
                </>
              )}
              {tx.effectiveGasPrice && (
                <>
                  <dt>Effective gas price</dt>
                  <dd>{weiToGwei(tx.effectiveGasPrice)}</dd>
                </>
              )}
              {selector && (
                <>
                  <dt>Selector</dt>
                  <dd>
                    <code>{selector}</code>
                  </dd>
                </>
              )}
              <dt>Input</dt>
              <dd>
                {inputBytes === 0 ? (
                  <em>(empty)</em>
                ) : (
                  <>
                    <span className="dim small">{inputBytes} bytes</span>
                    <pre className="raw">
                      <code>{tx.input}</code>
                    </pre>
                  </>
                )}
              </dd>
            </dl>

            <h2>Logs ({tx.logs.length})</h2>
            {tx.logs.length === 0 ? (
              <p className="empty">No logs emitted.</p>
            ) : (
              tx.logs.map((log) => {
                const transfer = decodeErc20Transfer(log);
                return (
                  <div key={log.logIndex} className="log">
                    <div className="log-header">
                      <span className="log-index">#{log.logIndex}</span>
                      <code>
                        <Link href={`/explorer/address/${log.address}`}>
                          {shortHash(log.address, 8)}
                        </Link>
                      </code>
                      {transfer && (
                        <span className="event-badge">Transfer</span>
                      )}
                    </div>
                    {transfer && (
                      <dl className="decoded-event">
                        <dt>Token</dt>
                        <dd>
                          <code>
                            <Link href={`/explorer/address/${transfer.token}`}>
                              {shortHash(transfer.token, 8)}
                            </Link>
                          </code>
                        </dd>
                        <dt>From</dt>
                        <dd>
                          <code>
                            <Link href={`/explorer/address/${transfer.from}`}>
                              {transfer.from}
                            </Link>
                          </code>
                        </dd>
                        <dt>To</dt>
                        <dd>
                          <code>
                            <Link href={`/explorer/address/${transfer.to}`}>
                              {transfer.to}
                            </Link>
                          </code>
                        </dd>
                        <dt>Amount</dt>
                        <dd>
                          <code>{transfer.amount}</code>{" "}
                          <span className="dim">raw token units</span>
                        </dd>
                      </dl>
                    )}
                    <ul className="topics">
                      {log.topics.map((t, i) => (
                        <li key={`${log.logIndex}-t-${i}`}>
                          <code>{t}</code>
                        </li>
                      ))}
                    </ul>
                    {log.data && log.data !== "0x" && (
                      <>
                        <div className="dim small" style={{ marginTop: 6 }}>
                          Data ({(log.data.length - 2) / 2} bytes)
                        </div>
                        <pre className="raw">
                          <code>{log.data}</code>
                        </pre>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}
      </main>
    </>
  );
}
