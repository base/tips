# vibenet

A public, ephemeral devnet for showing off in-flight Base features.

This directory holds everything `just vibe` needs to stand up the full
stack:

- The Next.js app (defined in the repo root) — landing page, faucet UI,
  block explorer
- `vibenet-setup` — one-shot Foundry container that sweeps anvil EOA
  balances on L1 + L2 into the faucet, then deploys demo contracts
  (USDV public-mint ERC-20, NFV public-mint ERC-721)
- `vibenet-config-renderer` — yq one-shot that renders `content.yaml`
  into `config.json` for the UI
- `proxyd` — per-method JSON-RPC rate limits in front of the L2
- `caddy` (production only) — TLS termination + subdomain routing

The base devnet itself (L1 anvil, L2 base-client, batcher, builder,
consensus) comes from `../base` (the sibling base/base repo).

## Public hostnames

| Hostname                   | What it serves              |
| -------------------------- | --------------------------- |
| `vibes.base.org`           | Landing page                |
| `rpc.vibes.base.org`       | JSON-RPC + WebSocket        |
| `explorer.vibes.base.org`  | Block explorer              |
| `faucet.vibes.base.org`    | Faucet UI + drip API        |

The Next.js app reads the `Host` header and rewrites internally to the
right page — single container serves all three UI subdomains.

## Running locally

```bash
cd base/ui                                # this repo
cp docker/vibenet/env.example docker/vibenet/env
just vibe                                 # uses base/base @ main
# or
just vibe my-feature-branch               # checkout that branch in ../base first
```

If `../base` doesn't exist, `just vibe` clones it.

Once up:

| URL                                | Service                                       |
| ---------------------------------- | --------------------------------------------- |
| `http://localhost:18080/`          | Landing page                                  |
| `http://localhost:18080/faucet`    | Faucet UI + drip API                          |
| `http://localhost:18080/explorer`  | Block explorer                                |
| `ws://localhost:18081/`            | WebSocket RPC (base-client direct)            |
| `http://localhost:18082/`          | HTTP RPC (proxyd)                             |

Override the bindings with `VIBENET_HOST_PORT` / `VIBENET_WS_HOST_PORT` /
`VIBENET_RPC_HOST_PORT` in `docker/vibenet/env`.

To rebuild only the Next.js container without resetting the chain
(block history, explorer index, and deployed contracts all survive):

```bash
just vibe-ui
```

To skip cloning `base/base` and pull a pre-built UI image instead:

```bash
VIBENET_UI_IMAGE=ghcr.io/base/ui:main just vibe
```

## Faucet integration

`FAUCET_ADDR` defaults to the first standard anvil account
(`0xf39Fd6e51...`), which the L1 anvil genesis already pre-funds with
10M ETH. On L2, the `deploy-contracts.sh` script sweeps the other
standard anvil EOAs' balances (~90K ETH total) into `FAUCET_ADDR` so
both chains have plenty of liquidity without any base/base
modifications.

To use a different faucet address (e.g. a freshly generated key for
production), set `FAUCET_ADDR` + `FAUCET_PRIVATE_KEY` in
`docker/vibenet/env`. The L1 + L2 sweep will route ~90K ETH on each
chain to that address.

Drip endpoints (all served by next-app):

- `POST /api/vibenet/faucet/drip` — ETH (0.1 ETH by default)
- `POST /api/vibenet/faucet/drip-usdv` — calls `USDV.mint(addr, 1000e6)`
- `POST /api/vibenet/faucet/drip-nfv` — calls `NFV.mint(addr)`

## Customizing what appears on the landing page

Edit [`content.yaml`](./content.yaml). The `vibenet-config-renderer`
container reads it at startup, converts to JSON, and writes it to a
shared volume that the Next.js app serves at `/api/vibenet/config`.
After editing, run `just vibe-ui` to re-render.

Fields:

- `title`, `subtitle` — page header
- `features` — array of `{title, description, link?}` cards
- `branch`, `commit` — auto-overwritten by `just vibe` from `git rev-parse`

## Customizing deployed contracts

Edit [`setup/contracts.yaml`](./setup/contracts.yaml) and drop any new
Solidity sources into [`setup/contracts/src/`](./setup/contracts/src/).
Each entry is:

```yaml
- name: myDemo                              # key in contracts.json
  artifact: src/MyDemo.sol:MyDemo           # forge target
  args: ["0x1234...", "{{ usdv }}"]         # optional; {{ }} resolves from
                                            # previously-deployed entries
```

Deployed addresses are published at `/api/vibenet/contracts` and
surfaced on the landing page automatically.

## Production deployment

Cloudflare proxies public traffic (orange-cloud) to Caddy's `:443` TLS
listener. The Caddy overlay (`caddy.yml`) auto-activates when a
Cloudflare Origin CA certificate is installed at
`/etc/vibenet/tls/origin.{crt,key}` on the host.

Generate the cert pair from the Cloudflare dashboard:
SSL/TLS → Origin Server → Create Certificate, covering
`vibes.base.org` and `*.vibes.base.org`. Then on the host:

```bash
sudo install -d -m 0755 /etc/vibenet/tls
sudo tee /etc/vibenet/tls/origin.crt > /dev/null  # paste cert
sudo tee /etc/vibenet/tls/origin.key > /dev/null  # paste key
sudo chmod 0644 /etc/vibenet/tls/origin.crt
sudo chmod 0600 /etc/vibenet/tls/origin.key
```

## File map

```
docker/vibenet/
  README.md                  (this file)
  env.example                host env template — copy to ./env
  compose.yml                overlay on base/base's docker-compose.yml
  caddy.yml                  prod-only: Caddy TLS gateway
  Caddyfile                  prod-only: TLS + subdomain routing
  content.yaml               editable UI content (features list)
  proxyd-ratelimit.toml      per-method JSON-RPC rate limits
  setup/
    Dockerfile               build image for foundry-based deployer
    contracts.yaml           list of contracts to deploy
    contracts/               foundry project: src/*.sol
    deploy-contracts.sh      entrypoint: sweeps L1+L2 anvil → faucet,
                             then deploys contracts.yaml entries
```
