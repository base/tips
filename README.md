# base/ui

Next.js app + the entire vibenet devnet integration. A single instance
serves three subdomains via host-based routing:

| Subdomain                  | Pages served                                     |
| -------------------------- | ------------------------------------------------ |
| `vibes.base.org`           | Landing page (chain ID, contracts, "Add to wallet") |
| `faucet.vibes.base.org`    | Faucet UI + drip API (ETH / USDV / NFV)          |
| `explorer.vibes.base.org`  | Block explorer (vibescan)                        |

Subdomain routing happens in [`src/proxy.ts`](./src/proxy.ts), which reads
the `Host` header and rewrites internally to the matching `/faucet` or
`/explorer/*` path. The TIPS tool (separate product) is served at `/tips`.

This repo owns the full vibenet product surface: UI, Caddy ingress,
demo contracts (USDV/NFV), the faucet, the block explorer, and the
docker compose orchestration. The only thing it depends on is the
sibling [base/base](https://github.com/base/base) repo for the core
devnet (L1 anvil, L2 base-client, batcher, builder, consensus). No
modifications to base/base are needed.

---

## Running locally

```bash
git clone git@github.com:base/ui.git
cd ui
cp docker/vibenet/env.example docker/vibenet/env

just vibe                                 # uses base/base @ main
just vibe my-base-branch                  # checkout that branch in ../base
```

`just vibe` clones the sibling `../base` repo if it doesn't exist and
checks out the requested branch before bringing up the stack.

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

Common recipes:

```bash
just vibe-ui     # rebuild only the Next.js container (chain state survives)
just vibe-down   # tear everything down and wipe volumes + chain state
just vibe-logs [services]
just vibe-ps    [services]
```

To skip cloning `base/base` source and use a pre-built UI image:

```bash
VIBENET_UI_IMAGE=ghcr.io/base/ui:main just vibe
```

For the full vibenet ops + customization guide (faucet config,
contracts list, content edits, production TLS), see
[`docker/vibenet/README.md`](./docker/vibenet/README.md).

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
[`docker/vibenet/Caddyfile`](./docker/vibenet/Caddyfile).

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
