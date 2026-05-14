#!/bin/sh
set -e

# Start the background indexer (writes to SQLite, reads from node via RPC)
node scripts/indexer.mjs &

# Start Next.js server in foreground so Docker tracks its exit code
exec npm start
