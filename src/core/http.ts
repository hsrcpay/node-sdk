import type { z } from "zod";
import {
  HsrcpayAbortError,
  HsrcpayApiError,
  HsrcpayConnectionError,
  HsrcpayResponseError,
  HsrcpayTimeoutError,
} from "./errors";
import type { MutationOptions, Page } from "./schemas";

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type HttpClientConfig = {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
  /** Base delay of the exponential backoff. */
  retryDelayMs: number;
  fetch: FetchLike;
  userAgent: string;
  /** Parse every successful reply with the SDK schema and throw `HsrcpayResponseError` on drift. */
  validateResponses: boolean;
};

export type Query = Record<string, string | number | boolean | undefined>;

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type HttpRequest = {
  method: HttpMethod;
  path: string;
  query?: Query;
  body?: unknown;
  /**
   * Set by the resource on an endpoint where the API honors `Idempotency-Key` (today: confirming a payment).
   * Only there does a key make a POST or PATCH safe to repeat; every other endpoint ignores the header.
   */
  honorsIdempotencyKey?: boolean;
} & MutationOptions;

const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);
/** Repeating these never changes the outcome beyond the first success (RFC 9110). */
const SAFE_TO_REPEAT = new Set<HttpMethod>(["GET", "PUT", "DELETE"]);
const MAX_BACKOFF_MS = 8_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** `Retry-After` in seconds. The API never sends the HTTP-date form. */
function retryAfterSeconds(response: Response): number | undefined {
  const raw = response.headers.get("retry-after");
  if (raw === null || raw.trim() === "") return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  /** Returns the envelope `data` payload; `undefined` for void responses. */
  async data<S extends z.ZodType>(req: HttpRequest, schema: S): Promise<z.output<S>>;
  async data(req: HttpRequest): Promise<void>;
  async data(req: HttpRequest, schema?: z.ZodType): Promise<unknown> {
    const body = (await this.send(req)) as { data?: unknown } | undefined;
    const data = body?.data;
    return schema ? this.check(schema, data, `${req.method} ${req.path} response`) : undefined;
  }

  async page<S extends z.ZodType>(req: HttpRequest, item: S): Promise<Page<z.output<S>>> {
    const body = (await this.send(req)) as Page<unknown>;
    if (this.config.validateResponses) {
      for (const entry of body.data ?? []) this.check(item, entry, `${req.method} ${req.path} item`);
    }
    return { data: body.data as z.output<S>[], total: body.total, page: body.page, limit: body.limit, pages: body.pages };
  }

  private check<S extends z.ZodType>(schema: S, value: unknown, label: string): z.output<S> {
    if (!this.config.validateResponses) return value as z.output<S>;
    const result = schema.safeParse(value);
    if (!result.success) throw new HsrcpayResponseError(label, result.error.issues);
    return result.data;
  }

  private buildUrl(path: string, query?: Query): string {
    const url = new URL(path, this.config.baseUrl);
    for (const [key, value] of Object.entries(query ?? {})) {
      // The API coerces query flags with JavaScript truthiness, so the string "false" would read as true.
      // Every flag defaults to off, so an omitted flag is the only way to say false.
      if (value === undefined || value === false) continue;
      url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  private buildInit(req: HttpRequest, signal: AbortSignal): RequestInit {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.config.apiKey}`,
      Accept: "application/json",
      "User-Agent": this.config.userAgent,
    };
    if (req.body !== undefined) headers["Content-Type"] = "application/json";
    if (req.idempotencyKey) headers["Idempotency-Key"] = req.idempotencyKey;
    return {
      method: req.method,
      headers,
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
      signal,
    };
  }

  private canRetry(req: HttpRequest): boolean {
    return SAFE_TO_REPEAT.has(req.method) || (req.honorsIdempotencyKey === true && Boolean(req.idempotencyKey));
  }

  private backoffMs(attempt: number, retryAfterSeconds: number | undefined): number {
    if (retryAfterSeconds !== undefined) return retryAfterSeconds * 1000;
    const exp = this.config.retryDelayMs * 2 ** attempt;
    return Math.min(exp + Math.random() * this.config.retryDelayMs, MAX_BACKOFF_MS);
  }

  private async send(req: HttpRequest): Promise<unknown> {
    const url = this.buildUrl(req.path, req.query);
    const timeoutMs = req.timeoutMs ?? this.config.timeoutMs;
    const maxRetries = this.canRetry(req) ? (req.maxRetries ?? this.config.maxRetries) : 0;

    for (let attempt = 0; ; attempt++) {
      const timeoutSignal = AbortSignal.timeout(timeoutMs);
      const signal = req.signal ? AbortSignal.any([req.signal, timeoutSignal]) : timeoutSignal;

      let response: Response;
      try {
        response = await this.config.fetch(url, this.buildInit(req, signal));
      } catch (error) {
        if (req.signal?.aborted) throw new HsrcpayAbortError();
        const failure = timeoutSignal.aborted
          ? new HsrcpayTimeoutError(timeoutMs)
          : new HsrcpayConnectionError(error instanceof Error ? error.message : "Network error", { cause: error });
        if (attempt >= maxRetries) throw failure;
        await sleep(this.backoffMs(attempt, undefined));
        continue;
      }

      const retryAfter = retryAfterSeconds(response);
      // A wait longer than the backoff cap (planned maintenance) is reported instead of slept through.
      const waitable = retryAfter === undefined || retryAfter * 1000 <= MAX_BACKOFF_MS;
      if (RETRYABLE_STATUS.has(response.status) && attempt < maxRetries && waitable) {
        await sleep(this.backoffMs(attempt, retryAfter));
        continue;
      }
      return this.parse(response);
    }
  }

  private async parse(response: Response): Promise<unknown> {
    const text = await response.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      if (!response.ok) {
        throw new HsrcpayApiError({
          status: response.status,
          message: text.slice(0, 200) || response.statusText,
          requestId: response.headers.get("x-request-id") ?? undefined,
          retryAfter: retryAfterSeconds(response),
        });
      }
      throw new HsrcpayConnectionError("Response body is not valid JSON");
    }

    if (response.ok) return body;

    // `error` is an object in the standard envelope, and a plain string on an unexpected 500.
    const err = isRecord(body) && isRecord(body.error) ? body.error : undefined;
    const details = err && err.details !== null ? err.details : undefined;
    // A few endpoints refuse with a bare `{ code, field? }` body instead of the standard error envelope.
    const bareCode = isRecord(body) && typeof body.code === "string" ? body.code : undefined;
    const detailsCode = isRecord(details) && typeof details.code === "string" ? details.code : undefined;
    const errorCode = bareCode ?? detailsCode;
    const field = isRecord(body) && typeof body.field === "string" ? body.field : undefined;
    const message =
      (err && typeof err.message === "string" && err.message) ||
      (isRecord(body) && typeof body.message === "string" && body.message) ||
      (isRecord(body) && typeof body.error === "string" && body.error) ||
      errorCode ||
      response.statusText ||
      "Request failed";
    throw new HsrcpayApiError({
      status: response.status,
      message,
      code: typeof err?.code === "number" ? err.code : undefined,
      errorCode,
      details: details ?? (field ? { field } : undefined),
      body,
      requestId: response.headers.get("x-request-id") ?? undefined,
      retryAfter: retryAfterSeconds(response),
    });
  }
}
