"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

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

export function ExplorerHeader() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [homeUrl, setHomeUrl] = useState("/");
  const [faucetUrl, setFaucetUrl] = useState("/faucet");

  useEffect(() => {
    setHomeUrl(buildHomeUrl());
    setFaucetUrl(buildFaucetUrl());
  }, []);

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
    // 64-char hash: try tx first, fall back to block
    try {
      const res = await fetch(`/api/vibenet/explorer/tx/${cls.value}`);
      if (res.ok) router.push(`/explorer/tx/${cls.value}`);
      else router.push(`/explorer/block/${cls.value}`);
    } catch {
      router.push(`/explorer/block/${cls.value}`);
    }
  };

  return (
    <header className="site-header">
      <Link className="brand" href="/explorer">
        <span className="brand-mark" aria-hidden="true" />
        <span>vibescan</span>
      </Link>

      <form className="search" onSubmit={onSubmit}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Block #, hash, or address"
          aria-label="Search"
          title={error ?? undefined}
        />
        <button type="submit">Search</button>
      </form>

      <nav className="site-nav">
        <a href={homeUrl}>Home</a>
        <a href={faucetUrl} target="_blank" rel="noopener">
          Faucet ↗
        </a>
      </nav>
    </header>
  );
}
