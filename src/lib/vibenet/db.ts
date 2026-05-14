import { readFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const DB_PATH = process.env.VIBESCAN_DB_PATH ?? "/data/vibescan.db";
const MIGRATION_PATH = path.join(
  process.cwd(),
  "docker/migrations/0001_init.sql",
);

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  _db = new Database(DB_PATH);
  _db.pragma("journal_mode = WAL");
  _db.pragma("synchronous = NORMAL");
  const migration = readFileSync(MIGRATION_PATH, "utf8");
  _db.exec(migration);
  return _db;
}

export interface BlockRow {
  number: number;
  hash: string;
  timestamp: number;
  miner: string;
  tx_count: number;
  gas_used: number;
  gas_limit: number;
  base_fee: string | null;
}

export interface TxRow {
  hash: string;
  block_num: number;
  tx_index: number;
  from_addr: string;
  to_addr: string | null;
  value: string;
  status: number;
  created: string | null;
}

export interface ActivityRow {
  address: string;
  block_num: number;
  tx_index: number;
  log_index: number;
  tx_hash: string;
  role: number;
  token: string | null;
}

export interface StatsRow {
  blocks: number;
  txs: number;
  addresses: number;
}

export function getStats(): StatsRow {
  const db = getDb();
  return db
    .prepare("SELECT blocks, txs, addresses FROM explorer_stats WHERE id = 0")
    .get() as StatsRow;
}

export function getRecentBlocks(limit = 20): BlockRow[] {
  const db = getDb();
  return db
    .prepare("SELECT * FROM blocks ORDER BY number DESC LIMIT ?")
    .all(limit) as BlockRow[];
}

export function getRecentTxs(limit = 20): TxRow[] {
  const db = getDb();
  return db
    .prepare("SELECT * FROM txs ORDER BY block_num DESC, tx_index DESC LIMIT ?")
    .all(limit) as TxRow[];
}

export function getBlockHash(number: number): string | null {
  const db = getDb();
  const row = db
    .prepare("SELECT hash FROM blocks WHERE number = ?")
    .get(number) as { hash: string } | undefined;
  return row?.hash ?? null;
}

export function getAddressActivity(address: string, limit = 50): ActivityRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM address_activity
       WHERE address = ?
       ORDER BY block_num DESC, tx_index DESC, log_index DESC
       LIMIT ?`,
    )
    .all(address.toLowerCase(), limit) as ActivityRow[];
}

export function getCursor(): {
  last_indexed_block: number;
  last_indexed_hash: string;
} | null {
  const db = getDb();
  return (db
    .prepare(
      "SELECT last_indexed_block, last_indexed_hash FROM cursor WHERE id = 0",
    )
    .get() ?? null) as {
    last_indexed_block: number;
    last_indexed_hash: string;
  } | null;
}
