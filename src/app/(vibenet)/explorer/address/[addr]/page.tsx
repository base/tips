"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface PageProps {
  params: Promise<{ addr: string }>;
}

interface ActivityRow {
  tx_hash: string;
  block_num: number;
  log_index: number;
  role: number;
  token: string | null;
}

const ROLE_LABELS: Record<number, string> = {
  0: "sender",
  1: "recipient",
  2: "creator",
  3: "token-from",
  4: "token-to",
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
        <h1 className="page-title">Address</h1>
        <p className="subtitle">
          <code>{addr}</code>
        </p>

        <dl className="kv" style={{ marginBottom: 24 }}>
          <dt>Balance</dt>
          <dd>{ethBalance !== null ? `${ethBalance} ETH` : "—"}</dd>
          <dt>Activity</dt>
          <dd>{activity.length} entries indexed</dd>
        </dl>

        <h2>Recent Activity</h2>
        {loading ? (
          <div className="empty">Loading…</div>
        ) : activity.length === 0 ? (
          <div className="empty">No activity found</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Role</th>
                <th>Tx Hash</th>
                <th>Block</th>
                <th>Token</th>
              </tr>
            </thead>
            <tbody>
              {activity.map((row) => (
                <tr key={`${row.tx_hash}-${row.role}-${row.log_index}`}>
                  <td className="muted">{ROLE_LABELS[row.role] ?? row.role}</td>
                  <td>
                    <Link href={`/explorer/tx/${row.tx_hash}`}>
                      <code className="addr">{row.tx_hash}</code>
                    </Link>
                  </td>
                  <td>
                    <Link href={`/explorer/block/${row.block_num}`}>
                      #{row.block_num.toLocaleString()}
                    </Link>
                  </td>
                  <td>
                    {row.token ? (
                      <Link href={`/explorer/address/${row.token}`}>
                        <code className="addr">{row.token.slice(0, 10)}…</code>
                      </Link>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </>
  );
}
