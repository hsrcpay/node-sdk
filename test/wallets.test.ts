import { describe, expect, test } from "bun:test";
import { HsrcpayClient, HsrcpayPublicClient, HsrcpayValidationError } from "../src";
import { payment, refund } from "./fixtures";
import { hostedCheckoutSession } from "./fixtures.catalog-checkout";
import { wallet, walletAutoTopUp, walletGiftCode, walletGrant, walletHold, walletStatement, walletTransaction } from "./fixtures.wallets";
import { mockFetch, ok, page, queryOf } from "./helpers";

const setup = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  const options = { baseUrl: "http://api.test", fetch: mock.fetch, retryDelayMs: 1, validateResponses: true };
  return {
    client: new HsrcpayClient({ apiKey: "sk_test_k", ...options }),
    browser: new HsrcpayPublicClient({ publishableKey: "pk_test_k", ...options }),
    calls: mock.calls,
  };
};

const movement = { amount: 1000, idempotency_key: "order-1" };

describe("wallet routes", () => {
  const routes: Array<[string, (c: HsrcpayClient) => Promise<unknown>, unknown, string, string, unknown]> = [
    ["retrieve", (c) => c.wallets.retrieve("wal_1"), wallet(), "GET", "/v1/wallets/wal_1", undefined],
    ["update", (c) => c.wallets.update("wal_1", { name: null }), wallet({ name: null }), "PATCH", "/v1/wallets/wal_1", { name: null }],
    ["freeze", (c) => c.wallets.freeze("wal_1"), wallet({ status: "frozen" }), "POST", "/v1/wallets/wal_1/freeze", {}],
    ["unfreeze", (c) => c.wallets.unfreeze("wal_1"), wallet(), "POST", "/v1/wallets/wal_1/unfreeze", {}],
    ["archive", (c) => c.wallets.archive("wal_1"), wallet({ status: "archived" }), "POST", "/v1/wallets/wal_1/archive", {}],
    ["credit", (c) => c.wallets.credit("wal_1", movement), walletTransaction(), "POST", "/v1/wallets/wal_1/credit", movement],
    ["debit", (c) => c.wallets.debit("wal_1", movement), walletTransaction({ type: "debit" }), "POST", "/v1/wallets/wal_1/debit", movement],
    ["redeem", (c) => c.wallets.redeem("wal_1", { code: "ABCD" }), walletTransaction(), "POST", "/v1/wallets/wal_1/redeem", { code: "ABCD" }],
    ["transferCredits", (c) => c.wallets.transferCredits("wal_1", movement), walletTransaction(), "POST", "/v1/wallets/wal_1/transfer-credits", movement],
    ["grants.list", (c) => c.wallets.grants.list("wal_1"), [walletGrant()], "GET", "/v1/wallets/wal_1/grants", undefined],
    ["transactions.reverse", (c) => c.wallets.transactions.reverse("wal_1", "wtx_1", { idempotency_key: "undo-1" }), walletTransaction({ type: "reversal", reverses_transaction_id: "wtx_1" }), "POST", "/v1/wallets/wal_1/transactions/wtx_1/reverse", { idempotency_key: "undo-1" }],
    ["holds.create", (c) => c.wallets.holds.create("wal_1", movement), walletHold(), "POST", "/v1/wallets/wal_1/holds", movement],
    ["holds.retrieve", (c) => c.wallets.holds.retrieve("wal_1", "who_1"), walletHold(), "GET", "/v1/wallets/wal_1/holds/who_1", undefined],
    ["holds.capture", (c) => c.wallets.holds.capture("wal_1", "who_1", { amount: 600 }), walletHold({ status: "captured", captured_amount: "600" }), "POST", "/v1/wallets/wal_1/holds/who_1/capture", { amount: 600 }],
    ["holds.release", (c) => c.wallets.holds.release("wal_1", "who_1"), walletHold({ status: "released" }), "POST", "/v1/wallets/wal_1/holds/who_1/release", {}],
    ["autoTopUp.retrieve", (c) => c.wallets.autoTopUp.retrieve("wal_1"), walletAutoTopUp(), "GET", "/v1/wallets/wal_1/auto-top-up", undefined],
    ["autoTopUp.update", (c) => c.wallets.autoTopUp.update("wal_1", { payment_method_id: "pm_1", threshold: 1000, amount: 5000 }), walletAutoTopUp(), "PUT", "/v1/wallets/wal_1/auto-top-up", { payment_method_id: "pm_1", threshold: 1000, amount: 5000 }],
    ["autoTopUp.delete", (c) => c.wallets.autoTopUp.delete("wal_1"), walletAutoTopUp(), "DELETE", "/v1/wallets/wal_1/auto-top-up", undefined],
    ["giftCodes.disable", (c) => c.walletGiftCodes.disable("wgc_1"), walletGiftCode({ status: "disabled" }), "POST", "/v1/wallet-gift-codes/wgc_1/disable", {}],
    ["payments.applyWallet", (c) => c.payments.applyWallet("pay_1", { wallet_id: "wal_1", amount: 500 }), payment({ wallet_id: "wal_1", wallet_amount: 500 }), "POST", "/v1/payments/pay_1/wallet", { wallet_id: "wal_1", amount: 500 }],
    ["payments.removeWallet", (c) => c.payments.removeWallet("pay_1"), payment(), "DELETE", "/v1/payments/pay_1/wallet", undefined],
  ];

  test.each(routes)("%s", async (_name, call, reply, method, path, body) => {
    const { client, calls } = setup(ok(reply));
    expect(await call(client)).toEqual(reply);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe(method);
    expect(new URL(calls[0]!.url).pathname).toBe(path);
    expect(calls[0]?.body).toEqual(body);
  });
});

