# base/ui

Next.js app that powers the vibenet UI surface plus the internal TIPS
block-metering tool.

When deployed against the [vibenet](https://github.com/base/base/tree/main/etc/vibenet)
devnet stack, a single instance of this app serves three subdomains via
host-based routing:

| Subdomain                  | Pages served                                     |
| -------------------------- | ------------------------------------------------ |
| `vibes.base.org`           | Landing page (chain ID, contracts, "Add to wallet") |
| `faucet.vibes.base.org`    | Faucet UI + drip API (ETH / USDV / NFV)          |
| `explorer.vibes.base.org`  | Block explorer (vibescan)                        |

Subdomain routing happens in [`src/proxy.ts`](./src/proxy.ts), which reads
the `Host` header and rewrites internally to the matching `/faucet` or
`/explorer/*` path. The TIPS tool (separate product) is served at `/tips`.

---

## Running locally

The recommended path is the full devnet stack via the sibling `base/base`
repo. That brings up L1 + L2 + proxyd + the contract deployer along with
this Next.js app, all wired together by `docker compose`.

```bash
# Clone both repos as siblings
git clone git@github.com:base/base.git ../base
git clone git@github.com:base/ui.git    # this repo

# One-time: copy the vibenet env template (defaults work for local dev)
cp ../base/etc/vibenet/vibenet-env.example ../base/etc/vibenet/vibenet-env

# Bring up the full stack
just -f ../base/etc/docker/Justfile vibe
```

Once it's up:

| URL                                | Service                                    |
| ---------------------------------- | ------------------------------------------ |
| `http://localhost:18080/`          | Landing page                               |
| `http://localhost:18080/faucet`    | Faucet UI + drip API                       |
| `http://localhost:18080/explorer`  | Block explorer                             |
| `http://localhost:18080/tips`      | TIPS metering tool                         |
| `http://localhost:18080/api/*`     | Faucet, explorer, config, contracts APIs   |
| `ws://localhost:18081/`            | WebSocket RPC (base-client direct)         |
| `http://localhost:18082/`          | HTTP RPC (proxyd)                          |

To rebuild only this app without resetting the chain (block history,
deployed contracts, and the explorer index all survive):

```bash
just -f ../base/etc/docker/Justfile vibe-ui
```

To use a pre-built UI image instead of building from source:

```bash
VIBENET_UI_IMAGE=ghcr.io/base/ui:main just -f ../base/etc/docker/Justfile vibe
```

---

## UI-only iteration (no Docker)

When you're working on the React side and a devnet is already running
(either via `just vibe` above or some other source of an L2 RPC), you
can skip the container rebuild loop by running Next.js on your host:

```bash
# Point at the running devnet's RPC
cat > .env.local <<EOF
VIBESCAN_DB_PATH=/tmp/vibescan-dev.db
VIBESCAN_RPC_HTTP_URL=http://localhost:8545
VIBESCAN_RPC_WS_URL=ws://localhost:8546
VIBESCAN_CHAIN_ID=84538453
VIBENET_FAUCET_RPC_URL=http://localhost:8545
VIBENET_FAUCET_CHAIN_ID=84538453
VIBENET_FAUCET_PRIVATE_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
VIBENET_FAUCET_IP_COOLDOWN_SECS=10
VIBENET_FAUCET_ADDR_COOLDOWN_SECS=10
EOF

# Start the explorer indexer (background process)
node scripts/indexer.mjs &

# Start Next.js with hot reload
npm run dev   # http://localhost:3000
```

The faucet here uses anvil account #1 (10 K ETH on L2 in the devnet
genesis) since account #0 is the deployer and gets drained.

---

## Testing subdomain routing locally

The `proxy.ts` rewrites kick in when the `Host` header matches
`*.vibes.base.org`. Two ways to test:

```bash
# 1. Spoof the Host header
curl -H 'Host: faucet.vibes.base.org' http://localhost:18080/

# 2. Add /etc/hosts entries (for browser testing)
echo "127.0.0.1 vibes.base.org faucet.vibes.base.org explorer.vibes.base.org" \
  | sudo tee -a /etc/hosts
# Then open http://vibes.base.org:18080
```

In production, Cloudflare → Caddy → next-app preserves the `Host`
header end-to-end. The Caddyfile lives in
[`base/base/etc/vibenet/caddy/Caddyfile`](https://github.com/base/base/blob/main/etc/vibenet/caddy/Caddyfile).

---

## Architecture

```
src/
  proxy.ts                          subdomain rewrites + CORS
  app/
    layout.tsx                      root html/body shell
    (vibenet)/                      route group (does not affect URLs)
      layout.tsx                    .vibenet-app wrapper, imports vibenet.css
      page.tsx                      vibes.base.org landing
      faucet/page.tsx               faucet.vibes.base.org
      explorer/
        layout.tsx                  shared header (brand + search + nav)
        _header.tsx                 client component for the search bar
        page.tsx                    explorer.vibes.base.org home
        block/[hash]/page.tsx
        tx/[hash]/page.tsx
        address/[addr]/page.tsx
    api/
      vibenet/                      Next.js API routes
        config/                     reads /config/config.json (rendered from vibenet.yaml)
        contracts/                  reads /shared/contracts.json (written by vibenet-setup)
        faucet/{status,drip,drip-usdv,drip-nfv}/
        explorer/{stats,blocks,block,tx,address}/
      # TIPS APIs (existing)
      blocks/  block/  bundle/  health/  rejected/  txn/
    tips/                           TIPS metering tool pages

  lib/vibenet/
    db.ts                           better-sqlite3 singleton + schema
    faucet.ts                       rate limiter, viem wallet client, contracts.json reader

  styles/
    vibenet.css                     scoped to .vibenet-app, doesn't bleed into /tips

scripts/
  indexer.mjs                       background block indexer (newHeads via WS + backfill)
  start.sh                          container entrypoint (indexer + npm start)

docker/
  migrations/0001_init.sql          vibescan SQLite schema
  vibenet-env.example               UI-specific env vars
```

---

## Environment variables

The full list and defaults are in [`docker/vibenet-env.example`](./docker/vibenet-env.example).
The required ones at runtime:

- **Faucet**: `VIBENET_FAUCET_PRIVATE_KEY`, `VIBENET_FAUCET_RPC_URL`,
  `VIBENET_FAUCET_CHAIN_ID`
- **Explorer indexer**: `VIBESCAN_RPC_HTTP_URL`, `VIBESCAN_RPC_WS_URL`,
  `VIBESCAN_CHAIN_ID`, `VIBESCAN_DB_PATH`
- **Optional volume mounts**: `VIBENET_CONFIG_PATH`,
  `VIBENET_CONTRACTS_PATH` (the landing page reads these to render
  features list and deployed contracts; defaults to
  `/config/config.json` and `/shared/contracts.json` which are mounted
  from sibling containers in the docker-compose)
