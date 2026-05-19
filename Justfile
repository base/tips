# base/ui — Next.js app + vibenet devnet integration.
#
# All `vibe*` recipes compose this repo's docker/vibenet/ overlay on top
# of the base/base devnet (sibling repo at ../base). They use
# `--project-directory $(pwd)` so paths inside docker/vibenet/compose.yml
# resolve from this repo's root.
#
# Usage:
#   just vibe                  — bring up vibenet against base/base main
#   just vibe <branch>         — checkout <branch> in ../base first
#   just vibe-down             — tear down, wipe volumes + chain state
#   just vibe-ui               — rebuild just the Next.js container
#                                (preserves chain state + explorer index)
#   just vibe-logs [services]  — tail logs
#   just vibe-ps   [services]  — container status
#
# First-time: clones ../base/ if missing. Caddy TLS overlay (production)
# auto-enables when /etc/vibenet/tls/origin.crt exists.

_ui_root := justfile_directory()
# base/base sibling. Computed at justfile parse time so all recipes share it.
_base_repo := justfile_directory() / '..' / 'base'

# These two are referenced as ${VIBENET_UI_ROOT} / ${BASE_REPO_ROOT} inside
# docker/vibenet/compose.yml and caddy.yml so the bind-mount + build-context
# paths are absolute regardless of which directory `docker compose` is
# invoked from.
export VIBENET_UI_ROOT := _ui_root
export BASE_REPO_ROOT := _base_repo

# Helper: compose args common to every vibe* recipe.
# We cd into base/base/etc/docker before invoking so that env_file directives
# inside base/base's docker-compose.yml (which point at the bare filename
# "devnet-env") resolve correctly. Paths in our docker/vibenet/compose.yml
# are still resolved relative to that file's own location (base/ui/docker/
# vibenet/), so they work regardless of the cwd.
_compose := '\
    --env-file devnet-env \
    --env-file ' + _ui_root + '/docker/vibenet/env \
    -f docker-compose.yml \
    -f ' + _ui_root + '/docker/vibenet/compose.yml'

# Default: list available recipes.
default:
    @just --list

# Bring up the full vibenet stack against base/base @ <branch> (default: main).
# Clones ../base as a sibling if missing.
vibe branch="main":
    #!/usr/bin/env bash
    set -euo pipefail

    if [ ! -d {{ _base_repo }} ]; then
      echo "[vibe] base/base not found at {{ _base_repo }} — cloning..."
      git clone git@github.com:base/base.git {{ _base_repo }}
    fi

    echo "[vibe] base/base @ {{ branch }}"
    git -C {{ _base_repo }} fetch --quiet origin {{ branch }} 2>/dev/null \
      || git -C {{ _base_repo }} fetch --quiet origin
    git -C {{ _base_repo }} checkout --quiet {{ branch }}
    git -C {{ _base_repo }} pull --ff-only --quiet 2>/dev/null || true

    if [ ! -f docker/vibenet/env ]; then
      echo "ERROR: docker/vibenet/env missing. Copy from docker/vibenet/env.example." >&2
      exit 1
    fi

    # The vibenet UI footer surfaces the BASE/BASE branch/commit (that's
    # what determines the devnet behavior — base/ui is just the surface).
    export VIBENET_BRANCH="$(git -C {{ _base_repo }} rev-parse --abbrev-ref HEAD)"
    export VIBENET_COMMIT="$(git -C {{ _base_repo }} rev-parse --short HEAD)"

    caddy_overlay=
    if [ -f /etc/vibenet/tls/origin.crt ]; then
      caddy_overlay="-f {{ _ui_root }}/docker/vibenet/caddy.yml"
      echo "[vibe] Caddy TLS overlay enabled (/etc/vibenet/tls/origin.crt found)"
    fi

    # Tear down anything from a previous run so we always start clean.
    just vibe-down >/dev/null 2>&1 || true

    # Pre-build every image we need, THEN `up --no-build`. We can't use
    # `up --build` because setup-l1 and setup-l2 both have build configs
    # that emit the same `devnet-setup:local` image tag — `up --build`
    # runs them in parallel and the second export hits
    #   "image devnet-setup:local: already exists"
    # which kills the whole compose-up. base/base's own Justfile dodges
    # this by pre-building everything and running `up --no-build`; we
    # mirror that here.
    echo "[vibe] pre-building images..."

    # 1) base devnet rust services (client / builder / consensus / batcher)
    case "$(uname -m)" in
      x86_64)        platform_pair="linux-amd64" ;;
      arm64|aarch64) platform_pair="linux-arm64" ;;
      *) echo "unsupported architecture: $(uname -m)" >&2; exit 1 ;;
    esac
    ( cd {{ _base_repo }} \
      && PROFILE=dev PLATFORM_PAIR="$platform_pair" \
         docker buildx bake -f etc/docker/docker-bake.hcl devnet --load )

    # 2) devnet-setup (the one that was racing — used by setup-l1 + setup-l2)
    docker build -t devnet-setup:local \
      -f {{ _base_repo }}/etc/docker/Dockerfile.devnet \
      {{ _base_repo }}

    # 3) proxyd (Go service from base/base's etc/docker context)
    docker build -t proxyd:local \
      -f {{ _base_repo }}/etc/docker/Dockerfile.proxyd \
      {{ _base_repo }}/etc/docker

    # 4) vibenet-setup (foundry deployer, lives in this repo)
    docker build -t vibenet-setup:local {{ _ui_root }}/docker/vibenet/setup

    # 5) the Next.js app — skip if a pre-built image is pinned
    if [ -z "${VIBENET_UI_IMAGE:-}" ]; then
      docker build -t vibenet-ui:local {{ _ui_root }}
    fi

    echo "[vibe] starting stack..."
    cd {{ _base_repo }}/etc/docker && docker compose {{ _compose }} $caddy_overlay up -d --no-build

