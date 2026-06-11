import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  type AuditTransactionEventRecord,
  bundleHistoryFromAuditEvents,
  rejectedTransactionFromAuditEvent,
  transactionMetadataFromAuditEvents,
} from "./audit-events";

const acceptedEvent: AuditTransactionEventRecord = {
  schema_version: "transaction-event/v1",
  event_id: "event-1",
  event_time: "2026-06-02T00:00:00Z",
  ingested_at: "2026-06-02T00:00:01Z",
  producer: "ingress-rpc",
  event_type: "SIMULATION_SUCCEEDED",
  tx_hash: "0xabc",
  block_number: null,
  data: {
    bundle_hash: "0xbundle",
    bundle_id: "bundle-id",
    meter_bundle_response: {
      bundleHash: "0xbundle",
      stateBlockNumber: 123,
      totalGasUsed: 21000,
      totalExecutionTimeUs: "500",
      stateRootTimeUs: "50",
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
  },
};

describe("audit event route adapters", () => {
  test("adapts audit bundle events to the existing bundle route shape", () => {
    const history = bundleHistoryFromAuditEvents("0xbundle", [acceptedEvent]);

    assert.equal(history?.history.length, 1);
    assert.equal(history?.history[0]?.event, "Received");
    assert.equal(
      history?.history[0]?.data.bundle?.meter_bundle_response.results[0]
        ?.txHash,
      "0xabc",
    );
  });

  test("derives transaction metadata from audit join fields", () => {
    const metadata = transactionMetadataFromAuditEvents([acceptedEvent]);

    assert.deepEqual(metadata?.bundle_ids, ["bundle-id"]);
  });

  test("adapts rejected audit events to the existing rejected route shape", () => {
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