describe("wallets", () => {
  test("create moves account_id to the query", async () => {
    const { client, calls } = setup(ok(wallet(), 201));
    await client.wallets.create({ account_id: "acc_1", currency: "TRY", customer_id: "cus_1" });
    expect(new URL(calls[0]!.url).pathname).toBe("/v1/wallets");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]?.body).toEqual({ currency: "TRY", customer_id: "cus_1" });
  });

  test("lists send their filters", async () => {
    const { client, calls } = setup(page([wallet()]), page([walletTransaction()]), page([walletHold()]), page([walletGiftCode()]));
    await client.wallets.list({ customer_id: "cus_1", status: "active" });
    await client.wallets.transactions.list("wal_1", { from: "2026-01-01", limit: 5 });
    await client.wallets.holds.list("wal_1", { status: "open" });
    await client.walletGiftCodes.list({ status: "active" });
    expect(calls.map((call) => new URL(call.url).pathname)).toEqual([
      "/v1/wallets",
      "/v1/wallets/wal_1/transactions",
      "/v1/wallets/wal_1/holds",
      "/v1/wallet-gift-codes",
    ]);
    expect(calls.map((call) => queryOf(call.url))).toEqual([
      { customer_id: "cus_1", status: "active" },
      { from: "2026-01-01", limit: "5" },
      { status: "open" },
      { status: "active" },
    ]);
  });

  test("statement sends its period and keeps amounts as strings", async () => {
    const { client, calls } = setup(ok(walletStatement()));
    const statement = await client.wallets.statement("wal_1", { from: "2026-01-01" });
    expect(statement.closing_balance).toBe("5000");
    expect(queryOf(calls[0]!.url)).toEqual({ from: "2026-01-01" });
  });

  test("a created gift code carries the code", async () => {
    const { client, calls } = setup(ok({ ...walletGiftCode(), code: "ABCD-EFGH-9XYZ" }, 201));
    const issued = await client.walletGiftCodes.create({ currency: "TRY", amount: 1000 });
    expect(issued.code).toBe("ABCD-EFGH-9XYZ");
    expect(calls[0]?.body).toEqual({ currency: "TRY", amount: 1000 });
  });

  test.each([
    ["no idempotency key", (c: HsrcpayClient) => c.wallets.credit("wal_1", { amount: 1000 } as never), "idempotency_key"],
    ["a zero amount", (c: HsrcpayClient) => c.wallets.debit("wal_1", { amount: 0, idempotency_key: "k" }), "amount"],
    ["a fractional amount", (c: HsrcpayClient) => c.wallets.holds.create("wal_1", { amount: 1.5, idempotency_key: "k" }), "amount"],
    ["an empty id", (c: HsrcpayClient) => c.wallets.retrieve(""), "walletId"],
  ])("refuses %s without a request", async (_name, call, fragment) => {
    const { client, calls } = setup(ok(wallet()));
    const error = await (async () => call(client))().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HsrcpayValidationError);
    expect((error as Error).message).toContain(fragment);
    expect(calls).toHaveLength(0);
  });
});

describe("wallets in payments", () => {
  test("a partial refund to the wallet", async () => {
    const { client, calls } = setup(ok(payment({ refunded_amount: 500 })), ok(refund({ charge_id: null, target: "wallet", wallet_id: "wal_1" })));
    await client.payments.refund("pay_1", { amount: 500, refund_to: "wallet", wallet_id: "wal_1" });
    expect(calls[0]?.body).toEqual({ amount: 500, refund_to: "wallet", wallet_id: "wal_1" });
    expect(await client.refunds.retrieve("ref_1")).toMatchObject({ charge_id: null, target: "wallet" });
  });

  test("the payer picks an attached wallet with the publishable key", async () => {
    const wallets = [{ id: "wal_1", name: null, currency: "TRY", available: 4000 }];
    const { browser, calls } = setup(ok(hostedCheckoutSession({ wallet_ids: ["wal_1"], wallets })));
    const session = await browser.checkoutSessions.useWallet("tok_abc", { wallet_id: "wal_1", confirm: true });
    expect(session.wallets?.[0]?.available).toBe(4000);
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "http://api.test/v1/checkout-sessions/token/tok_abc/wallet",
      body: { wallet_id: "wal_1", confirm: true },
    });
  });
});
