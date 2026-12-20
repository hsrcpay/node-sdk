/**
 * Payment methods, customer credits and entitlements: every request the SDK sends must satisfy the backend schema,
 * and every wire-accurate reply must satisfy both the backend DTO and the SDK schema.
 */
import { describe, expect, test } from "bun:test";
import {
  ConfirmPaymentParamsPaymentMethod1Data2Brand,
  CreatePaymentParamsPreferencesMethodKind,
  CreditAdjustmentSchema,
  CreditLedgerEntrySchema,
  CreditLedgerEntryType,
  CustomerCreditBalanceSchema,
  CustomerCreditTransactionReason,
  CustomerCreditTransactionSchema,
  EntitlementCheckResultCode,
  EntitlementCheckResultSchema,
  EntitlementGrantMode,
  EntitlementGrantSchema,
  HsrcpayClient,
  ListCustomerCreditTransactionsParamsType,
  PaymentMethodSchema,
  ResolvedEntitlementSchema,
  ResolvedEntitlementSourceType,
  TransactionPaymentMethodDetails1Brand,
  TransactionPaymentMethodDetails1Funding,
  TransactionPaymentMethodDetails3Scheme,
  TransactionPaymentMethodDetails4Rail,
  TransactionPaymentMethodStatus,
} from "../../src";
import { allPaymentMethodKinds, cardPaymentMethod, cryptoPaymentMethod, walletPaymentMethod } from "../fixtures.customers";
import {
  checkAllowed,
  checkDenied,
  creditAdjustment,
  creditLedgerEntry,
  customerCreditBalance,
  customerCreditTransaction,
  grant,
  resolvedEntitlement,
} from "../fixtures.entitlements";
import { mockFetch, ok, page, queryOf } from "../helpers";
import {
  CreditAdjustmentDtoSchema,
  CreditLedgerAdjustBodySchema,
  CreditLedgerEntryDtoSchema,
  CreditLedgerListQuerySchema,
  CUSTOMERS_ENUMS,
  CustomerCreditAdjustBodySchema,
  CustomerCreditApplyBodySchema,
  CustomerCreditBalanceDtoSchema,
  CustomerCreditBalanceQuerySchema,
  CustomerCreditIssueBodySchema,
  CustomerCreditListQuerySchema,
  CustomerCreditTransactionDtoSchema,
  CustomerEntitlementGrantDtoSchema,
  EntitlementAccountQuerySchema,
  EntitlementCheckBodySchema,
  EntitlementCheckResponseDtoSchema,
  GrantCreateBodySchema,
  GrantListQuerySchema,
  PaymentMethodAttachBodySchema,
  PaymentMethodCreateBodySchema,
  PaymentMethodDetachBodySchema,
  PaymentMethodListQuerySchema,
  PaymentMethodPublicDtoSchema,
  ResolvedEntitlementDtoSchema,
} from "./backend-schemas.customers";

const secret = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return {
    client: new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch, retryDelayMs: 1, validateResponses: true }),
    calls: mock.calls,
  };
};

describe("enum parity", () => {
  test.each([
    ["CreatePaymentParamsPreferencesMethodKind", CreatePaymentParamsPreferencesMethodKind, CUSTOMERS_ENUMS.methodKind],
    ["TransactionPaymentMethodDetails1Brand", TransactionPaymentMethodDetails1Brand, CUSTOMERS_ENUMS.cardNetwork],
    ["TransactionPaymentMethodDetails1Funding", TransactionPaymentMethodDetails1Funding, CUSTOMERS_ENUMS.cardFunding],
    ["ConfirmPaymentParamsPaymentMethod1Data2Brand", ConfirmPaymentParamsPaymentMethod1Data2Brand, CUSTOMERS_ENUMS.walletBrand],
    ["TransactionPaymentMethodDetails3Scheme", TransactionPaymentMethodDetails3Scheme, CUSTOMERS_ENUMS.bankDebitScheme],
    ["TransactionPaymentMethodDetails4Rail", TransactionPaymentMethodDetails4Rail, CUSTOMERS_ENUMS.bankTransferRail],
    ["TransactionPaymentMethodStatus", TransactionPaymentMethodStatus, CUSTOMERS_ENUMS.paymentMethodStatus],
    ["ListCustomerCreditTransactionsParamsType", ListCustomerCreditTransactionsParamsType, CUSTOMERS_ENUMS.creditTransactionType],
    ["CustomerCreditTransactionReason", CustomerCreditTransactionReason, CUSTOMERS_ENUMS.creditReason],
    ["EntitlementGrantMode", EntitlementGrantMode, CUSTOMERS_ENUMS.grantMode],
    ["ResolvedEntitlementSourceType", ResolvedEntitlementSourceType, CUSTOMERS_ENUMS.entitlementSourceType],
    ["EntitlementCheckResultCode", EntitlementCheckResultCode, CUSTOMERS_ENUMS.entitlementCheckCode],
    ["CreditLedgerEntryType", CreditLedgerEntryType, CUSTOMERS_ENUMS.creditLedgerEntryType],
  ] as const)("%s", (_name, sdk, backend) => {
    expect(Object.values(sdk).sort()).toEqual([...backend].sort());
  });
});

