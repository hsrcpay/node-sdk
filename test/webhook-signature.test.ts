import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
  HsrcpayError,
  WEBHOOK_SIGNATURE_HEADERS,
  WebhookSignatureError,
  constructWebhookEvent,
  verifyWebhookSignature,
  type VerifyWebhookParams,
} from "../src";

const SECRET = "whsec_test_1";
const NOW = 1_767_225_600; // 2026-01-01T00:00:00Z

const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data, "utf8").digest("hex");

/** The scheme the API documents: `t=<unix seconds>,v1=<hex HMAC-SHA256(secret, t + "." + body)>`. */
const signTimestamped = (body: string, secret: string, t = NOW) => `t=${t},v1=${hmac(secret, `${t}.${body}`)}`;
/** The older scheme: `sha256=` + hex HMAC-SHA256 of the body. */
const signHex = (body: string, secret: string) => `sha256=${hmac(secret, body)}`;

/** A body shaped like the backend's outgoing event envelope. */
const body = JSON.stringify({
  id: "ev_test_1",
  event: "payment.succeeded",
  metadata: { accountId: "acc_1", subjectId: "pay_1", subjectType: "payment" },
  createdAt: "2026-01-01T00:00:00.000Z",
  sandboxMode: true,
  data: { object: { object: "payment", id: "pay_1", account_id: "acc_1", status: "SUCCEEDED", amount: 1000 } },
});

const verify = (params: Partial<VerifyWebhookParams>) =>
  verifyWebhookSignature({ payload: body, signature: signTimestamped(body, SECRET), secret: SECRET, now: NOW, ...params });

const rejection = async (params: Partial<VerifyWebhookParams>): Promise<unknown> => {
  try {
    await verify(params);
  } catch (e) {
    return e;
  }
  throw new Error("expected the signature to be rejected");
};

describe("verifyWebhookSignature: timestamped scheme", () => {
  test("accepts the signature the API produces", async () => {
    await expect(verify({})).resolves.toBeUndefined();
  });

  test("accepts the raw bytes of the body, as Uint8Array or ArrayBuffer", async () => {
    const bytes = new TextEncoder().encode(body);
    await expect(verify({ payload: bytes })).resolves.toBeUndefined();
    await expect(verify({ payload: bytes.buffer.slice(0) as ArrayBuffer })).resolves.toBeUndefined();
  });

  test("hashes non-ASCII bodies as UTF-8", async () => {
    const unicode = JSON.stringify({ note: String.fromCharCode(0xf6, 0x20, 0x2713) });
    await expect(verify({ payload: unicode, signature: signTimestamped(unicode, SECRET) })).resolves.toBeUndefined();
  });

  test("accepts any of several v1 signatures", async () => {
    const valid = signTimestamped(body, SECRET);
    const header = `t=${NOW},v1=${"0".repeat(64)},${valid.split(",")[1]}`;
    await expect(verify({ signature: header })).resolves.toBeUndefined();
  });

  test("accepts any of several secrets while one is rotated", async () => {
    await expect(verify({ secret: ["whsec_new", SECRET] })).resolves.toBeUndefined();
  });

  test("rejects a different secret", async () => {
    const error = await rejection({ signature: signTimestamped(body, "whsec_other") });
    expect(error).toBeInstanceOf(WebhookSignatureError);
    expect((error as Error).message).toContain("does not match");
  });

  test("rejects a changed body", async () => {
    expect(await rejection({ payload: body.replace("1000", "1") })).toBeInstanceOf(WebhookSignatureError);
  });

  test("rejects a signature whose timestamp was swapped", async () => {
    const [, v1] = signTimestamped(body, SECRET).split(",");
    expect(await rejection({ signature: `t=${NOW + 1},${v1}` })).toBeInstanceOf(WebhookSignatureError);
  });

  test("rejects a timestamp outside the tolerance, in either direction", async () => {
    const old = NOW - DEFAULT_WEBHOOK_TOLERANCE_SECONDS - 1;
    const future = NOW + DEFAULT_WEBHOOK_TOLERANCE_SECONDS + 1;
    for (const t of [old, future]) {
      const error = await rejection({ signature: signTimestamped(body, SECRET, t) });
      expect(error).toBeInstanceOf(WebhookSignatureError);
      expect((error as Error).message).toContain("tolerance");
    }
  });

  test("accepts a timestamp exactly at the tolerance and honors a custom one", async () => {
    await expect(verify({ signature: signTimestamped(body, SECRET, NOW - DEFAULT_WEBHOOK_TOLERANCE_SECONDS) })).resolves.toBeUndefined();
    const old = NOW - 3600;
    await expect(verify({ signature: signTimestamped(body, SECRET, old), toleranceSeconds: 3600 })).resolves.toBeUndefined();
    expect(await rejection({ signature: signTimestamped(body, SECRET, NOW - 10), toleranceSeconds: 5 })).toBeInstanceOf(WebhookSignatureError);
  });

  test("rejects a malformed timestamp", async () => {
    const [, v1] = signTimestamped(body, SECRET).split(",");
    const error = await rejection({ signature: `t=abc,${v1}` });
    expect((error as Error).message).toContain("Malformed");
  });

  test("the default tolerance is five minutes", () => {
    expect(DEFAULT_WEBHOOK_TOLERANCE_SECONDS).toBe(300);
  });
});

