import type {
  BundleEvent,
  BundleHistory,
  MeterBundleResponse,
  RejectedTransaction,
  RejectionReason,
  TransactionMetadata,
} from "@/lib/transaction-data";

const AUDIT_RPC_URL =
  process.env.TIPS_UI_AUDIT_RPC_URL || "http://localhost:8080";

export interface AuditTransactionEventRecord {
  schema_version: string;
  event_id: string;
  event_time: string;
  ingested_at: string;
  producer: string;
  event_type: string;
  network?: string | null;
  tx_hash?: string | null;
  block_hash?: string | null;
  block_number?: number | null;
  payload_id?: string | null;
  request_id?: string | null;
  data: Record<string, unknown>;
}

interface JsonRpcResponse<T> {
  result?: T;
  error?: { code: number; message: string };
}

async function auditRpc<T>(method: string, params: unknown[]): Promise<T> {
  const response = await fetch(AUDIT_RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    }),
  });

  if (!response.ok) {
    throw new Error(`audit RPC HTTP ${response.status}`);
  }

  const body = (await response.json()) as JsonRpcResponse<T>;
  if (body.error) {
    throw new Error(body.error.message);
  }
  if (body.result === undefined) {
    throw new Error("audit RPC response missing result");
  }
  return body.result;
}

export async function getAuditEventsByTransactionHash(
  hash: string,
  limit = 500,
): Promise<AuditTransactionEventRecord[]> {
  return auditRpc("base_getTransactionEventsByHash", [hash, limit]);
}

export async function getAuditEventsByBlockNumber(
  blockNumber: number,
  limit = 500,
): Promise<AuditTransactionEventRecord[]> {
  return auditRpc("base_getTransactionEventsByBlockNumber", [
    blockNumber,
    limit,
  ]);
}

export async function getAuditEventsByBlockHash(
  blockHash: string,
  limit = 500,
): Promise<AuditTransactionEventRecord[]> {
  return auditRpc("base_getTransactionEventsByBlockHash", [blockHash, limit]);
}

export async function getAuditEventsByBundle(
  bundleKey: string,
  limit = 500,
): Promise<AuditTransactionEventRecord[]> {
  return auditRpc("base_getTransactionEventsByBundle", [bundleKey, limit]);
}

export async function getAuditRejectedTransactionEvents(
  limit = 100,
): Promise<AuditTransactionEventRecord[]> {
  return auditRpc("base_getRejectedTransactionEvents", [{ limit }]);
}

export function transactionMetadataFromAuditEvents(
  events: AuditTransactionEventRecord[],
): TransactionMetadata | null {
  if (events.length === 0) return null;

  const bundleIds = Array.from(
    new Set(
      events
        .map((event) => stringField(event.data.bundle_id))
        .filter((value): value is string => value !== null),
    ),
  );
  const bundleHashes = Array.from(
    new Set(
      events
        .map((event) => stringField(event.data.bundle_hash))
        .filter((value): value is string => value !== null),
    ),
  );

  return {
    bundle_ids: bundleIds.length > 0 ? bundleIds : bundleHashes,
    sender: "",
    nonce: "",
  };
}

export function bundleHistoryFromAuditEvents(
  bundleKey: string,
  events: AuditTransactionEventRecord[],
): BundleHistory | null {
  if (events.length === 0) return null;
  return {
    history: events
      .map((event) => bundleEventFromAuditEvent(bundleKey, event))
      .sort((lhs, rhs) => lhs.data.timestamp - rhs.data.timestamp),
  };
}

export function meterBundleResponseFromAuditEvent(
  event: AuditTransactionEventRecord,
): MeterBundleResponse | null {
  if (
    event.event_type !== "SIMULATION_SUCCEEDED" &&
    event.event_type !== "BUILDER_REJECTED"
  ) {
    return null;
  }
  return meterBundleResponseFromData(event.data);
}

