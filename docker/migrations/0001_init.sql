-- vibescan indexer schema (ported from crates/vibenet/explorer).
-- Everything derivable from RPC stays in the node; the only persisted state
-- is the cursor + the address-activity join index that plain JSON-RPC cannot
-- serve efficiently.

CREATE TABLE IF NOT EXISTS cursor (
    id                 INTEGER PRIMARY KEY CHECK (id = 0),
    last_indexed_block INTEGER NOT NULL,
    last_indexed_hash  TEXT    NOT NULL,
    updated_at         INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (
    number     INTEGER PRIMARY KEY,
    hash       TEXT    NOT NULL UNIQUE,
    timestamp  INTEGER NOT NULL,
    miner      TEXT    NOT NULL,
    tx_count   INTEGER NOT NULL,
    gas_used   INTEGER NOT NULL,
    gas_limit  INTEGER NOT NULL,
    base_fee   TEXT
);

CREATE TABLE IF NOT EXISTS txs (
    hash        TEXT    PRIMARY KEY,
    block_num   INTEGER NOT NULL,
    tx_index    INTEGER NOT NULL,
    from_addr   TEXT    NOT NULL,
    to_addr     TEXT,
    value       TEXT    NOT NULL,
    status      INTEGER NOT NULL,
    created     TEXT
);
CREATE INDEX IF NOT EXISTS idx_txs_block_num ON txs (block_num DESC, tx_index DESC);

-- address -> activity feed. role values:
--   0 = sender, 1 = recipient, 2 = creator
--   3 = erc20/721 log from, 4 = erc20/721 log to
CREATE TABLE IF NOT EXISTS address_activity (
    address    TEXT    NOT NULL,
    block_num  INTEGER NOT NULL,
    tx_index   INTEGER NOT NULL,
    log_index  INTEGER NOT NULL DEFAULT -1,
    tx_hash    TEXT    NOT NULL,
    role       INTEGER NOT NULL,
    token      TEXT,
    PRIMARY KEY (address, block_num, tx_index, log_index, role)
);
CREATE INDEX IF NOT EXISTS idx_activity_addr_block
    ON address_activity (address, block_num DESC, tx_index DESC, log_index DESC);

CREATE TABLE IF NOT EXISTS addresses (
    address TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS explorer_stats (
    id        INTEGER PRIMARY KEY CHECK (id = 0),
    blocks    INTEGER NOT NULL,
    txs       INTEGER NOT NULL,
    addresses INTEGER NOT NULL
);

INSERT INTO explorer_stats (id, blocks, txs, addresses)
VALUES (0, 0, 0, 0)
ON CONFLICT(id) DO NOTHING;
