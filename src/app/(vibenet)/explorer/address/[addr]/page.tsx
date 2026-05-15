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

interface AddressDetail {
  address: string;
  balance_wei: string;
  nonce: number;
  is_contract: boolean;
  code_size: number;
  activity: ActivityRow[];
}

const ROLE_LABELS: Record<number, string> = {
  0: "sender",
  1: "recipient",
  2: "creator",
  3: "token-from",
  4: "token-to",
};

function shortHash(h: string, n = 12): string {
  if (!h || h.length <= n + 4) return h;
  return `${h.slice(0, n)}…${h.slice(-4)}`;
}

function weiToEth(hex: string): string {
  const n = BigInt(hex);
  if (n === 0n) return "0 ETH";
  const eth = Number(n) / 1e18;
  return `${eth.toFixed(6)} ETH`;
}

export default function ExplorerAddressPage({ params }: PageProps) {
  const [addr, setAddr] = useState("");
  const [data, setData] = useState<AddressDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    params.then((p) => setAddr(p.addr));
  }, [params]);

  useEffect(() => {
    if (!addr) return;
    setLoading(true);
    fetch(`/api/vibenet/explorer/address/${addr}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => null)
      .finally(() => setLoading(false));
  }, [addr]);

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
        <h1>Address</h1>
        <p className="hash">
          <code>{addr}</code>
        </p>

        {loading && <p className="muted">Loading…</p>}

        {data && (
          <>
            <dl className="detail">
              <dt>Type</dt>
              <dd>
                {data.is_contract
                  ? `Contract (${data.code_size.toLocaleString()} bytes)`
                  : "EOA"}
              </dd>
              <dt>Balance</dt>
              <dd>{weiToEth(data.balance_wei)}</dd>
              <dt>Nonce</dt>
              <dd>{data.nonce.toString()}</dd>
            </dl>

            <h2>Activity</h2>
            {data.activity.length === 0 ? (
              <p className="empty">No activity indexed yet.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Block</th>
                    <th>Tx</th>
                    <th>Role</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {data.activity.map((row) => (
                    <tr key={`${row.tx_hash}-${row.role}-${row.log_index}`}>
                      <td>
                        <Link href={`/explorer/block/${row.block_num}`}>
                          {row.block_num.toLocaleString()}
                        </Link>
                      </td>
                      <td>
                        <code>
                          <Link href={`/explorer/tx/${row.tx_hash}`}>
                            {shortHash(row.tx_hash, 12)}
                          </Link>
                        </code>
                      </td>
                      <td>{ROLE_LABELS[row.role] ?? row.role}</td>
                      <td>
                        {row.token ? (
                          <>
                            via{" "}
                            <code>
                              <Link href={`/explorer/address/${row.token}`}>
                                {shortHash(row.token, 8)}
                              </Link>
                            </code>
                          </>
                        ) : (
                          <span className="dim">—</span>
                        )}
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
