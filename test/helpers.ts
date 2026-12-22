import type { FetchLike } from "../src/core/http";

export type RecordedCall = { url: string; method: string; headers: Record<string, string>; body: unknown };

export type Reply = Response | Error;

export const ok = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify({ message: "success", success: true, data }), {
    status,
    headers: { "content-type": "application/json" },
  });

export const page = (data: unknown[], extra: Record<string, number> = {}): Response =>
  new Response(
    JSON.stringify({ message: "success", success: true, data, total: data.length, page: 1, limit: 10, pages: 1, ...extra }),
    { status: 200, headers: { "content-type": "application/json" } },
  );

/** Error type the API sends for a status (`error.type` of the v1 error envelope). */
const ERROR_TYPES: Record<number, string> = {
  400: "invalid_request",
  401: "authentication",
  403: "permission",
  404: "not_found",
  409: "conflict",
  422: "invalid_request",
  429: "rate_limit",
};

/** Default `error.code` the API sends for a status. */
const ERROR_CODES: Record<number, string> = {
  400: "invalid_request",
  401: "unauthenticated",
  403: "permission_denied",
  404: "not_found",
  409: "conflict",
  422: "unprocessable",
  429: "rate_limited",
  500: "internal_error",
  502: "bad_gateway",
  503: "service_unavailable",
  504: "gateway_timeout",
};

export type ApiErrorBody = { type?: string; code?: string; param?: string | null; request_id?: string | null; details?: unknown };

/** A reply in the v1 error envelope: `{ success: false, message, error: { type, code, message, param, request_id } }`. */
export const fail = (status: number, message: string, headers: Record<string, string> = {}, error: ApiErrorBody = {}): Response =>
  new Response(
    JSON.stringify({
      success: false,
      message,
      error: { type: ERROR_TYPES[status] ?? "api_error", code: ERROR_CODES[status] ?? "internal_error", message, param: null, request_id: null, ...error },
    }),
    { status, headers: { "content-type": "application/json", ...headers } },
  );

/** Replies are consumed in order; the last one repeats. Errors are thrown like a network failure. */
export function mockFetch(...replies: Reply[]): { fetch: FetchLike; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  let index = 0;
  const fetch = (async (url: string, init: RequestInit) => {
    const raw = init.body;
    calls.push({
      url,
      method: init.method ?? "GET",
      headers: (init.headers ?? {}) as Record<string, string>,
      body: typeof raw === "string" ? JSON.parse(raw) : undefined,
    });
    const reply = replies[Math.min(index++, replies.length - 1)];
    if (reply === undefined) throw new Error("mockFetch: no reply configured");
    if (reply instanceof Error) throw reply;
    return reply.clone();
  }) as FetchLike;
  return { fetch, calls };
}

export const samplePayment = (overrides: Record<string, unknown> = {}) => ({
  object: "payment",
  id: "pay_1",
  account_id: "acc_1",
  customer_id: null,
  product_id: null,
  price_id: null,
  amount: 2500,
  currency: "TRY",
  status: "CREATED",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  checkout_session_id: null,
  installments: null,
  preferences: { capture: "automatic", card: { authentication: "automatic" } },
  next_action: null,
  refunded_amount: 0,
  purpose: "payment",
  wallet_id: null,
  wallet_amount: 0,
  ...overrides,
});

/** Query string of a recorded call as a plain object, independent of parameter order. */
export const queryOf = (url: string): Record<string, string> => Object.fromEntries(new URL(url).searchParams);
