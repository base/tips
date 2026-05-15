"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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

const PROD_HOSTS = {
  ui: "vibes.base.org",
  faucet: "faucet.vibes.base.org",
  explorer: "explorer.vibes.base.org",
};

function isProdHost(host: string) {
  return host === PROD_HOSTS.ui || host.endsWith(".vibes.base.org");
}

function buildHomeUrl() {
  if (typeof window === "undefined") return "/";
  return isProdHost(window.location.hostname)
    ? `https://${PROD_HOSTS.ui}`
    : "/";
}

function buildFaucetUrl() {
  if (typeof window === "undefined") return "/faucet";
  return isProdHost(window.location.hostname)
    ? `https://${PROD_HOSTS.faucet}`
    : "/faucet";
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

function classifyQuery(
  q: string,
): { kind: "block" | "tx" | "address"; value: string } | null {
  const v = q.trim();
  if (!v) return null;
  if (/^0x[a-fA-F0-9]{40}$/.test(v)) return { kind: "address", value: v };
  if (/^0x[a-fA-F0-9]{64}$/.test(v)) return { kind: "tx", value: v };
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
      setError("Enter a block #, hash, or address");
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
    // 64-char hash: try tx first, fall through to block
    try {
      const res = await fetch(`/api/vibenet/explorer/tx/${cls.value}`);
      if (res.ok) router.push(`/explorer/tx/${cls.value}`);
      else router.push(`/explorer/block/${cls.value}`);
    } catch {
      router.push(`/explorer/block/${cls.value}`);
    }
  };

  return (
    <form className="search" onSubmit={onSubmit}>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Block #, block hash, tx hash, or address"
      />
      <button type="submit">Search</button>
      {error && (
        <span className="muted small" style={{ alignSelf: "center" }}>
          {error}
        </span>
      )}
    </form>
  );
}

export default function ExplorerPage() {
  const [blocks, setBlocks] = useState<BlockRow[]>([]);
  const [txs, setTxs] = useState<TxRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [homeUrl, setHomeUrl] = useState("/");
  const [faucetUrl, setFaucetUrl] = useState("/faucet");

  // Track which rows / stats just appeared so we can flash them once.
  // Cleared after the CSS animation runs (~1.2s).
  const [newKeys, setNewKeys] = useState<Set<string>>(new Set());
  const [statHighlight, setStatHighlight] = useState<Set<string>>(new Set());
  const seenBlocks = useRef<Set<string>>(new Set());
  const seenTxs = useRef<Set<string>>(new Set());
  const lastStats = useRef<Stats | null>(null);

  useEffect(() => {
    setHomeUrl(buildHomeUrl());
    setFaucetUrl(buildFaucetUrl());

    const load = async () => {
      const [blocksRes, statsRes] = await Promise.all([
        fetch("/api/vibenet/explorer/blocks").then((r) => r.json()),
        fetch("/api/vibenet/explorer/stats").then((r) => r.json()),
      ]);
      const nextBlocks: BlockRow[] = blocksRes.blocks ?? [];
      const nextTxs: TxRow[] = blocksRes.txs ?? [];
      const nextStats: Stats = statsRes;

      // Detect new rows and stat changes (skip on first load — everything
      // is "new" then which would flash the whole table).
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
    <>
      <header className="site-header">
        <a className="brand" href={homeUrl}>
          <span className="brand-mark" aria-hidden="true" />
          <span>vibescan</span>
        </a>
        <nav className="site-nav">
          <a href={homeUrl}>Home</a>
          <a href={faucetUrl} target="_blank" rel="noopener">
            Faucet ↗
          </a>
          <span className="current">Explorer</span>
        </nav>
      </header>

      <main className="wide">
        <SearchBar />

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
                      <td
                        style={{ textAlign: "right" }}
                        className="muted nowrap"
                      >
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
    </>
  );
}
