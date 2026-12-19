/** Payment provider catalog, payment provider configs with fee rules and routing, and search. */
import { describe, expect, test } from "bun:test";
import { HsrcpayApiError, HsrcpayClient, HsrcpayResponseError, HsrcpayValidationError } from "../src";
import * as fx from "./fixtures.account-infra";
import { fail, mockFetch, ok, page, queryOf, type Reply } from "./helpers";

const setup = (...replies: Reply[]) => {
  const mock = mockFetch(...replies);
  const client = new HsrcpayClient({
    apiKey: "sk_live_k",
    baseUrl: "http://api.test",
    fetch: mock.fetch,
    retryDelayMs: 1,
    validateResponses: true,
  });
  return { client, calls: mock.calls };
};

const invalid = (run: () => unknown, fragment: string) => {
  try {
    run();
  } catch (e) {
    expect(e).toBeInstanceOf(HsrcpayValidationError);
    expect((e as Error).message).toContain(fragment);
    return;
  }
  throw new Error("expected a validation error");
};

const pathOf = (url: string) => new URL(url).pathname;

describe("payment providers", () => {
  test("list returns a page and sends every filter", async () => {
    const { client, calls } = setup(page([fx.paymentProvider()], { total: 1 }));
    const result = await client.paymentProviders.list({
      account_id: "acc_1",
      query: "psp",
      method_kind: "card",
      method_key: "card:visa",
      country: "TR",
      page: 2,
      limit: 5,
    });
    expect(result.data[0]?.identifier).toBe("test_psp");
    expect(result.data[0]?.credentials_fields[0]?.secret).toBe(true);
    expect(result.total).toBe(1);
    expect(calls[0]?.method).toBe("GET");
    expect(pathOf(calls[0]!.url)).toBe("/v1/payment-providers");
    expect(queryOf(calls[0]!.url)).toEqual({
      account_id: "acc_1",
      query: "psp",
      method_kind: "card",
      method_key: "card:visa",
      country: "TR",
      page: "2",
      limit: "5",
    });
  });

  test("list without params sends no query", async () => {
    const { client, calls } = setup(page([]));
    await client.paymentProviders.list();
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-providers");
  });

  test("sandbox_mode is the string \"true\" or \"false\", and \"false\" is sent too", async () => {
    const { client, calls } = setup(page([]));
    await client.paymentProviders.list({ sandbox_mode: "false" });
    await client.paymentProviders.list({ sandbox_mode: "true" });
    expect(queryOf(calls[0]!.url)).toEqual({ sandbox_mode: "false" });
    expect(queryOf(calls[1]!.url)).toEqual({ sandbox_mode: "true" });
  });

  test("retrieve reads one provider by identifier, with the catalog mode", async () => {
    const { client, calls } = setup(ok(fx.paymentProvider({ countries: "global" })));
    const provider = await client.paymentProviders.retrieve("test_psp");
    expect(provider.countries).toBe("global");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-providers/test_psp");

    await client.paymentProviders.retrieve("test_psp", { sandbox_mode: "false" });
    expect(calls[1]?.url).toBe("http://api.test/v1/payment-providers/test_psp?sandbox_mode=false");
    await client.paymentProviders.retrieve("test_psp", { account_id: "acc_test_1" });
    expect(calls[2]?.url).toBe("http://api.test/v1/payment-providers/test_psp?account_id=acc_test_1");
  });

  test("account_id together with sandbox_mode is refused by the API", async () => {
    const { client, calls } = setup(fail(400, "Send account_id or sandbox_mode, not both", {}, { code: "validation_failed", param: "sandbox_mode" }));
    const error = (await client.paymentProviders.retrieve("test_psp", { account_id: "acc_1", sandbox_mode: "false" }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.param).toBe("sandbox_mode");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", sandbox_mode: "false" });
  });

  test("rejects a boolean sandbox_mode, unknown kinds and removed filters", () => {
    const { client, calls } = setup(page([]));
    invalid(() => client.paymentProviders.list({ sandbox_mode: true } as never), "sandbox_mode");
    invalid(() => client.paymentProviders.list({ method_kind: "bnpl" } as never), "method_kind");
    invalid(() => client.paymentProviders.list({ category: "CARD" } as never), "category");
    invalid(() => client.paymentProviders.retrieve(""), "paymentProviderId");
    expect(calls).toHaveLength(0);
  });

  test("the old method templates are gone", () => {
    const { client } = setup(ok([]));
    expect((client.paymentProviders as unknown as Record<string, unknown>).methods).toBeUndefined();
  });

  test("rejects a drifted provider", async () => {
    const { client } = setup(ok(fx.paymentProvider({ definition_hash: undefined })));
    await expect(client.paymentProviders.retrieve("test_psp")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("payment provider configs", () => {
  test("list paginates with the account in the query", async () => {
    const { client, calls } = setup(page([fx.providerConfig()], { total: 1 }));
    const result = await client.paymentProviderConfigs.list({ account_id: "acc_1", page: 1, limit: 10 });
    expect(result.data[0]?.credentials).toHaveProperty("api_key");
    expect(result.data[0]?.status).toBe("active");
    expect(calls[0]?.method).toBe("GET");
    expect(pathOf(calls[0]!.url)).toBe("/v1/payment-provider-configs");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", page: "1", limit: "10" });
  });

  test("create takes account_id as a query and the rest as the body", async () => {
    const { client, calls } = setup(ok(fx.providerConfig(), 201));
    const capabilities = [{ method: "card:visa", charge: { flows: ["pay"] } }];
    await client.paymentProviderConfigs.create({
      account_id: "acc_1",
      name: "Main",
      provider_identifier: "test_psp",
      status: "disabled",
      credentials: { api_key: "sk_live_x" },
      options: { statement_descriptor: "ACME" },
      allowed_capabilities: capabilities,
      metadata: { team: "payments" },
    });
    expect(calls[0]?.method).toBe("POST");
    expect(pathOf(calls[0]!.url)).toBe("/v1/payment-provider-configs");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]?.body).toEqual({
      name: "Main",
      provider_identifier: "test_psp",
      status: "disabled",
      credentials: { api_key: "sk_live_x" },
      options: { statement_descriptor: "ACME" },
      allowed_capabilities: capabilities,
      metadata: { team: "payments" },
    });
  });

  test("create rejects a missing account_id or allowed_capabilities and the removed fields", () => {
    const { client, calls } = setup(ok(fx.providerConfig()));
    const base = { account_id: "acc_1", provider_identifier: "test_psp", credentials: {}, allowed_capabilities: [] };
    invalid(() => client.paymentProviderConfigs.create({ ...base, account_id: undefined } as never), "account_id");
    invalid(() => client.paymentProviderConfigs.create({ ...base, allowed_capabilities: undefined } as never), "allowed_capabilities");
    invalid(() => client.paymentProviderConfigs.create({ ...base, merchant_capabilities: {} } as never), "merchant_capabilities");
    invalid(() => client.paymentProviderConfigs.create({ ...base, default_fees: {} } as never), "default_fees");
    invalid(() => client.paymentProviderConfigs.create({ ...base, status: "paused" } as never), "status");
    expect(calls).toHaveLength(0);
  });

  test("retrieve has no query and parses the fee rules", async () => {
    const { client, calls } = setup(ok(fx.providerConfig({ fee_rules: [fx.feeRule()] })));
    const config = await client.paymentProviderConfigs.retrieve("ppc_1");
    expect(config.fee_rules?.[0]?.fixed_minor).toBe("25");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1");
  });

  test("update sends a partial PUT body", async () => {
    const { client, calls } = setup(ok(fx.providerConfig({ name: "Renamed", status: "disabled" })));
    const result = await client.paymentProviderConfigs.update("ppc_1", {
      name: "Renamed",
      status: "disabled",
      credentials: { api_key: "sk_live_new" },
      options: {},
      allowed_capabilities: [],
      metadata: { a: 1 },
    });
    expect(result.status).toBe("disabled");
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1");
    expect(calls[0]?.body).toEqual({
      name: "Renamed",
      status: "disabled",
      credentials: { api_key: "sk_live_new" },
      options: {},
      allowed_capabilities: [],
      metadata: { a: 1 },
    });
  });

  test("update rejects merchant_capabilities", () => {
    const { client, calls } = setup(ok(fx.providerConfig()));
    invalid(() => client.paymentProviderConfigs.update("ppc_1", { merchant_capabilities: {} } as never), "merchant_capabilities");
    expect(calls).toHaveLength(0);
  });

  test("delete resolves the boolean from the envelope", async () => {
    const { client, calls } = setup(ok(true));
    expect(await client.paymentProviderConfigs.delete("ppc_1")).toBe(true);
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1");
  });

  test("routing reads the policy references, with an optional account", async () => {
    const { client, calls } = setup(ok(fx.configRouting()), ok(fx.configRouting({ policy: null, referenced: false, references: [] })));
    const routing = await client.paymentProviderConfigs.routing("ppc_1");
    expect(routing.references.map((r) => r.target_kind)).toEqual(["config", "cheapest"]);
    expect(routing.references[1]?.rule_id).toBeNull();
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/routing");

    const none = await client.paymentProviderConfigs.routing("ppc_1", { account_id: "acc_1" });
    expect(none.policy).toBeNull();
    expect(calls[1]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/routing?account_id=acc_1");
  });

  test("the old fees and rules sub-resources are gone", () => {
    const { client } = setup(ok([]));
    const configs = client.paymentProviderConfigs as unknown as Record<string, unknown>;
    expect(configs.fees).toBeUndefined();
    expect(configs.rules).toBeUndefined();
  });

  test("rejects a drifted config response", async () => {
    const { client } = setup(ok(fx.providerConfig({ status: "paused" })));
    await expect(client.paymentProviderConfigs.retrieve("ppc_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("fee rules", () => {
  test("list, create, update, delete and options", async () => {
    const { client, calls } = setup(
      ok([fx.feeRuleView()]),
      ok(fx.feeRuleView({ installments: 3, installments_label: "3 installments" }), 201),
      ok(fx.feeRuleView({ method_key: null, method_label: "Any method", method_kind: null })),
      ok(true),
      ok(fx.feeRuleOptions()),
    );
    const feeRules = client.paymentProviderConfigs.feeRules;

    const rules = await feeRules.list("ppc_1");
    expect(rules[0]?.percent).toBe("2.90");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fee-rules");

    await feeRules.create("ppc_1", {
      method_key: "card:visa",
      installments: 3,
      card_origin: "international",
      currency: "TRY",
      percent_bps: 290,
      fixed_minor: "25",
      fixed_currency: "TRY",
    });
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fee-rules");
    expect(calls[1]?.body).toEqual({
      method_key: "card:visa",
      installments: 3,
      card_origin: "international",
      currency: "TRY",
      percent_bps: 290,
      fixed_minor: "25",
      fixed_currency: "TRY",
    });

    const updated = await feeRules.update("ppc_1", "fr_1", { method_key: null, fixed_minor: 30 });
    expect(updated.method_kind).toBeNull();
    expect(calls[2]?.method).toBe("PUT");
    expect(calls[2]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fee-rules/fr_1");
    expect(calls[2]?.body).toEqual({ method_key: null, fixed_minor: 30 });

    expect(await feeRules.delete("ppc_1", "fr_1")).toBe(true);
    expect(calls[3]?.method).toBe("DELETE");
    expect(calls[3]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fee-rules/fr_1");

    const options = await feeRules.options("ppc_1");
    expect(options.methods[0]?.installment_counts).toEqual([2, 3, 6]);
    expect(calls[4]?.method).toBe("GET");
    expect(calls[4]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fee-rules/options");
  });

  test("rejects values the API refuses, before sending", () => {
    const { client, calls } = setup(ok(fx.feeRuleView()));
    const feeRules = client.paymentProviderConfigs.feeRules;
    const base = { percent_bps: 100, fixed_minor: 0, fixed_currency: "USD" } as const;
    invalid(() => feeRules.create("ppc_1", { ...base, installments: "1" } as never), "installments");
    invalid(() => feeRules.create("ppc_1", { ...base, percent_bps: "100" } as never), "percent_bps");
    invalid(() => feeRules.create("ppc_1", { ...base, fixed_minor: null } as never), "fixed_minor");
    invalid(() => feeRules.create("ppc_1", { ...base, card_origin: "local" } as never), "card_origin");
    invalid(() => feeRules.create("ppc_1", { percent_bps: 100, fixed_minor: 0 } as never), "fixed_currency");
    invalid(() => feeRules.update("ppc_1", "fr_1", { volume_fee: 1 } as never), "volume_fee");
    invalid(() => feeRules.update("", "fr_1", {}), "paymentProviderConfigId");
    invalid(() => feeRules.delete("ppc_1", ""), "ruleId");
    expect(calls).toHaveLength(0);
  });

  test("a fee rule without labels does not parse as a fee rule view", async () => {
    const { client } = setup(ok([fx.feeRule()]));
    await expect(client.paymentProviderConfigs.feeRules.list("ppc_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("search", () => {
  test("query sends the text as a path segment and account_id and category as query", async () => {
    const { client, calls } = setup(ok([fx.searchHit()]));
    const hits = await client.search.query("ada love", { account_id: "acc_1", category: "customer" });
    expect(hits[0]).toEqual(fx.searchHit());
    expect(calls[0]?.method).toBe("GET");
    expect(pathOf(calls[0]!.url)).toBe("/v1/search/ada%20love");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", category: "customer" });
  });

  test("hits come back as sent, whatever their resource", async () => {
    const provider = { resource: "payment_provider", ...fx.paymentProvider() };
    const { client } = setup(ok([provider, { id: "cus_1" }]));
    const hits = await client.search.query("test", { account_id: "acc_1" });
    expect(hits).toEqual([provider, { id: "cus_1" }]);
  });

  test("requires the text and the account and refuses unknown keys", () => {
    const { client, calls } = setup(ok([]));
    invalid(() => client.search.query("", { account_id: "acc_1" }), "queryValue");
    invalid(() => client.search.query("ada", { category: "customer" } as never), "account_id");
    invalid(() => client.search.query("ada", { account_id: "acc_1", query: "ada" } as never), "query");
    expect(calls).toHaveLength(0);
  });

  test("a text shorter than 3 characters is refused by the API", async () => {
    const { client, calls } = setup(fail(400, "query must be at least 3 characters", {}, { code: "validation_failed", param: "query" }));
    const error = (await client.search.query("ad", { account_id: "acc_1" }).catch((e: unknown) => e)) as HsrcpayApiError;
    expect(error.param).toBe("query");
    expect(pathOf(calls[0]!.url)).toBe("/v1/search/ad");
  });
});
