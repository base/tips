"use client";

import { useEffect, useState } from "react";

interface FaucetStatus {
  address: string;
  chain_id: number;
  drip_wei: string;
  balance_wei: string;
  ip_cooldown_secs: number;
  addr_cooldown_secs: number;
  usdv_address?: string;
  usdv_drip_units?: string;
  nfv_address?: string;
}

type Token = "eth" | "usdv" | "nfv";

interface DripResult {
  ok: boolean;
  message: string;
  tx_hash?: string;
}

const HOME_URL =
  typeof window !== "undefined" &&
  window.location.hostname === "faucet.vibes.base.org"
    ? "https://vibes.base.org"
    : "/";

const EXPLORER_URL =
  typeof window !== "undefined" &&
  window.location.hostname === "faucet.vibes.base.org"
    ? "https://explorer.vibes.base.org"
    : "/explorer";

function weiToEth(wei: string): string {
  const n = BigInt(wei);
  const eth = Number(n) / 1e18;
  return eth.toFixed(4);
}

export default function FaucetPage() {
  const [status, setStatus] = useState<FaucetStatus | null>(null);
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState<Token | null>(null);
  const [result, setResult] = useState<DripResult | null>(null);

  useEffect(() => {
    const load = () =>
      fetch("/api/vibenet/faucet/status")
        .then((r) => r.json())
        .then(setStatus)
        .catch(() => null);
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, []);

  const drip = async (token: Token) => {
    if (!address.match(/^0x[a-fA-F0-9]{40}$/)) {
      setResult({ ok: false, message: "Invalid address" });
      return;
    }
    setLoading(token);
    setResult(null);
    const endpoint = {
      eth: "/api/vibenet/faucet/drip",
      usdv: "/api/vibenet/faucet/drip-usdv",
      nfv: "/api/vibenet/faucet/drip-nfv",
    }[token];
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult({ ok: true, message: "Success!", tx_hash: data.tx_hash });
      } else {
        setResult({ ok: false, message: data.error ?? "Request failed" });
      }
    } catch {
      setResult({ ok: false, message: "Network error" });
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b0f] text-gray-100">
      <header className="border-b border-white/10 px-6 h-14 flex items-center justify-between max-w-5xl mx-auto">
        <a
          href={HOME_URL}
          className="flex items-center gap-2 font-semibold text-white"
        >
          base vibenet
        </a>
        <nav className="flex items-center gap-6 text-sm text-gray-400">
          <a href={HOME_URL} className="hover:text-white transition-colors">
            Home
          </a>
          <span className="text-white">Faucet</span>
          <a
            href={EXPLORER_URL}
            target="_blank"
            rel="noopener"
            className="hover:text-white transition-colors"
          >
            Explorer ↗
          </a>
        </nav>
      </header>

      <main className="max-w-xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-white mb-2">Faucet</h1>
        <p className="text-gray-400 mb-8">
          Drip testnet ETH or mint USDV (Vibe USD) to any address.
        </p>

        <div className="rounded-lg border border-white/10 bg-white/5 p-6 space-y-6">
          {status && (
            <div className="text-xs text-gray-400 space-y-1">
              <div>
                Balance:{" "}
                <span className="text-gray-200 font-mono">
                  {weiToEth(status.balance_wei)} ETH
                </span>
              </div>
              <div>
                Drip amount:{" "}
                <span className="text-gray-200 font-mono">
                  {weiToEth(status.drip_wei)} ETH
                </span>
              </div>
              <div>
                Cooldown:{" "}
                <span className="text-gray-200">
                  {status.ip_cooldown_secs / 3600}h per IP / address
                </span>
              </div>
              {status.usdv_address && (
                <div>
                  USDV:{" "}
                  <a
                    href={`${EXPLORER_URL}/address/${status.usdv_address}`}
                    target="_blank"
                    rel="noopener"
                    className="font-mono text-blue-400 hover:text-blue-300"
                  >
                    {status.usdv_address.slice(0, 10)}…
                    {status.usdv_address.slice(-6)}
                  </a>
                </div>
              )}
              {status.nfv_address && (
                <div>
                  NFV:{" "}
                  <a
                    href={`${EXPLORER_URL}/address/${status.nfv_address}`}
                    target="_blank"
                    rel="noopener"
                    className="font-mono text-blue-400 hover:text-blue-300"
                  >
                    {status.nfv_address.slice(0, 10)}…
                    {status.nfv_address.slice(-6)}
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <label
              htmlFor="address"
              className="block text-sm text-gray-300 font-medium"
            >
              Recipient address
            </label>
            <input
              id="address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="0x..."
              className="w-full px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white font-mono text-sm placeholder-gray-600 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!!loading || !address}
              onClick={() => drip("eth")}
              className="py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
            >
              {loading === "eth" ? "Sending…" : "Request 0.1 ETH"}
            </button>
            {status?.usdv_address && (
              <button
                type="button"
                disabled={!!loading || !address}
                onClick={() => drip("usdv")}
                className="py-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
              >
                {loading === "usdv" ? "Minting…" : "Mint 1000 USDV"}
              </button>
            )}
            {status?.nfv_address && (
              <button
                type="button"
                disabled={!!loading || !address}
                onClick={() => drip("nfv")}
                className="py-2.5 bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors sm:col-span-2"
              >
                {loading === "nfv" ? "Minting…" : "Mint NFV (NFT)"}
              </button>
            )}
          </div>

          {result && (
            <div
              className={`rounded-lg p-4 text-sm ${result.ok ? "bg-green-950 border border-green-800 text-green-300" : "bg-red-950 border border-red-800 text-red-300"}`}
            >
              <p>{result.message}</p>
              {result.tx_hash && (
                <a
                  href={`${EXPLORER_URL}/tx/${result.tx_hash}`}
                  target="_blank"
                  rel="noopener"
                  className="font-mono text-xs text-blue-400 hover:text-blue-300 mt-1 block"
                >
                  {result.tx_hash}
                </a>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-white/10 mt-24 px-6 py-6 max-w-5xl mx-auto flex items-center justify-end text-xs text-gray-500">
        <a
          href="https://base.org"
          target="_blank"
          rel="noopener"
          className="hover:text-gray-300"
        >
          base.org
        </a>
      </footer>
    </div>
  );
}
