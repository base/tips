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

function buildExplorerUrl() {
  if (typeof window === "undefined") return "/explorer";
  return isProdHost(window.location.hostname)
    ? `https://${PROD_HOSTS.explorer}`
    : "/explorer";
}

function weiToEth(wei: string, digits = 4): string {
  const n = BigInt(wei);
  const eth = Number(n) / 1e18;
  return eth.toFixed(digits);
}

function shortAddr(a: string) {
  return `${a.slice(0, 8)}…${a.slice(-6)}`;
}

const ENDPOINTS: Record<Token, string> = {
  eth: "/api/vibenet/faucet/drip",
  usdv: "/api/vibenet/faucet/drip-usdv",
  nfv: "/api/vibenet/faucet/drip-nfv",
};

const LABELS: Record<Token, string> = {
  eth: "Request ETH",
  usdv: "Mint 1000 USDV",
  nfv: "Mint NFV (NFT)",
};

export default function FaucetPage() {
  const [status, setStatus] = useState<FaucetStatus | null>(null);
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState<Token | null>(null);
  const [result, setResult] = useState<DripResult | null>(null);
  const [homeUrl, setHomeUrl] = useState("/");
  const [explorerUrl, setExplorerUrl] = useState("/explorer");

  useEffect(() => {
    setHomeUrl(buildHomeUrl());
    setExplorerUrl(buildExplorerUrl());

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
    try {
      const res = await fetch(ENDPOINTS[token], {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const data = await res.json();
      if (res.ok) {
        const msg =
          token === "eth"
            ? `Sent ${weiToEth(data.amount_wei ?? "0", 4)} ETH to ${shortAddr(address)}`
            : token === "usdv"
              ? `Minted USDV to ${shortAddr(address)}`
              : `Minted NFV to ${shortAddr(address)}`;
        setResult({ ok: true, message: msg, tx_hash: data.tx_hash });
      } else {
        setResult({ ok: false, message: data.error ?? "Request failed" });
      }
    } catch {
      setResult({ ok: false, message: "Network error" });
    } finally {
      setLoading(null);
    }
  };

  const cooldownLabel =
    status &&
    (status.ip_cooldown_secs >= 3600
      ? `${Math.round(status.ip_cooldown_secs / 3600)}h`
      : status.ip_cooldown_secs >= 60
        ? `${Math.round(status.ip_cooldown_secs / 60)}m`
        : `${status.ip_cooldown_secs}s`);

  return (
    <>
      <header className="site-header">
        <a className="brand" href={homeUrl}>
          <span className="brand-mark" aria-hidden="true" />
          <span>base vibenet</span>
        </a>
        <nav className="site-nav">
          <a href={homeUrl}>Home</a>
          <span className="current">Faucet</span>
          <a href={explorerUrl} target="_blank" rel="noopener">
            Explorer ↗
          </a>
        </nav>
      </header>

      <main>
        <section className="hero">
          <h1 className="page-title">Faucet</h1>
          <p className="subtitle">
            Drip testnet ETH or mint USDV / NFV to any address.
          </p>

          <div className="chain-card">
            {status ? (
              <div className="faucet-status">
                <div>
                  <strong>Faucet:</strong>{" "}
                  <a
                    href={`${explorerUrl}/address/${status.address}`}
                    target="_blank"
                    rel="noopener"
                  >
                    <code>{status.address}</code>
                  </a>
                </div>
                <div>
                  <strong>Balance:</strong>{" "}
                  <code>{weiToEth(status.balance_wei, 2)} ETH</code> &middot;{" "}
                  <strong>Drips:</strong>{" "}
                  <code>{weiToEth(status.drip_wei, 4)} ETH</code> per request
                </div>
                <div>
                  <strong>Cooldown:</strong> {cooldownLabel} per IP and per
                  recipient address
                </div>
                {status.usdv_address && (
                  <div>
                    <strong>USDV:</strong>{" "}
                    <a
                      href={`${explorerUrl}/address/${status.usdv_address}`}
                      target="_blank"
                      rel="noopener"
                    >
                      <code>{status.usdv_address}</code>
                    </a>
                  </div>
                )}
                {status.nfv_address && (
                  <div>
                    <strong>NFV:</strong>{" "}
                    <a
                      href={`${explorerUrl}/address/${status.nfv_address}`}
                      target="_blank"
                      rel="noopener"
                    >
                      <code>{status.nfv_address}</code>
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="faucet-status">Loading status…</div>
            )}

            <form
              className="faucet-form"
              onSubmit={(e) => {
                e.preventDefault();
                drip("eth");
              }}
            >
              <label htmlFor="addr">Recipient address</label>
              <input
                id="addr"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="0x…"
                pattern="^0x[a-fA-F0-9]{40}$"
                required
              />
              <div className="drip-buttons">
                {(["eth", "usdv", "nfv"] as Token[]).map((token) => {
                  const enabled =
                    token === "eth" ||
                    (token === "usdv" && !!status?.usdv_address) ||
                    (token === "nfv" && !!status?.nfv_address);
                  if (!enabled) return null;
                  return (
                    <button
                      key={token}
                      type="button"
                      className={`request-btn ${token === "eth" ? "" : "secondary"}`}
                      disabled={!!loading || !address}
                      onClick={() => drip(token)}
                    >
                      {loading === token ? "Sending…" : LABELS[token]}
                    </button>
                  );
                })}
              </div>
            </form>

            {result && (
              <div className={`drip-result ${result.ok ? "success" : "error"}`}>
                <div className="drip-result-title">{result.message}</div>
                {result.tx_hash && (
                  <div className="drip-result-meta">
                    <a
                      className="tx-link"
                      href={`${explorerUrl}/tx/${result.tx_hash}`}
                      target="_blank"
                      rel="noopener"
                    >
                      {result.tx_hash}
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <span className="footer-spacer" />
        <a href="https://base.org" target="_blank" rel="noopener">
          base.org
        </a>
      </footer>
    </>
  );
}
