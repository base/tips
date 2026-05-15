"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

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

function shortHash(h: string, n = 18) {
  return `${h.slice(0, n)}…`;
}

export default function ExplorerPage() {
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [txs, setTxs] = useState<TxRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  const [newKeys, setNewKeys] = useState<Set<string>>(new Set());
  const [statHighlight, setStatHighlight] = useState<Set<string>>(new Set());
  const seenBlocks = useRef<Set<string>>(new Set());
  const seenTxs = useRef<Set<string>>(new Set());
  const lastStats = useRef<Stats | null>(null);

  useEffect(() => {
    const load = async () => {
      const [blocksRes, statsRes] = await Promise.all([
        fetch("/api/vibenet/explorer/blocks").then((r) => r.json()),
        fetch("/api/vibenet/explorer/stats").then((r) => r.json()),
      ]);
      const nextBlocks: BlockRow[] = blocksRes.blocks ?? [];
      const nextTxs: TxRow[] = blocksRes.txs ?? [];
      const nextStats: Stats = statsRes;

      const isFirstLoad = seenBlocks.current.size === 0;
      if (!isFirstLoad) {
        const fresh = new Set<string>();
        for (const b of nextBlocks) {
          if (!seenBlocks.current.has(b.hash)) fresh.add(`block-${b.hash}`);
        }
        for (const t of nextTxs) {
          if (!seenTxs.current.has(t.hash)) fresh.add(`tx-${t.hash}`);
        }
        if (fresh.size > 0) {
          setNewKeys(fresh);
          window.setTimeout(() => setNewKeys(new Set()), 1300);
        }
        const statChanges = new Set<string>();
        if (lastStats.current) {
          if (lastStats.current.blocks !== nextStats.blocks)
            statChanges.add("blocks");
          if (lastStats.current.txs !== nextStats.txs) statChanges.add("txs");
          if (lastStats.current.addresses !== nextStats.addresses)
            statChanges.add("addresses");
        }
        if (statChanges.size > 0) {
          setStatHighlight(statChanges);
          window.setTimeout(() => setStatHighlight(new Set()), 1000);
        }
      }
      seenBlocks.current = new Set(nextBlocks.map((b) => b.hash));
      seenTxs.current = new Set(nextTxs.map((t) => t.hash));
      lastStats.current = nextStats;

      setBlocks(nextBlocks);
      setTxs(nextTxs);
      setStats(nextStats);
      setLoading(false);
    };
    load().catch(() => setLoading(false));
    const t = setInterval(load, 5_000);
    return () => clearInterval(t);
  }, []);

  return (
    <main className="wide">
      {stats && (
        <div className="stats">
          <div
            className={`stat ${statHighlight.has("blocks") ? "live-stat-updated" : ""}`}
          >
            <span className="label">Blocks</span>
            <span className="value">{stats.blocks.toLocaleString()}</span>
          </div>
          <div
            className={`stat ${statHighlight.has("txs") ? "live-stat-updated" : ""}`}
          >
            <span className="label">Transactions</span>
            <span className="value">{stats.txs.toLocaleString()}</span>
          </div>
          <div
            className={`stat ${statHighlight.has("addresses") ? "live-stat-updated" : ""}`}
          >
            <span className="label">Addresses</span>
            <span className="value">{stats.addresses.toLocaleString()}</span>
          </div>
        </div>
      )}

      <div className="two-col">
        <section>
          <h2>Latest Blocks</h2>
          {loading ? (
            <div className="empty">Indexing…</div>
          ) : blocks.length === 0 ? (
            <div className="empty">No blocks yet</div>
          ) : (
            <table className="live-table">
              <thead>
                <tr>
                  <th>Block</th>
                  <th style={{ textAlign: "right" }}>Txs</th>
                  <th style={{ textAlign: "right" }}>Age</th>
                </tr>
              </thead>
              <tbody>
                {blocks.slice(0, 10).map((b) => (
                  <tr
                    key={b.hash}
                    className={
                      newKeys.has(`block-${b.hash}`) ? "live-row-new" : ""
                    }
                  >
                    <td>
                      <Link
                        className="row-link"
                        href={`/explorer/block/${b.hash}`}
                      >
                        {b.number.toLocaleString()}
                      </Link>
                    </td>
                    <td style={{ textAlign: "right" }}>{b.tx_count}</td>
                    <td style={{ textAlign: "right" }} className="muted nowrap">
                      {timeAgo(b.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section>
          <h2>Latest Transactions</h2>
          {loading ? (
            <div className="empty">Indexing…</div>
          ) : txs.length === 0 ? (
            <div className="empty">No transactions yet</div>
          ) : (
            <table className="live-table">
              <thead>
                <tr>
                  <th>Hash</th>
                  <th>From</th>
                  <th>To</th>
                  <th style={{ textAlign: "right" }}>Block</th>
                </tr>
              </thead>
              <tbody>
                {txs.slice(0, 10).map((tx) => (
                  <tr
                    key={tx.hash}
                    className={
                      newKeys.has(`tx-${tx.hash}`) ? "live-row-new" : ""
                    }
                  >
                    <td>
                      <Link
                        className="row-link"
                        href={`/explorer/tx/${tx.hash}`}
                      >
                        <code className="addr">{shortHash(tx.hash, 12)}</code>
                      </Link>
                    </td>
                    <td>
                      <Link
                        className="row-link"
                        href={`/explorer/address/${tx.from_addr}`}
                      >
                        <code className="addr">
                          {tx.from_addr.slice(0, 8)}…
                        </code>
                      </Link>
                    </td>
                    <td>
                      {tx.to_addr ? (
                        <Link
                          className="row-link"
                          href={`/explorer/address/${tx.to_addr}`}
                        >
                          <code className="addr">
                            {tx.to_addr.slice(0, 8)}…
                          </code>
                        </Link>
                      ) : (
                        <em className="muted">(create)</em>
                      )}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link
                        className="row-link"
                        href={`/explorer/block/${tx.block_num}`}
                      >
                        {tx.block_num.toLocaleString()}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </main>
  );
}
