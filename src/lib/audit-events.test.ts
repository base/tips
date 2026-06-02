import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  type AuditTransactionEventRecord,
  bundleHistoryFromAuditEvents,
  isAuditEventBackend,
  rejectedTransactionFromAuditEvent,
  transactionMetadataFromAuditEvents,
} from "./audit-events";

const acceptedEvent: AuditTransactionEventRecord = {
  schema_version: "transaction-event/v1",
  event_id: "event-1",
  event_time: "2026-06-02T00:00:00Z",
  ingested_at: "2026-06-02T00:00:01Z",
  producer: "ingress-rpc",
  event_type: "SIMULATION_ACCEPTED",
  tx_hash: "0xabc",
  block_number: null,
  data: {
    bundle_hash: "0xbundle",
    bundle_id: "bundle-id",
    state_block_number: 123,
    total_gas_used: 21000,
    total_execution_time_us: "500",
    state_root_time_us: "50",
    results: [
      {
        txHash: "0xabc",
        fromAddress: "0xsender",
        toAddress: "0xto",
        gasUsed: 21000,
        executionTimeUs: "500",
      },
    ],
  },
};

describe("audit event route adapters", () => {
  test("old mode remains the default unless the audit backend flag is set", () => {
    delete process.env.TIPS_UI_QUERY_BACKEND;
    assert.equal(isAuditEventBackend(), false);

    process.env.TIPS_UI_QUERY_BACKEND = "audit";
    assert.equal(isAuditEventBackend(), true);
    delete process.env.TIPS_UI_QUERY_BACKEND;
  });

  test("new mode adapts audit bundle events to the existing bundle route shape", () => {
    const history = bundleHistoryFromAuditEvents("0xbundle", [acceptedEvent]);

    assert.equal(history?.history.length, 1);
    assert.equal(history?.history[0]?.event, "Received");
    assert.equal(
      history?.history[0]?.data.bundle?.meter_bundle_response.results[0]
        ?.txHash,
      "0xabc",
    );
  });

  test("new mode derives transaction metadata from audit join fields", () => {
    const metadata = transactionMetadataFromAuditEvents([acceptedEvent]);

    assert.deepEqual(metadata?.bundle_ids, ["bundle-id"]);
  });

  test("new mode adapts rejected audit events to the existing rejected route shape", () => {
    const rejected = rejectedTransactionFromAuditEvent({
      ...acceptedEvent,
      event_id: "event-2",
      event_type: "BUILDER_REJECTED",
      block_number: 123,
      data: {
        ...acceptedEvent.data,
        reason: {
          executionTimeExceeded: {
            tx_time_us: 1000,
            limit_us: 500,
          },
        },
      },
    });

    assert.equal(rejected?.blockNumber, 123);
    assert.equal(rejected?.txHash, "0xabc");
    assert.equal(rejected?.metering.totalGasUsed, 21000);
  });
});