describe("replies parse on both sides", () => {
  test.each(allPaymentMethodKinds().map((method) => [method.method_key, method] as const))("payment method %s", (_key, method) => {
    expect(PaymentMethodPublicDtoSchema.safeParse(method).success).toBe(true);
    expect(PaymentMethodSchema.safeParse(method).success).toBe(true);
  });

  test("a consumed single use payment method, with an unknown field", () => {
    const sample = cardPaymentMethod({ extra: 1, status: "CONSUMED", usage: "single_use", saved_from_id: null, consumed_at: "2026-01-02T00:00:00.000Z" });
    expect(PaymentMethodPublicDtoSchema.safeParse(sample).success).toBe(true);
    expect(PaymentMethodSchema.safeParse(sample).success).toBe(true);
  });

  test("customer credits", () => {
    expect(CustomerCreditBalanceDtoSchema.safeParse(customerCreditBalance()).success).toBe(true);
    expect(CustomerCreditBalanceSchema.safeParse(customerCreditBalance()).success).toBe(true);
    for (const sample of [
      customerCreditTransaction(),
      customerCreditTransaction({ type: "APPLY", amount: "-200", reason: "INVOICE_APPLY", invoice_id: "inv_1", invoice_line_item_id: "il_1" }),
      customerCreditTransaction({ type: "ADJUST", amount: "-1", reason: null }),
    ]) {
      expect(CustomerCreditTransactionDtoSchema.safeParse(sample).success).toBe(true);
      expect(CustomerCreditTransactionSchema.safeParse(sample).success).toBe(true);
    }
  });

  test("entitlements", () => {
    const pairs = [
      [CustomerEntitlementGrantDtoSchema, EntitlementGrantSchema, grant()],
      [CustomerEntitlementGrantDtoSchema, EntitlementGrantSchema, grant({ mode: "replace", value: { type: "credit", amount: "10.5", grant: "once" }, expires_at: "2026-02-01T00:00:00.000Z" })],
      [CreditLedgerEntryDtoSchema, CreditLedgerEntrySchema, creditLedgerEntry()],
      [CreditAdjustmentDtoSchema, CreditAdjustmentSchema, creditAdjustment()],
      [ResolvedEntitlementDtoSchema, ResolvedEntitlementSchema, resolvedEntitlement()],
      [EntitlementCheckResponseDtoSchema, EntitlementCheckResultSchema, checkAllowed()],
      [EntitlementCheckResponseDtoSchema, EntitlementCheckResultSchema, checkAllowed({ usage: "12.5", warning: "near_limit" })],
      [EntitlementCheckResponseDtoSchema, EntitlementCheckResultSchema, checkDenied()],
    ] as const;
    for (const [backend, sdk, sample] of pairs) {
      expect(backend.safeParse(sample).success).toBe(true);
      expect(sdk.safeParse(sample).success).toBe(true);
    }
  });
});

