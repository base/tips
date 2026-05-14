#!/bin/sh
set -e

# Start the background indexer (writes to SQLite, reads from node via RPC)
node scripts/indexer.mjs &
INDEXER_PID=$!

# Start Next.js server in foreground so Docker tracks its exit code
exec node server.js
