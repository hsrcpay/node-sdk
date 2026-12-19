import { describe, expect, test } from "bun:test";
import {
  HsrcpayAbortError,
  HsrcpayApiError,
  HsrcpayAuthenticationError,
  HsrcpayBadRequestError,
  HsrcpayClient,
  HsrcpayConflictError,
  HsrcpayConnectionError,
  HsrcpayInternalServerError,
  HsrcpayNotFoundError,
  HsrcpayPermissionDeniedError,
  HsrcpayRateLimitError,
  HsrcpayTimeoutError,
  HsrcpayUnprocessableEntityError,
} from "../src";
import { confirmData } from "./fixtures";
import { fail, mockFetch, ok, samplePayment } from "./helpers";

const client = (fetch: ReturnType<typeof mockFetch>["fetch"], extra: { maxRetries?: number; timeoutMs?: number } = {}) =>
  new HsrcpayClient({ apiKey: "sk_test_k", fetch, retryDelayMs: 1, ...extra });

describe("error mapping", () => {
  test("maps the v1 error envelope", async () => {
    const { fetch } = mockFetch(
      fail(404, "Payment not found", { "x-request-id": "req_hdr" }, { code: "payment_not_found", param: "payment_id", request_id: "req_1" }),
    );
    const error = await client(fetch).payments.retrieve("pay_x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HsrcpayNotFoundError);
    expect(error).toBeInstanceOf(HsrcpayApiError);
    const api = error as HsrcpayApiError;
    expect(api.status).toBe(404);
    expect(api.type).toBe("not_found");
    expect(api.errorCode).toBe("payment_not_found");
    expect(api.param).toBe("payment_id");
    expect(api.message).toBe("Payment not found");
    expect(api.requestId).toBe("req_1");
    expect(api.details).toBeUndefined();
    expect(api.headers?.get("x-request-id")).toBe("req_hdr");
  });

  test("falls back to the x-request-id header when the body has no request_id", async () => {
    const { fetch } = mockFetch(fail(400, "bad", { "x-request-id": "req_hdr" }));
    const error = (await client(fetch).payments.retrieve("p").catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.requestId).toBe("req_hdr");
  });

  test.each([
    [400, HsrcpayBadRequestError],
    [401, HsrcpayAuthenticationError],
    [403, HsrcpayPermissionDeniedError],
    [404, HsrcpayNotFoundError],
    [409, HsrcpayConflictError],
    [422, HsrcpayUnprocessableEntityError],
    [429, HsrcpayRateLimitError],
    [500, HsrcpayInternalServerError],
    [418, HsrcpayApiError],
  ] as const)("status %i maps to its error class", async (status, cls) => {
    const { fetch } = mockFetch(fail(status, "x"));
    const error = await client(fetch, { maxRetries: 0 }).payments.retrieve("p").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(cls);
    expect((error as HsrcpayApiError).status).toBe(status);
  });

  test("reads the machine-readable code from the older error.details.code shape", async () => {
    const body = { message: "busy", success: false, error: { code: 409, message: "busy", details: { code: "idempotency_key_in_use" } } };
    const { fetch } = mockFetch(new Response(JSON.stringify(body), { status: 409, headers: { "x-request-id": "req_9" } }));
    const error = (await client(fetch).payments.retrieve("p").catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.errorCode).toBe("idempotency_key_in_use");
    expect(error.details).toEqual({ code: "idempotency_key_in_use" });
    expect(error.requestId).toBe("req_9");
    expect(error.retryAfter).toBeUndefined();
  });

  test("reads the param from the older error.details.field shape", async () => {
    const body = { success: false, message: "bad", error: { code: 400, message: "bad", details: { field: "amount" } } };
    const { fetch } = mockFetch(new Response(JSON.stringify(body), { status: 400 }));
    const error = (await client(fetch).payments.retrieve("p").catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.param).toBe("amount");
    expect(error.errorCode).toBeUndefined();
  });

  test("reads a plain string error of an unexpected 500", async () => {
    const { fetch } = mockFetch(new Response(JSON.stringify({ success: false, error: "Internal error" }), { status: 500 }));
    const error = (await client(fetch).payments.retrieve("p").catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.status).toBe(500);
    expect(error.message).toBe("Internal error");
    expect(error.errorCode).toBeUndefined();
  });

  test("handles a non-JSON error body", async () => {
    const { fetch } = mockFetch(new Response("Bad gateway", { status: 400 }));
    const error = (await client(fetch).payments.retrieve("p").catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error).toBeInstanceOf(HsrcpayApiError);
    expect(error.message).toBe("Bad gateway");
  });

  test("a 2xx with a malformed body is a connection error", async () => {
    const { fetch } = mockFetch(new Response("<html>", { status: 200 }));
    await expect(client(fetch).payments.retrieve("p")).rejects.toBeInstanceOf(HsrcpayConnectionError);
  });
});

describe("retries", () => {
  test("retries a GET on 503 and succeeds", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"), ok(samplePayment()));
    const payment = await client(fetch).payments.retrieve("pay_1");
    expect(payment.id).toBe("pay_1");
    expect(calls).toHaveLength(2);
  });

  test("gives up after maxRetries and throws the API error", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"));
    await expect(client(fetch, { maxRetries: 2 }).payments.retrieve("p")).rejects.toBeInstanceOf(HsrcpayApiError);
    expect(calls).toHaveLength(3);
  });

  test("does not retry a 4xx", async () => {
    const { fetch, calls } = mockFetch(fail(400, "bad"));
    await expect(client(fetch).payments.retrieve("p")).rejects.toBeInstanceOf(HsrcpayApiError);
    expect(calls).toHaveLength(1);
  });

  test("retries a network failure on GET", async () => {
    const { fetch, calls } = mockFetch(new Error("ECONNRESET"), ok(samplePayment()));
    await client(fetch).payments.retrieve("p");
    expect(calls).toHaveLength(2);
  });

  test("a POST gets an automatic idempotency key and is retried with the same key", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"), ok(samplePayment()));
    await client(fetch).payments.create({ amount: 100 });
    expect(calls).toHaveLength(2);
    const key = calls[0]?.headers["Idempotency-Key"];
    expect(key).toMatch(/^hsrc_[0-9a-f-]{36}$/);
    expect(calls[1]?.headers["Idempotency-Key"]).toBe(key);
  });

  test("every POST call gets its own automatic key", async () => {
    const { fetch, calls } = mockFetch(ok(samplePayment()));
    const c = client(fetch);
    await c.payments.create({ amount: 100 });
    await c.payments.create({ amount: 100 });
    expect(calls[0]?.headers["Idempotency-Key"]).not.toBe(calls[1]?.headers["Idempotency-Key"]);
  });

  test("a caller key replaces the automatic one and is reused on retries", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"), ok(samplePayment()));
    await client(fetch).payments.create({ amount: 100 }, { idempotencyKey: "k1" });
    expect(calls).toHaveLength(2);
    expect(calls.map((c) => c.headers["Idempotency-Key"])).toEqual(["k1", "k1"]);
  });

  test("retries a confirm that carries an idempotency key", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"), ok(confirmData()));
    await client(fetch).payments.confirm("pay_1", { payment_method: { id: "pm_1" } }, { idempotencyKey: "k1" });
    expect(calls).toHaveLength(2);
    expect(calls[1]?.headers["Idempotency-Key"]).toBe("k1");
  });

  test("retries a network failure on POST with the same key", async () => {
    const { fetch, calls } = mockFetch(new Error("ECONNRESET"), ok(confirmData()));
    await client(fetch).payments.confirm("pay_1", { payment_method: { id: "pm_1" } });
    expect(calls).toHaveLength(2);
    expect(calls[1]?.headers["Idempotency-Key"]).toBe(calls[0]?.headers["Idempotency-Key"]);
  });

  test("a GET carries no idempotency key", async () => {
    const { fetch, calls } = mockFetch(ok(samplePayment()));
    await client(fetch).payments.retrieve("pay_1");
    expect(calls[0]?.headers["Idempotency-Key"]).toBeUndefined();
  });

  test("does not retry a PATCH", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"), ok({}));
    await expect(client(fetch).customers.update("cus_1", { name: "A" })).rejects.toBeInstanceOf(HsrcpayInternalServerError);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("PATCH");
    expect(calls[0]?.headers["Idempotency-Key"]).toBeUndefined();
  });

  test("does not retry the routing policy PUT, which the API marks as not repeatable", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"), ok({}));
    const pending = client(fetch).routingPolicy.draft.save({ document: { rules: [], default_route: { kind: "autopilot" } } });
    await expect(pending).rejects.toBeInstanceOf(HsrcpayInternalServerError);
    expect(calls).toHaveLength(1);
  });

  test("waits for a short Retry-After", async () => {
    const { fetch, calls } = mockFetch(fail(429, "Rate limit exceeded", { "retry-after": "0.01" }), ok(samplePayment()));
    await client(fetch).payments.retrieve("p");
    expect(calls).toHaveLength(2);
  });

  test("reports a long Retry-After instead of waiting for it", async () => {
    const { fetch, calls } = mockFetch(fail(503, "Planned maintenance", { "retry-after": "600", "x-request-id": "req_1" }));
    const error = (await client(fetch).payments.retrieve("p").catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error).toBeInstanceOf(HsrcpayApiError);
    expect(calls).toHaveLength(1);
    expect(error.retryAfter).toBe(600);
    expect(error.requestId).toBe("req_1");
  });

  test("honors a per-call maxRetries override", async () => {
    const { fetch, calls } = mockFetch(fail(503, "down"));
    await expect(client(fetch).payments.retrieve("p", {}, { maxRetries: 0 })).rejects.toBeInstanceOf(HsrcpayApiError);
    expect(calls).toHaveLength(1);
  });
});

describe("timeouts and aborts", () => {
  const hangingFetch = (_url: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    });

  test("times out", async () => {
    const c = new HsrcpayClient({ apiKey: "sk_test_k", fetch: hangingFetch, timeoutMs: 20, maxRetries: 0 });
    await expect(c.payments.retrieve("p")).rejects.toBeInstanceOf(HsrcpayTimeoutError);
  });

  test("surfaces a caller abort as an abort error", async () => {
    const controller = new AbortController();
    const c = new HsrcpayClient({ apiKey: "sk_test_k", fetch: hangingFetch, timeoutMs: 5_000, maxRetries: 0 });
    const pending = c.payments.retrieve("p", {}, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(HsrcpayAbortError);
  });
});