# Stop vibenet and wipe all data, including named volumes (vibescan SQLite,
# rendered config, shared contracts.json). The chain state in ../base/.devnet
# also gets wiped so the next `just vibe` starts from a fresh genesis.
vibe-down:
    #!/usr/bin/env bash
    set -euo pipefail
    caddy_overlay=
    if [ -f /etc/vibenet/tls/origin.crt ]; then
      caddy_overlay="-f {{ _ui_root }}/docker/vibenet/caddy.yml"
    fi
    cd {{ _base_repo }}/etc/docker && docker compose {{ _compose }} $caddy_overlay \
      down --remove-orphans -v 2>/dev/null || true
    if [ -d {{ _base_repo }}/.devnet ]; then
      docker run --rm -v "$(cd {{ _base_repo }} && pwd)/.devnet:/devnet" \
        alpine sh -c 'rm -rf /devnet/*' 2>/dev/null || true
    fi

# Rebuild just the Next.js UI container without resetting the chain. Block
# history, explorer index, and deployed contracts all survive.
vibe-ui:
    #!/usr/bin/env bash
    set -euo pipefail
    if [ ! -f docker/vibenet/env ]; then
      echo "ERROR: docker/vibenet/env missing." >&2
      exit 1
    fi
    export VIBENET_BRANCH="$(git -C {{ _base_repo }} rev-parse --abbrev-ref HEAD)"
    export VIBENET_COMMIT="$(git -C {{ _base_repo }} rev-parse --short HEAD)"
    caddy_overlay=
    if [ -f /etc/vibenet/tls/origin.crt ]; then
      caddy_overlay="-f {{ _ui_root }}/docker/vibenet/caddy.yml"
    fi
    cd {{ _base_repo }}/etc/docker && docker compose {{ _compose }} $caddy_overlay \
      up -d --no-deps --build --force-recreate next-app
    cd {{ _base_repo }}/etc/docker && docker compose {{ _compose }} $caddy_overlay \
      up -d --no-deps --force-recreate vibenet-config-renderer

# Tail logs from vibenet containers (optionally filter by service names).
vibe-logs *services:
    #!/usr/bin/env bash
    set -euo pipefail
    caddy_overlay=
    if [ -f /etc/vibenet/tls/origin.crt ]; then
      caddy_overlay="-f {{ _ui_root }}/docker/vibenet/caddy.yml"
    fi
    cd {{ _base_repo }}/etc/docker && docker compose {{ _compose }} $caddy_overlay logs -f {{ services }}

# Container status (optionally filter by service names).
vibe-ps *services:
    #!/usr/bin/env bash
    set -euo pipefail
    caddy_overlay=
    if [ -f /etc/vibenet/tls/origin.crt ]; then
      caddy_overlay="-f {{ _ui_root }}/docker/vibenet/caddy.yml"
    fi
    cd {{ _base_repo }}/etc/docker && docker compose {{ _compose }} $caddy_overlay ps {{ services }}

# Run the Next.js app standalone against an already-running devnet (no Docker
# rebuild). Useful for hot-reload UI iteration.
dev:
    npm run dev
