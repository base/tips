"use client";

import { useEffect, useState } from "react";
import { createWalletClient, custom } from "viem";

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
  title?: string;
  subtitle?: string;
  features?: Feature[];
  branch?: string;
  commit?: string;
}

const PROD_HOSTS = {
  ui: "vibes.base.org",
  rpc: "rpc.vibes.base.org",
  faucet: "faucet.vibes.base.org",
  explorer: "explorer.vibes.base.org",
};

function isProd() {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === PROD_HOSTS.ui || h.endsWith(".vibes.base.org");
}

// In production each subdomain is reachable on its own host. Locally we
// surface vibescan + faucet as path-routed siblings of the landing page.
function buildRpcUrl() {
  if (isProd()) return `https://${PROD_HOSTS.rpc}`;
  if (typeof window === "undefined") return "http://localhost:18082";
  const port = Number(window.location.port || 80);
  return `${window.location.protocol}//${window.location.hostname}:${port + 2}`;
}

function buildFaucetUrl() {
  if (isProd()) return `https://${PROD_HOSTS.faucet}`;
  return "/faucet";
}

function buildExplorerUrl() {
  if (isProd()) return `https://${PROD_HOSTS.explorer}`;
  return "/explorer";
}

const CONTRACT_LABELS: Record<string, string> = {
  faucetAddress: "Faucet",
  usdv: "USDV (ERC-20)",
  nfv: "NFV (ERC-721)",
};

const WATCHABLE_TOKENS: Record<
  string,
  { type: "ERC20"; symbol: string; decimals: number }
> = {
  usdv: { type: "ERC20", symbol: "USDV", decimals: 6 },
};