export function rejectedTransactionFromAuditEvent(
  event: AuditTransactionEventRecord,
): RejectedTransaction | null {
  if (
    event.event_type !== "SIMULATION_FAILED" &&
    event.event_type !== "BUILDER_REJECTED"
  ) {
    return null;
  }

  const txHash = event.tx_hash;
  if (!txHash) return null;

  return {
    blockNumber:
      event.block_number ?? numberField(event.data.state_block_number) ?? 0,
    txHash,
    reason: rejectionReasonFromData(event.data),
    timestamp: Math.floor(Date.parse(event.event_time) / 1000),
    metering: meterBundleResponseFromData(event.data),
  };
}

function bundleEventFromAuditEvent(
  bundleKey: string,
  event: AuditTransactionEventRecord,
): BundleEvent {
  const timestamp = Date.parse(event.event_time);
  if (event.event_type === "SIMULATION_SUCCEEDED") {
    return {
      event: "Received",
      data: {
        key: event.event_id,
        timestamp,
        bundle: {
          uuid: stringField(event.data.bundle_id) ?? bundleKey,
          txs: [],
          block_number: String(event.data.state_block_number ?? ""),
          max_timestamp: 0,
          reverting_tx_hashes: event.tx_hash ? [event.tx_hash] : [],
          meter_bundle_response: meterBundleResponseFromData(event.data),
        },
      },
    };
  }

  return {
    event: event.event_type,
    data: {
      key: event.event_id,
      timestamp,
      block_number:
        event.block_number ??
        numberField(event.data.state_block_number) ??
        undefined,
      block_hash: event.block_hash ?? undefined,
      reason:
        stringField(event.data.rejection_reason) ??
        stringField(event.data.reason) ??
        undefined,
    },
  };
}

function meterBundleResponseFromData(
  data: Record<string, unknown>,
): MeterBundleResponse {
  const metering = recordField(data.meter_bundle_response) ?? data;
  return {
    bundleGasPrice: "0",
    bundleHash:
      stringField(metering.bundleHash) ?? stringField(data.bundle_hash) ?? "",
    coinbaseDiff: "0",
    ethSentToCoinbase: "0",
    gasFees: "0",
    results: arrayField(metering.results).map((result) => ({
      coinbaseDiff: "0",
      ethSentToCoinbase: "0",
      fromAddress: stringField(result.fromAddress) ?? "",
      gasFees: "0",
      gasPrice: "0",
      gasUsed: numberField(result.gasUsed) ?? 0,
      toAddress: stringField(result.toAddress) ?? "",
      txHash: stringField(result.txHash) ?? "",
      value: "0",
      executionTimeUs: numberField(result.executionTimeUs) ?? 0,
    })),
    stateBlockNumber: numberField(metering.stateBlockNumber) ?? 0,
    totalGasUsed: numberField(metering.totalGasUsed) ?? 0,
    totalExecutionTimeUs: numberField(metering.totalExecutionTimeUs) ?? 0,
    stateRootTimeUs: numberField(metering.stateRootTimeUs) ?? 0,
    stateRootAccountLeafCount:
      numberField(metering.stateRootAccountLeafCount) ?? 0,
    stateRootAccountBranchCount:
      numberField(metering.stateRootAccountBranchCount) ?? 0,
    stateRootStorageLeafCount:
      numberField(metering.stateRootStorageLeafCount) ?? 0,
    stateRootStorageBranchCount:
      numberField(metering.stateRootStorageBranchCount) ?? 0,
  };
}

function rejectionReasonFromData(
  data: Record<string, unknown>,
): RejectionReason | string {
  const reason = data.reason;
  if (isRecord(reason)) {
    return reason as RejectionReason;
  }

  const rejectionReason = stringField(data.rejection_reason);
  if (rejectionReason !== null) {
    return rejectionReason;
  }

  return {};
}

function stringField(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberField(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function arrayField(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function recordField(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