describe("payment method requests", () => {
  test.each([
    [{ kind: "wallet", brand: "cash_app_pay" }],
    [{ kind: "wallet", brand: "papara", handle: "5551234567", account_id: "acc_1", customer_id: "cus_1", metadata: { a: { b: 1 } } }],
    [{ kind: "wallet", brand: "cash_app_pay", cashtag: "$ada" }],
    [{ kind: "crypto", asset: "usdc", network: "solana" }],
    [{ kind: "crypto", asset: "usdt", network: "tron", payer_address: "T1", refund_address: "T2", customer_id: "cus_1" }],
  ])("create %j", async (params) => {
    const { client, calls } = secret(ok(params.kind === "wallet" ? walletPaymentMethod() : cryptoPaymentMethod()));
    await client.paymentMethods.create(params as never);
    expect(PaymentMethodCreateBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(queryOf(calls[0]!.url)).toEqual({});
  });

  test("list, attach, detach", async () => {
    const { client, calls } = secret(page([cardPaymentMethod()]), ok(cardPaymentMethod()), ok(cardPaymentMethod({ customer_id: null })));
    await client.paymentMethods.list({ account_id: "acc_1", customer_id: "cus_1", page: 1, limit: 10 });
    await client.paymentMethods.attach("pm_1", { customer_id: "cus_1" });
    await client.paymentMethods.detach("pm_1");
    expect(PaymentMethodListQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(PaymentMethodAttachBodySchema.safeParse(calls[1]!.body).success).toBe(true);
    expect(PaymentMethodDetachBodySchema.safeParse(calls[2]!.body).success).toBe(true);
  });
});

describe("customer credit requests", () => {
  test("balance and transactions", async () => {
    const { client, calls } = secret(ok([customerCreditBalance()]), page([customerCreditTransaction()]));
    await client.customers.credits.balance("cus_1", { currency: "USD" });
    await client.customers.credits.transactions("cus_1", { currency: "USD", type: "APPLY", page: 1, limit: 5 });
    expect(CustomerCreditBalanceQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(CustomerCreditListQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
  });

  test("issue, apply, adjust", async () => {
    const { client, calls } = secret(ok(customerCreditTransaction()));
    await client.customers.credits.issue("cus_1", { currency: "TRY", amount: "500", reason: "PRORATION_DOWNGRADE", subscription_change_id: null, metadata: { a: 1 } });
    await client.customers.credits.apply("cus_1", { invoice_id: "inv_1", max_amount: 100 });
    await client.customers.credits.adjust("cus_1", { currency: "EUR", amount: -5, reason: "MANUAL" });
    expect(CustomerCreditIssueBodySchema.safeParse(calls[0]!.body).success).toBe(true);
    expect(CustomerCreditApplyBodySchema.safeParse(calls[1]!.body).success).toBe(true);
    expect(CustomerCreditAdjustBodySchema.safeParse(calls[2]!.body).success).toBe(true);
  });
});

describe("entitlement requests", () => {
  test("check", async () => {
    const { client, calls } = secret(ok(checkAllowed()));
    await client.entitlements.check({ account_id: "acc_1", customer_external_reference: "crm-1", lookup_key: "seats", quantity: 2, current_usage: 1 });
    await client.entitlements.check({ customer_id: "cus_1", lookup_key: "credits", consume: true, idempotency_key: "k-1" });
    for (const call of calls) {
      expect(EntitlementCheckBodySchema.safeParse(call.body).success).toBe(true);
      expect(EntitlementAccountQuerySchema.safeParse(queryOf(call.url)).success).toBe(true);
    }
  });

  test("active, grants and the credit ledger", async () => {
    const { client, calls } = secret(
      ok([resolvedEntitlement()]),
      page([grant()]),
      ok(grant(), 201),
      ok(grant()),
      page([creditLedgerEntry()]),
      ok(creditAdjustment(), 201),
    );
    const entitlements = client.customers.entitlements;
    await entitlements.active("cus_1", { account_id: "acc_1" });
    await entitlements.grants.list("cus_1", { account_id: "acc_1", page: 1, limit: 5 });
    await entitlements.grants.create("cus_1", {
      account_id: "acc_1",
      feature_id: "feat_1",
      value: { type: "capacity", limit: 3 },
      mode: "replace",
      reason: "promo",
      starts_at: "2026-01-01T00:00:00Z",
      expires_at: "2026-02-01T00:00:00Z",
    });
    await entitlements.grants.revoke("cus_1", "grant_1", { account_id: "acc_1" });
    await entitlements.creditLedger.list("cus_1", { account_id: "acc_1", feature: "credits", page: 1, limit: 100 });
    await entitlements.creditLedger.adjust("cus_1", { account_id: "acc_1", feature: "credits", amount: "-1.5", reason: "refund", idempotency_key: "adj_1" });

    expect(EntitlementAccountQuerySchema.safeParse(queryOf(calls[0]!.url)).success).toBe(true);
    expect(GrantListQuerySchema.safeParse(queryOf(calls[1]!.url)).success).toBe(true);
    expect(GrantCreateBodySchema.safeParse(calls[2]!.body).success).toBe(true);
    expect(EntitlementAccountQuerySchema.safeParse(queryOf(calls[3]!.url)).success).toBe(true);
    expect(CreditLedgerListQuerySchema.safeParse(queryOf(calls[4]!.url)).success).toBe(true);
    expect(CreditLedgerAdjustBodySchema.safeParse(calls[5]!.body).success).toBe(true);
    expect(EntitlementAccountQuerySchema.safeParse(queryOf(calls[5]!.url)).success).toBe(true);
  });
});