export default function VibeHomePage() {
  const [config, setConfig] = useState<VibeConfig>({});
  const [contracts, setContracts] = useState<Record<string, string> | null>(
    null,
  );
  const [chainId, setChainId] = useState<string>("");
  const [rpcUrl, setRpcUrl] = useState<string>("");
  const [faucetUrl, setFaucetUrl] = useState<string>("");
  const [explorerUrl, setExplorerUrl] = useState<string>("");
  const [copied, setCopied] = useState<string | null>(null);
  const [walletStatus, setWalletStatus] = useState<string>("");
  const [watchStatus, setWatchStatus] = useState<Record<string, string>>({});

  useEffect(() => {
    setRpcUrl(buildRpcUrl());
    setFaucetUrl(buildFaucetUrl());
    setExplorerUrl(buildExplorerUrl());

    fetch("/api/vibenet/config")
      .then((r) => r.json())
      .then(setConfig)
      .catch(() => null);

    fetch("/api/vibenet/contracts")
      .then((r) => r.json())
      .then(setContracts)
      .catch(() => setContracts(null));

    fetch("/api/vibenet/faucet/status")
      .then((r) => r.json())
      .then((d: { chain_id?: number }) => {
        if (d.chain_id) setChainId(String(d.chain_id));
      })
      .catch(() => null);
  }, []);

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* noop */
    }
  };

  const addToWallet = async () => {
    if (!window.ethereum) {
      setWalletStatus("No browser wallet detected on this page.");
      return;
    }
    try {
      const wallet = createWalletClient({ transport: custom(window.ethereum) });
      await wallet.addChain({
        chain: {
          id: Number(chainId),
          name: "base vibenet",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: { default: { http: [rpcUrl] } },
          blockExplorers: {
            default: { name: "vibescan", url: explorerUrl },
          },
        },
      });
      setWalletStatus(
        "Network added. Your wallet should now be on base vibenet.",
      );
    } catch (err) {
      const e = err as { shortMessage?: string; message?: string };
      setWalletStatus(
        `Wallet did not add the network: ${e.shortMessage ?? e.message ?? String(err)}`,
      );
    }
  };

  const watchAsset = async (
    address: string,
    meta: (typeof WATCHABLE_TOKENS)[string],
  ) => {
    if (!window.ethereum) {
      setWatchStatus((s) => ({ ...s, [address]: "No wallet detected" }));
      setTimeout(() => setWatchStatus((s) => ({ ...s, [address]: "" })), 1500);
      return;
    }
    try {
      const wallet = createWalletClient({ transport: custom(window.ethereum) });
      await wallet.watchAsset({
        type: meta.type,
        options: {
          address: address as `0x${string}`,
          symbol: meta.symbol,
          decimals: meta.decimals,
        },
      });
      setWatchStatus((s) => ({ ...s, [address]: `${meta.symbol} added` }));
    } catch (err) {
      const e = err as { shortMessage?: string };
      setWatchStatus((s) => ({
        ...s,
        [address]: e.shortMessage ?? "Rejected",
      }));
    } finally {
      setTimeout(() => setWatchStatus((s) => ({ ...s, [address]: "" })), 1800);
    }
  };

  const features = config.features ?? [];
  const contractEntries = contracts
    ? Object.entries(contracts).filter(
        ([k, v]) =>
          !k.startsWith("_") &&
          k !== "faucetAddress" &&
          typeof v === "string" &&
          /^0x[0-9a-fA-F]{40}$/.test(v),
      )
    : null;

  return (
    <>
      <header className="site-header">
        <a className="brand" href="/">
          <span className="brand-mark" aria-hidden="true" />
          <span>{config.title ?? "base vibenet"}</span>
        </a>
        <nav className="site-nav">
          <a href="/">Home</a>
          <a href={faucetUrl} target="_blank" rel="noopener">
            Faucet ↗
          </a>
          <a href={explorerUrl} target="_blank" rel="noopener">
            Explorer ↗
          </a>
        </nav>
      </header>

      <main>
        <section className="hero">
          <h1 className="page-title">{config.title ?? "base vibenet"}</h1>
          <p className="subtitle">
            {config.subtitle ??
              "An ephemeral Base devnet for trying out in-flight features."}
          </p>
        </section>

        <section>
          <h2>Features</h2>
          {features.length === 0 ? (
            <p className="muted">
              No branch-specific features declared for this vibe.
            </p>
          ) : (
            <div className="features-grid">
              {features.map((f) => (
                <div key={f.title} className="feature-card">
                  <div className="feature-title">{f.title}</div>
                  {f.description && (
                    <div className="feature-desc">{f.description}</div>
                  )}
                  {f.link && (
                    <a href={f.link} target="_blank" rel="noopener">
                      Learn more →
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2>Connect</h2>
          <div className="chain-card">
            <div className="chain-row">
              <span className="chain-label">Chain ID</span>
              <button
                type="button"
                className={`chain-value copyable ${copied === "chainId" ? "copied" : ""}`}
                onClick={() => copy(chainId, "chainId")}
                disabled={!chainId}
              >
                <code>{chainId || "…"}</code>
                <span className="copy-hint">
                  {copied === "chainId" ? "Copied" : "Click to copy"}
                </span>
              </button>
            </div>
            <div className="chain-row">
              <span className="chain-label">RPC URL</span>
              <button
                type="button"
                className={`chain-value copyable ${copied === "rpc" ? "copied" : ""}`}
                onClick={() => copy(rpcUrl, "rpc")}
                disabled={!rpcUrl}
              >
                <code className="truncate">{rpcUrl || "…"}</code>
                <span className="copy-hint">
                  {copied === "rpc" ? "Copied" : "Click to copy"}
                </span>
              </button>
            </div>
            <div className="chain-row">
              <span className="chain-label">Explorer</span>
              <a
                className="chain-value"
                href={explorerUrl}
                target="_blank"
                rel="noopener"
              >
                {explorerUrl}
              </a>
            </div>
            <p className="notice small">
              Public RPC access is IP rate limited.
            </p>
            <div className="chain-actions">
              <button type="button" onClick={addToWallet} disabled={!chainId}>
                Add to wallet
              </button>
            </div>
            {walletStatus && (
              <p className="muted small" style={{ margin: 0 }}>
                {walletStatus}
              </p>
            )}
          </div>
        </section>

        <section>
          <h2>Deployed Contracts</h2>
          <div className="contracts-list">
            {!contractEntries ? (
              <p
                className="muted"
                style={{ padding: "0.75rem 1rem", margin: 0 }}
              >
                Loading…
              </p>
            ) : contractEntries.length === 0 ? (
              <p
                className="muted"
                style={{ padding: "0.75rem 1rem", margin: 0 }}
              >
                No contracts deployed on this vibe.
              </p>
            ) : (
              contractEntries.map(([k, v]) => {
                const meta = WATCHABLE_TOKENS[k];
                return (
                  <div key={k} className="contract-row">
                    <span className="contract-label">
                      {CONTRACT_LABELS[k] ?? k}
                    </span>
                    <a
                      className="contract-addr"
                      href={`${explorerUrl}/address/${v}`}
                      target="_blank"
                      rel="noopener"
                    >
                      {v}
                    </a>
                    {meta ? (
                      <button
                        type="button"
                        className="secondary small"
                        onClick={() => watchAsset(v, meta)}
                      >
                        {watchStatus[v] || `Add ${meta.symbol} to wallet`}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <span>
          branch{" "}
          {config.branch && config.branch !== "unknown" ? (
            <a
              href={`https://github.com/base/base/tree/${config.branch}`}
              target="_blank"
              rel="noopener"
            >
              <code>{config.branch}</code>
            </a>
          ) : (
            <code>unknown</code>
          )}
        </span>
        <span>
          commit{" "}
          {config.commit && config.commit !== "unknown" ? (
            <a
              href={`https://github.com/base/base/commit/${config.commit}`}
              target="_blank"
              rel="noopener"
            >
              <code>{config.commit.slice(0, 12)}</code>
            </a>
          ) : (
            <code>unknown</code>
          )}
        </span>
        <span className="footer-spacer" />
        <a
          className="brand"
          href="https://base.org"
          target="_blank"
          rel="noopener"
        >
          <span className="brand-mark" aria-hidden="true" />
          <span>base.org</span>
        </a>
      </footer>
    </>
  );
}
