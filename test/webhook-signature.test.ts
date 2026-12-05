import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { HsrcpayError, HsrcpayValidationError } from "../src/core/errors";
import {
  WEBHOOK_SIGNATURE_HEADER,
  WebhookSignatureError,
  constructWebhookEvent,
  verifyWebhookSignature,
} from "../src/modules/webhooks";

/** Signs exactly as the backend does: `sha256=` + hex HMAC-SHA256 of the UTF-8 body, keyed with the secret. */
const sign = (body: string, secret: string) => `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;

const SECRET = "whsec_test_1";

/** A body shaped like the backend's outgoing event envelope. */
const body = JSON.stringify({
  id: "ev_test_1",
  event: "payment.succeeded",
  metadata: { accountId: "acc_1", subjectId: "pay_1", subjectType: "payment" },
  createdAt: "2026-01-01T00:00:00.000Z",
  sandboxMode: true,
  data: { object: { object: "payment", id: "pay_1", account_id: "acc_1", status: "SUCCEEDED", amount: "1000" } },
});

describe("verifyWebhookSignature", () => {
  test("accepts the signature the backend produces", async () => {
    expect(await verifyWebhookSignature({ payload: body, signature: sign(body, SECRET), secret: SECRET })).toBe(true);
  });

  test("accepts the raw bytes of the body", async () => {
    const bytes = new TextEncoder().encode(body);
    expect(await verifyWebhookSignature({ payload: bytes, signature: sign(body, SECRET), secret: SECRET })).toBe(true);
  });

  test("hashes non-ASCII bodies as UTF-8", async () => {
    const unicode = JSON.stringify({ note: String.fromCharCode(0xf6, 0x20, 0x2713) });
    expect(await verifyWebhookSignature({ payload: unicode, signature: sign(unicode, SECRET), secret: SECRET })).toBe(true);
  });

  test("rejects a different secret", async () => {
    expect(await verifyWebhookSignature({ payload: body, signature: sign(body, "whsec_other"), secret: SECRET })).toBe(false);
  });

  test("rejects a changed body", async () => {
    const tampered = body.replace("1000", "1");
    expect(await verifyWebhookSignature({ payload: tampered, signature: sign(body, SECRET), secret: SECRET })).toBe(false);
  });

  test("rejects a missing header", async () => {
    expect(await verifyWebhookSignature({ payload: body, signature: null, secret: SECRET })).toBe(false);
    expect(await verifyWebhookSignature({ payload: body, signature: undefined, secret: SECRET })).toBe(false);
  });

  test("rejects the bare hex digest without the sha256= scheme", async () => {
    const hex = sign(body, SECRET).slice("sha256=".length);
    expect(await verifyWebhookSignature({ payload: body, signature: hex, secret: SECRET })).toBe(false);
  });

  test("rejects an uppercase digest, since the backend emits lowercase hex", async () => {
    const upper = `sha256=${sign(body, SECRET).slice("sha256=".length).toUpperCase()}`;
    expect(await verifyWebhookSignature({ payload: body, signature: upper, secret: SECRET })).toBe(false);
  });

  test("rejects a truncated or padded digest", async () => {
    const valid = sign(body, SECRET);
    expect(await verifyWebhookSignature({ payload: body, signature: valid.slice(0, -2), secret: SECRET })).toBe(false);
    expect(await verifyWebhookSignature({ payload: body, signature: `${valid}00`, secret: SECRET })).toBe(false);
  });

  test("rejects an empty secret before hashing", async () => {
    let error: unknown;
    try {
      await verifyWebhookSignature({ payload: body, signature: sign(body, ""), secret: "" });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(TypeError);
  });

  test("uses the header name the backend sends", () => {
    expect(WEBHOOK_SIGNATURE_HEADER).toBe("X-Hsrcpay-Signature");
  });
});

describe("constructWebhookEvent", () => {
  test("returns the parsed envelope when the signature matches", async () => {
    const event = await constructWebhookEvent({ payload: body, signature: sign(body, SECRET), secret: SECRET });
    expect(event.id).toBe("ev_test_1");
    expect(event.event).toBe("payment.succeeded");
    expect(event.metadata.accountId).toBe("acc_1");
    expect(event.sandboxMode).toBe(true);
    expect(event.data.object.object).toBe("payment");
  });

  test("throws WebhookSignatureError on a mismatch, without parsing the body", async () => {
    let error: unknown;
    try {
      await constructWebhookEvent({ payload: body, signature: sign(body, "whsec_other"), secret: SECRET });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(WebhookSignatureError);
    expect(error).toBeInstanceOf(HsrcpayError);
  });

  test("throws HsrcpayError when a correctly signed body is not JSON", async () => {
    const notJson = "not json";
    let error: unknown;
    try {
      await constructWebhookEvent({ payload: notJson, signature: sign(notJson, SECRET), secret: SECRET });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HsrcpayError);
    expect(error).not.toBeInstanceOf(WebhookSignatureError);
  });

  test("throws HsrcpayValidationError when a correctly signed body is not an event envelope", async () => {
    const notEnvelope = JSON.stringify({ id: "ev_1" });
    let error: unknown;
    try {
      await constructWebhookEvent({ payload: notEnvelope, signature: sign(notEnvelope, SECRET), secret: SECRET });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HsrcpayValidationError);
  });
});