describe("verifyWebhookSignature: sha256 scheme", () => {
  test("accepts a sha256= signature of the body", async () => {
    await expect(verify({ signature: signHex(body, SECRET) })).resolves.toBeUndefined();
  });

  test("rejects a different secret or a changed body", async () => {
    expect(await rejection({ signature: signHex(body, "whsec_other") })).toBeInstanceOf(WebhookSignatureError);
    expect(await rejection({ payload: body.replace("1000", "1"), signature: signHex(body, SECRET) })).toBeInstanceOf(WebhookSignatureError);
  });

  test("rejects an uppercase digest, since the API emits lowercase hex", async () => {
    const upper = `sha256=${hmac(SECRET, body).toUpperCase()}`;
    expect(await rejection({ signature: upper })).toBeInstanceOf(WebhookSignatureError);
  });

  test("rejects a truncated or padded digest", async () => {
    const valid = signHex(body, SECRET);
    expect(await rejection({ signature: valid.slice(0, -2) })).toBeInstanceOf(WebhookSignatureError);
    expect(await rejection({ signature: `${valid}00` })).toBeInstanceOf(WebhookSignatureError);
  });

  test("rejects the bare hex digest without a scheme", async () => {
    const error = await rejection({ signature: hmac(SECRET, body) });
    expect((error as Error).message).toContain("Unrecognized");
  });
});

describe("verifyWebhookSignature: header and secret handling", () => {
  test("reads the signature from request headers, preferring Hsrcpay-Signature", async () => {
    expect(WEBHOOK_SIGNATURE_HEADERS).toEqual(["Hsrcpay-Signature", "X-Hsrcpay-Signature"]);
    const signature = signTimestamped(body, SECRET);
    await expect(verify({ signature: new Headers({ "Hsrcpay-Signature": signature }) })).resolves.toBeUndefined();
    await expect(verify({ signature: new Headers({ "X-Hsrcpay-Signature": signature }) })).resolves.toBeUndefined();
    await expect(verify({ signature: { "hsrcpay-signature": signature } })).resolves.toBeUndefined();
    await expect(verify({ signature: { "x-hsrcpay-signature": [signature] } })).resolves.toBeUndefined();
    const both = new Headers({ "Hsrcpay-Signature": signature, "X-Hsrcpay-Signature": "sha256=00" });
    await expect(verify({ signature: both })).resolves.toBeUndefined();
  });

  test("rejects a missing header", async () => {
    for (const signature of [null, undefined, "", new Headers(), {}]) {
      const error = await rejection({ signature });
      expect(error).toBeInstanceOf(WebhookSignatureError);
      expect((error as Error).message).toContain("Missing");
    }
  });

  test("rejects an empty secret before hashing", async () => {
    for (const secret of ["", [], [SECRET, ""]]) {
      const error = await rejection({ secret });
      expect(error).toBeInstanceOf(WebhookSignatureError);
      expect((error as Error).message).toContain("secret");
    }
  });

  test("WebhookSignatureError is an HsrcpayError", async () => {
    expect(await rejection({ signature: signHex(body, "x") })).toBeInstanceOf(HsrcpayError);
  });
});

describe("constructWebhookEvent", () => {
  test("returns the parsed envelope when the signature matches", async () => {
    type PaymentEvent = { object: { object: string; id: string } };
    const event = await constructWebhookEvent<PaymentEvent>({ payload: body, signature: signTimestamped(body, SECRET), secret: SECRET, now: NOW });
    expect(event.id).toBe("ev_test_1");
    expect(event.event).toBe("payment.succeeded");
    expect((event.metadata as { accountId: string }).accountId).toBe("acc_1");
    expect(event.sandboxMode).toBe(true);
    expect(event.data.object.object).toBe("payment");
  });

  test("parses a byte payload", async () => {
    const event = await constructWebhookEvent({ payload: new TextEncoder().encode(body), signature: signHex(body, SECRET), secret: SECRET });
    expect(event.id).toBe("ev_test_1");
  });

  test("throws WebhookSignatureError on a mismatch, without parsing the body", async () => {
    let error: unknown;
    try {
      await constructWebhookEvent({ payload: "not json", signature: signHex(body, SECRET), secret: SECRET });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(WebhookSignatureError);
  });

  test("throws HsrcpayError when a correctly signed body is not JSON", async () => {
    const notJson = "not json";
    let error: unknown;
    try {
      await constructWebhookEvent({ payload: notJson, signature: signHex(notJson, SECRET), secret: SECRET });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HsrcpayError);
    expect(error).not.toBeInstanceOf(WebhookSignatureError);
  });
});
