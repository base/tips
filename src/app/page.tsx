"use client";

import { useEffect, useState } from "react";

declare global {
  interface Window {
    // biome-ignore lint/suspicious/noExplicitAny: EIP-1193 provider
    ethereum?: any;
  }
}

interface Feature {
  title: string;
  description: string;
  link?: string;
}

interface VibeConfig {
  title: string;
  subtitle: string;
  features: Feature[];
  branch: string;
  commit: string;
}

interface ContractEntry {
  name: string;
  address: string;
}

// Subdomain hosts use absolute URLs; local dev uses same-origin paths.
function isProd() {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === "vibes.base.org" || h.endsWith(".vibes.base.org");
}

const FAUCET_URL = isProd() ? "https://faucet.vibes.base.org" : "/faucet";
const EXPLORER_URL = isProd() ? "https://explorer.vibes.base.org" : "/explorer";

// Local dev: HTTP RPC is on port + 2 (proxyd on 18082 when UI is on 18080).
function localRpcUrl(): string {
  if (typeof window === "undefined") return "http://localhost:18082";
  const uiPort = Number(window.location.port || 80);
  return `${window.location.protocol}//${window.location.hostname}:${uiPort + 2}`;
}

export default function VibeHomePage() {
  const [config, setConfig] = useState<VibeConfig | null>(null);
  const [contracts, setContracts] = useState<ContractEntry[] | null>(null);
  const [rpcUrl, setRpcUrl] = useState<string>("");
  const [chainId, setChainId] = useState<string>("");
  const [copied, setCopied] = useState<string | null>(null);
  const [walletStatus, setWalletStatus] = useState<string>("");

  useEffect(() => {
    fetch("/api/vibenet/config")
      .then((r) => r.json())
      .then(setConfig)
      .catch(() => null);

    // Filter out metadata keys (_branch, _commit, faucetAddress) — only show real contracts.
    fetch("/api/vibenet/contracts")
      .then((r) => r.json())
      .then((data: Record<string, string>) =>
        setContracts(
          Object.entries(data)
            .filter(
              ([k, v]) =>
                !k.startsWith("_") &&
                k !== "faucetAddress" &&
                typeof v === "string" &&
                v.startsWith("0x"),
            )
            .map(([name, address]) => ({ name, address })),
        ),
      )
      .catch(() => null);

    // Pull chain ID from faucet/status (vibenet.yaml doesn't include it).
    fetch("/api/vibenet/faucet/status")
      .then((r) => r.json())
      .then((d: { chain_id?: number }) => {
        if (d.chain_id) setChainId(d.chain_id.toString());
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    setRpcUrl(isProd() ? "https://rpc.vibes.base.org" : localRpcUrl());
  }, []);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const addToWallet = async () => {
    if (!window.ethereum) {
      setWalletStatus("No wallet detected");
      return;
    }
    try {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: `0x${Number(chainId).toString(16)}`,
            chainName: config?.title ?? "base vibenet",
            rpcUrls: [rpcUrl],
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            blockExplorerUrls: [EXPLORER_URL],
          },
        ],
      });
      setWalletStatus("Network added!");
    } catch {
      setWalletStatus("Failed to add network");
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b0f] text-gray-100">
      <header className="border-b border-white/10 px-6 h-14 flex items-center justify-between max-w-5xl mx-auto">
        <a
          href="/"
          className="flex items-center gap-2 font-semibold text-white"
        >
          base vibenet
        </a>
        <nav className="flex items-center gap-6 text-sm text-gray-400">
          <a href="/">Home</a>
          <a
            href={FAUCET_URL}
            target="_blank"
            rel="noopener"
            className="hover:text-white transition-colors"
          >
            Faucet ↗
          </a>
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

      <main className="max-w-5xl mx-auto px-6 py-12 space-y-16">
        <section>
          <h1 className="text-4xl font-bold text-white mb-3">
            {config?.title ?? "base vibenet"}
          </h1>
          <p className="text-lg text-gray-400">
            {config?.subtitle ??
              "An ephemeral Base devnet for trying out in-flight features."}
          </p>
        </section>

        {config?.features && config.features.length > 0 && (
          <section>
            <h2 className="text-xl font-semibold text-white mb-6">Features</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {config.features.map((f) => (
                <div
                  key={f.title}
                  className="rounded-lg border border-white/10 bg-white/5 p-5"
                >
                  <h3 className="font-semibold text-white mb-1">{f.title}</h3>
                  <p className="text-sm text-gray-400">{f.description}</p>
                  {f.link && (
                    <a
                      href={f.link}
                      target="_blank"
                      rel="noopener"
                      className="text-xs text-blue-400 hover:text-blue-300 mt-2 inline-block"
                    >
                      Learn more ↗
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="text-xl font-semibold text-white mb-6">Connect</h2>
          <div className="rounded-lg border border-white/10 bg-white/5 p-6 space-y-4">
            {chainId && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-400">Chain ID</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(chainId, "chainId")}
                  className="font-mono text-sm text-white hover:text-blue-300 transition-colors"
                >
                  {chainId}
                  <span className="ml-2 text-xs text-gray-500">
                    {copied === "chainId" ? "copied!" : "click to copy"}
                  </span>
                </button>
              </div>
            )}
            {rpcUrl && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-400">RPC URL</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(rpcUrl, "rpcUrl")}
                  className="font-mono text-sm text-white hover:text-blue-300 transition-colors truncate max-w-xs"
                >
                  {rpcUrl}
                  <span className="ml-2 text-xs text-gray-500">
                    {copied === "rpcUrl" ? "copied!" : "click to copy"}
                  </span>
                </button>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-400">Explorer</span>
              <a
                href={EXPLORER_URL}
                target="_blank"
                rel="noopener"
                className="font-mono text-sm text-blue-400 hover:text-blue-300"
              >
                {EXPLORER_URL}
              </a>
            </div>
            <p className="text-xs text-gray-500">
              Public RPC access is IP rate limited.
            </p>
            {chainId && (
              <div>
                <button
                  type="button"
                  onClick={addToWallet}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  Add to wallet
                </button>
                {walletStatus && (
                  <p className="mt-2 text-xs text-gray-400">{walletStatus}</p>
                )}
              </div>
            )}
          </div>
        </section>

        {contracts && contracts.length > 0 && (
          <section>
            <h2 className="text-xl font-semibold text-white mb-6">
              Deployed Contracts
            </h2>
            <div className="rounded-lg border border-white/10 overflow-hidden">
              {contracts.map((c, i) => (
                <div
                  key={c.name}
                  className={`flex items-center justify-between px-5 py-3 ${i < contracts.length - 1 ? "border-b border-white/10" : ""}`}
                >
                  <span className="text-sm font-medium text-gray-300">
                    {c.name}
                  </span>
                  <a
                    href={`${EXPLORER_URL}/address/${c.address}`}
                    target="_blank"
                    rel="noopener"
                    className="font-mono text-xs text-blue-400 hover:text-blue-300"
                  >
                    {c.address}
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-white/10 mt-24 px-6 py-6 max-w-5xl mx-auto flex items-center justify-between text-xs text-gray-500">
        <div className="flex gap-4">
          <span>
            branch <code className="font-mono">{config?.branch ?? "—"}</code>
          </span>
          <span>
            commit <code className="font-mono">{config?.commit ?? "—"}</code>
          </span>
        </div>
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
