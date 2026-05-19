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

interface DripBody {
  tx_hash?: string;
  to?: string;
  amount_wei?: string;
  usdv_address?: string;
  nfv_address?: string;
  error?: string;
}

interface DripResult {
  state: "pending" | "success" | "error";
  token?: Token;
  message?: string;
  body?: DripBody;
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

function formatEth(wei: string) {
  return (Number(BigInt(wei)) / 1e18).toFixed(4);
}

function formatUsdv(units: string) {
  const n = Number(BigInt(units)) / 1e6;
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function shortAddress(value: string) {
  if (!value || value.length <= 14) return value || "";
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

const ENDPOINTS: Record<Token, string> = {
  eth: "/api/vibenet/faucet/drip",
  usdv: "/api/vibenet/faucet/drip-usdv",
  nfv: "/api/vibenet/faucet/drip-nfv",
};

const ASSET_LABEL: Record<Token, string> = {
  eth: "ETH",
  usdv: "USDV",
  nfv: "NFV",
};

export default function FaucetPage() {
  const [status, setStatus] = useState<FaucetStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DripResult | null>(null);
  const [homeUrl, setHomeUrl] = useState("/");
  const [explorerUrl, setExplorerUrl] = useState("/explorer");

  useEffect(() => {
    setHomeUrl(buildHomeUrl());
    setExplorerUrl(buildExplorerUrl());

    const load = () =>
      fetch("/api/vibenet/faucet/status")
        .then(async (r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((s) => {
          setStatus(s);
          setStatusError(null);
        })
        .catch((e) => setStatusError(String(e.message ?? e)));
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, []);

  const drip = async (token: Token) => {
    if (!address.match(/^0x[a-fA-F0-9]{40}$/)) {
      setResult({ state: "error", token, message: "Invalid address" });
      return;
    }
    setBusy(true);
    setResult({ state: "pending", token });
    try {
      const res = await fetch(ENDPOINTS[token], {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const body: DripBody = await res.json().catch(() => ({}));
      if (!res.ok) {
        const reason =
          body.error ??
          (res.status === 429
            ? "rate limited — wait a minute and try again"
            : `HTTP ${res.status}`);
        setResult({ state: "error", token, message: reason });
      } else {
        setResult({ state: "success", token, body });
      }
    } catch (err) {
      setResult({
        state: "error",
        token,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
      // Refresh balance after a drip
      fetch("/api/vibenet/faucet/status")
        .then((r) => r.json())
        .then(setStatus)
        .catch(() => null);
    }
  };

  const ethDripLabel = status
    ? `Request ${formatEth(status.drip_wei)} ETH`
    : "Request ETH";
  const usdvDripLabel =
    status?.usdv_drip_units != null
      ? `Request ${formatUsdv(status.usdv_drip_units)} USDV`
      : "Request USDV";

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
            Drip testnet ETH or mint USDV (Vibe USD) / NFV (NFT) to any address.
          </p>

          <div className="chain-card">
            <div className="faucet-status">
              {statusError ? (
                <span className="muted">
                  Could not load faucet status: {statusError}
                </span>
              ) : !status ? (
                <span className="muted">Loading status…</span>
              ) : (
                <div className="faucet-summary">
                  <div className="faucet-pill">
                    <span className="faucet-pill-key">ETH</span>
                    <span className="faucet-pill-value">
                      {formatEth(status.balance_wei)} ETH
                    </span>
                  </div>
                  <div className="faucet-pill">
                    <span className="faucet-pill-key">USDV</span>
                    <span className="faucet-pill-value">
                      {status.usdv_address ? "Ready to print" : "Not deployed"}
                    </span>
                  </div>
                  <div className="faucet-pill">
                    <span className="faucet-pill-key">NFV</span>
                    <span className="faucet-pill-value">
                      {status.nfv_address ? "Ready to mint" : "Not deployed"}
                    </span>
                  </div>
                </div>
              )}
            </div>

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
                <button
                  type="button"
                  className="request-btn"
                  disabled={busy || !address}
                  onClick={() => drip("eth")}
                >
                  {ethDripLabel}
                </button>
                <button
                  type="button"
                  className="request-btn secondary"
                  disabled={busy || !address || !status?.usdv_address}
                  onClick={() => drip("usdv")}
                >
                  {usdvDripLabel}
                </button>
                {status?.nfv_address && (
                  <button
                    type="button"
                    className="request-btn secondary"
                    disabled={busy || !address}
                    onClick={() => drip("nfv")}
                  >
                    Mint NFV
                  </button>
                )}
              </div>
            </form>

            {result && (
              <div className={`drip-result ${result.state}`} aria-live="polite">
                {result.state === "pending" && result.token && (
                  <span>
                    {result.token === "eth"
                      ? "Requesting ETH…"
                      : `Minting ${ASSET_LABEL[result.token]}…`}
                  </span>
                )}
                {result.state === "error" && (
                  <span>
                    {result.token
                      ? `${ASSET_LABEL[result.token]} request failed`
                      : "Request failed"}
                    : {result.message}
                  </span>
                )}
                {result.state === "success" && result.body && result.token && (
                  <>
                    <div className="drip-result-title">
                      {ASSET_LABEL[result.token]} request submitted
                    </div>
                    <div className="drip-result-meta">
                      Transaction{" "}
                      <a
                        className="tx-link"
                        href={`${explorerUrl}/tx/${result.body.tx_hash}`}
                        target="_blank"
                        rel="noopener"
                      >
                        {shortAddress(result.body.tx_hash ?? "")}
                      </a>
                      {" → "}
                      <a
                        className="tx-link"
                        href={`${explorerUrl}/address/${result.body.to}`}
                        target="_blank"
                        rel="noopener"
                      >
                        {shortAddress(result.body.to ?? "")}
                      </a>
                      {result.token === "usdv" && result.body.usdv_address && (
                        <>
                          {" via "}
                          <a
                            className="tx-link"
                            href={`${explorerUrl}/address/${result.body.usdv_address}`}
                            target="_blank"
                            rel="noopener"
                          >
                            USDV
                          </a>
                        </>
                      )}
                      {result.token === "nfv" && result.body.nfv_address && (
                        <>
                          {" via "}
                          <a
                            className="tx-link"
                            href={`${explorerUrl}/address/${result.body.nfv_address}`}
                            target="_blank"
                            rel="noopener"
                          >
                            NFV
                          </a>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <span className="faucet-footer-links">
          {status?.address && (
            <a
              className="address-chip"
              href={`${explorerUrl}/address/${status.address}`}
              target="_blank"
              rel="noopener"
            >
              Faucet {shortAddress(status.address)}
            </a>
          )}
          {status?.usdv_address && (
            <a
              className="address-chip"
              href={`${explorerUrl}/address/${status.usdv_address}`}
              target="_blank"
              rel="noopener"
            >
              USDV {shortAddress(status.usdv_address)}
            </a>
          )}
          {status?.nfv_address && (
            <a
              className="address-chip"
              href={`${explorerUrl}/address/${status.nfv_address}`}
              target="_blank"
              rel="noopener"
            >
              NFV {shortAddress(status.nfv_address)}
            </a>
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
