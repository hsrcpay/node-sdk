import { describe, expect, test } from "bun:test";
import { HsrcpayResponseError, HsrcpayValidationError } from "../src";
import { createHttpClient } from "../src/core/config";
import { KeyKind } from "../src/core/key";
import { PaymentMethodsResource } from "../src/modules/payment-methods";
import { PaymentProvidersResource } from "../src/modules/payment-providers";
import { PaymentProviderConfigsResource, type RoutingRuleConditions } from "../src/modules/payment-provider-configs";
import { RoutingPlansResource } from "../src/modules/routing-plans";
import { TransactionsResource } from "../src/modules/transactions";
import * as fx from "./fixtures.infra";
import { mockFetch, ok, page, queryOf, type Reply } from "./helpers";

const setup = (...replies: Reply[]) => {
  const mock = mockFetch(...replies);
  const http = createHttpClient(
    "sk_test_k",
    KeyKind.SECRET,
    { baseUrl: "http://api.test", fetch: mock.fetch, retryDelayMs: 1, validateResponses: true },
    "test",
  );
  return { http, calls: mock.calls };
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

describe("payment methods", () => {
  test("list sends the filters as query parameters", async () => {
    const { http, calls } = setup(page([fx.paymentMethod()], { total: 1 }));
    const result = await new PaymentMethodsResource(http).list({ account_id: "acc_1", customer_id: "cus_1", page: 2, limit: 5 });
    expect(result.data[0]?.id).toBe("pm_1");
    expect(calls[0]?.method).toBe("GET");
    expect(pathOf(calls[0]!.url)).toBe("/v1/payment-methods");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", customer_id: "cus_1", page: "2", limit: "5" });
  });

  test("list without params sends no query", async () => {
    const { http, calls } = setup(page([]));
    await new PaymentMethodsResource(http).list();
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-methods");
  });

  test("retrieve gets one method by id", async () => {
    const { http, calls } = setup(ok(fx.paymentMethod()));
    const result = await new PaymentMethodsResource(http).retrieve("pm_1");
    expect(result.last4).toBe("1111");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-methods/pm_1");
  });

  test("delete sends DELETE and resolves without data", async () => {
    const { http, calls } = setup(ok({}));
    expect(await new PaymentMethodsResource(http).delete("pm_1")).toBeUndefined();
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-methods/pm_1");
  });

  test("attach posts the customer id in the body", async () => {
    const { http, calls } = setup(ok(fx.paymentMethod({ customer_id: "cus_2" })));
    const result = await new PaymentMethodsResource(http).attach("pm_1", { customer_id: "cus_2" });
    expect(result.customer_id).toBe("cus_2");
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-methods/pm_1/attach");
    expect(calls[0]?.body).toEqual({ customer_id: "cus_2" });
  });

  test("detach posts an empty body", async () => {
    const { http, calls } = setup(ok(fx.paymentMethod({ customer_id: null })));
    const result = await new PaymentMethodsResource(http).detach("pm_1");
    expect(result.customer_id).toBeNull();
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-methods/pm_1/detach");
    expect(calls[0]?.body).toEqual({});
  });

  test("rejects a missing customer id before sending", () => {
    const { http, calls } = setup(ok(fx.paymentMethod()));
    invalid(() => new PaymentMethodsResource(http).attach("pm_1", {} as never), "customer_id");
    invalid(() => new PaymentMethodsResource(http).attach("pm_1", { customer_id: "cus_1", extra: 1 } as never), "extra");
    expect(calls).toHaveLength(0);
  });

  test("rejects a drifted response when validateResponses is on", async () => {
    const { http } = setup(ok(fx.paymentMethod({ status: "BOGUS" })));
    await expect(new PaymentMethodsResource(http).retrieve("pm_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("payment providers", () => {
  test("list returns the whole catalog, with sandbox_mode as a query", async () => {
    const { http, calls } = setup(ok([fx.paymentProvider()]));
    const result = await new PaymentProvidersResource(http).list({ sandbox_mode: true });
    expect(result[0]?.identifier).toBe("test_psp");
    expect(calls[0]?.method).toBe("GET");
    expect(pathOf(calls[0]!.url)).toBe("/v1/payment-providers");
    expect(queryOf(calls[0]!.url)).toEqual({ sandbox_mode: "true" });
  });

  test("retrieve gets one provider", async () => {
    const { http, calls } = setup(ok(fx.paymentProvider()));
    const result = await new PaymentProvidersResource(http).retrieve("pp_1");
    expect(result.id).toBe("pp_1");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-providers/pp_1");
  });

  test("methods.list filters on the method path", async () => {
    const { http, calls } = setup(ok([fx.paymentProviderMethod()]));
    const result = await new PaymentProvidersResource(http).methods.list({
      payment_provider_id: "pp_1",
      category: "CARD",
      type: "CREDIT_CARD",
      sandbox_mode: true,
    });
    expect(result[0]?.txn_mappings?.[0]?.type).toBe("TXN_PAY");
    expect(pathOf(calls[0]!.url)).toBe("/v1/payment-provider-methods");
    expect(queryOf(calls[0]!.url)).toEqual({
      payment_provider_id: "pp_1",
      category: "CARD",
      type: "CREDIT_CARD",
      sandbox_mode: "true",
    });
  });

  test("methods.retrieve gets one template", async () => {
    const { http, calls } = setup(ok(fx.paymentProviderMethod()));
    const result = await new PaymentProvidersResource(http).methods.retrieve("ppm_1", { sandbox_mode: true });
    expect(result.network).toBe("VISA");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-methods/ppm_1?sandbox_mode=true");
  });

  test("rejects unknown filters and unknown category values", () => {
    const { http, calls } = setup(ok([]));
    const resource = new PaymentProvidersResource(http);
    invalid(() => resource.methods.list({ category: "BOGUS" } as never), "category");
    invalid(() => resource.methods.list({ account_id: "acc_1" } as never), "account_id");
    invalid(() => resource.list({ sandbox_mode: "yes" } as never), "sandbox_mode");
    expect(calls).toHaveLength(0);
  });
});

describe("payment provider configs", () => {
  test("list paginates with the account in the query", async () => {
    const { http, calls } = setup(page([fx.providerConfig()], { total: 1 }));
    const result = await new PaymentProviderConfigsResource(http).list({ account_id: "acc_1", page: 1, limit: 10 });
    expect(result.data[0]?.credentials).toHaveProperty("api_secret");
    expect(calls[0]?.method).toBe("GET");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1", page: "1", limit: "10" });
  });

  test("create takes account_id as a query and the rest as the body", async () => {
    const { http, calls } = setup(ok(fx.providerConfig(), 201));
    await new PaymentProviderConfigsResource(http).create({
      account_id: "acc_1",
      name: "Main",
      provider_identifier: "test_psp",
      credentials: { merchant_id: "m-1" },
      merchant_capabilities: { allowed_currencies: ["TRY"], allowed_payment_methods: "*" },
      default_fees: { volume_fee: 1, fixed_fee_currency: "TRY" },
    });
    expect(calls[0]?.method).toBe("POST");
    expect(pathOf(calls[0]!.url)).toBe("/v1/payment-provider-configs");
    expect(queryOf(calls[0]!.url)).toEqual({ account_id: "acc_1" });
    expect(calls[0]?.body).toEqual({
      name: "Main",
      provider_identifier: "test_psp",
      credentials: { merchant_id: "m-1" },
      merchant_capabilities: { allowed_currencies: ["TRY"], allowed_payment_methods: "*" },
      default_fees: { volume_fee: 1, fixed_fee_currency: "TRY" },
    });
  });

  test("create rejects a missing account_id before sending", () => {
    const { http, calls } = setup(ok(fx.providerConfig()));
    invalid(
      () =>
        new PaymentProviderConfigsResource(http).create({
          provider_identifier: "test_psp",
          credentials: {},
          merchant_capabilities: { allowed_currencies: "*", allowed_payment_methods: "*" },
        } as never),
      "account_id",
    );
    expect(calls).toHaveLength(0);
  });

  test("retrieve has no query", async () => {
    const { http, calls } = setup(ok(fx.providerConfig()));
    await new PaymentProviderConfigsResource(http).retrieve("ppc_1");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1");
  });

  test("update sends a partial PUT body", async () => {
    const { http, calls } = setup(ok(fx.providerConfig({ name: "Renamed" })));
    const result = await new PaymentProviderConfigsResource(http).update("ppc_1", {
      name: "Renamed",
      credentials: { api_secret: "new-secret" },
    });
    expect(result.name).toBe("Renamed");
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1");
    expect(calls[0]?.body).toEqual({ name: "Renamed", credentials: { api_secret: "new-secret" } });
  });

  test("delete resolves the boolean from the envelope", async () => {
    const { http, calls } = setup(ok(true));
    expect(await new PaymentProviderConfigsResource(http).delete("ppc_1")).toBe(true);
    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1");
  });

  test("fees.list, fees.create, fees.update, fees.delete", async () => {
    const { http, calls } = setup(
      ok([fx.providerConfigFee()]),
      ok(fx.providerConfigFee({ installment_count: 3, volume_fee: 2.9 })),
      ok(fx.providerConfigFee({ fixed_fee: 0.5 })),
      ok({ deleted: true }),
    );
    const fees = new PaymentProviderConfigsResource(http).fees;

    expect(await fees.list("ppc_1")).toHaveLength(1);
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fees");

    await fees.create("ppc_1", { installment_count: 3, volume_fee: 2.9, fixed_fee: 0.3, fixed_fee_currency: "USD" });
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fees");
    expect(calls[1]?.body).toEqual({ installment_count: 3, volume_fee: 2.9, fixed_fee: 0.3, fixed_fee_currency: "USD" });

    await fees.update("ppc_1", "fee_1", { fixed_fee: 0.5 });
    expect(calls[2]?.method).toBe("PATCH");
    expect(calls[2]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fees/fee_1");
    expect(calls[2]?.body).toEqual({ fixed_fee: 0.5 });

    expect(await fees.delete("ppc_1", "fee_1")).toEqual({ deleted: true });
    expect(calls[3]?.method).toBe("DELETE");
    expect(calls[3]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/fees/fee_1");
  });

  test("rules.list, rules.create, rules.update, rules.delete", async () => {
    const conditions: RoutingRuleConditions = {
      currencies: ["TRY"],
      payment_method_types: ["CREDIT_CARD"],
      min_amount_minor: 100,
      max_amount_minor: 5000,
    };
    const { http, calls } = setup(
      ok([fx.providerConfigRule()]),
      ok(fx.providerConfigRule({ conditions })),
      ok(fx.providerConfigRule({ conditions: { currencies: ["EUR"] } })),
      ok({ deleted: true }),
    );
    const rules = new PaymentProviderConfigsResource(http).rules;

    expect(await rules.list("ppc_1")).toHaveLength(1);
    expect(calls[0]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/rules");

    await rules.create("ppc_1", { conditions });
    expect(calls[1]?.method).toBe("POST");
    expect(calls[1]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/rules");
    expect(calls[1]?.body).toEqual({ conditions });

    await rules.update("ppc_1", "rule_1", { conditions: { currencies: ["EUR"] } });
    expect(calls[2]?.method).toBe("PATCH");
    expect(calls[2]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/rules/rule_1");
    expect(calls[2]?.body).toEqual({ conditions: { currencies: ["EUR"] } });

    expect(await rules.delete("ppc_1", "rule_1")).toEqual({ deleted: true });
    expect(calls[3]?.method).toBe("DELETE");
    expect(calls[3]?.url).toBe("http://api.test/v1/payment-provider-configs/ppc_1/rules/rule_1");
  });

  test("rejects invalid fee and rule params before sending", () => {
    const { http, calls } = setup(ok(fx.providerConfigFee()));
    const configs = new PaymentProviderConfigsResource(http);
    invalid(() => configs.fees.create("ppc_1", { installment_count: 1 }), "installment_count");
    invalid(() => configs.fees.create("ppc_1", { fixed_fee: -1 }), "fixed_fee");
    invalid(() => configs.rules.create("ppc_1", { conditions: { currencies: ["JPY"] } } as never), "currencies");
    invalid(() => configs.rules.create("ppc_1", { conditions: { min_amount_minor: -1 } }), "min_amount_minor");
    expect(calls).toHaveLength(0);
  });

  test("rejects an empty config id before sending", () => {
    const { http } = setup(ok(fx.providerConfig()));
    invalid(() => new PaymentProviderConfigsResource(http).retrieve(""), "configId");
  });

  test("rejects a drifted config response", async () => {
    const { http } = setup(ok(fx.providerConfig({ object: "wrong" })));
    await expect(new PaymentProviderConfigsResource(http).retrieve("ppc_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});

describe("routing plans", () => {
  test("list passes the include flags and the account", async () => {
    const { http, calls } = setup(page([fx.routingPlan({ charges: [fx.routingPlanCharge()] })], { total: 1 }));
    const result = await new RoutingPlansResource(http).list({
      account_id: "acc_1",
      page: 1,
      limit: 20,
      include_attempts: true,
      include_charges: true,
      include_payment: true,
    });
    expect(result.data[0]?.charges?.[0]?.id).toBe("ch_1");
    expect(calls[0]?.method).toBe("GET");
    expect(pathOf(calls[0]!.url)).toBe("/v1/routing-plans");
    expect(queryOf(calls[0]!.url)).toEqual({
      account_id: "acc_1",
      page: "1",
      limit: "20",
      include_attempts: "true",
      include_charges: "true",
      include_payment: "true",
    });
  });

  test("retrieve gets one plan with the include flags", async () => {
    const { http, calls } = setup(ok(fx.routingPlan()));
    const result = await new RoutingPlansResource(http).retrieve("rp_1", { include_payment: true });
    expect(result.routing_origin).toBe("MERCHANT_DIRECT");
    expect(calls[0]?.url).toBe("http://api.test/v1/routing-plans/rp_1?include_payment=true");
  });

  test("rejects a non-boolean flag and unknown keys", () => {
    const { http, calls } = setup(ok(fx.routingPlan()));
    const plans = new RoutingPlansResource(http);
    invalid(() => plans.list({ include_charges: "yes" } as never), "include_charges");
    invalid(() => plans.retrieve("rp_1", { page: 1 } as never), "page");
    expect(calls).toHaveLength(0);
  });
});

describe("transactions", () => {
  test("retrieve gets the payment context by payment id", async () => {
    const { http, calls } = setup(ok(fx.transaction()));
    const result = await new TransactionsResource(http).retrieve("pay_1");
    expect(result.payment.id).toBe("pay_1");
    expect(result.payment_methods[0]?.id).toBe("pm_1");
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.url).toBe("http://api.test/v1/transactions/pay_1");
  });

  test("rejects an empty payment id before sending", () => {
    const { http, calls } = setup(ok(fx.transaction()));
    invalid(() => new TransactionsResource(http).retrieve(""), "paymentId");
    expect(calls).toHaveLength(0);
  });

  test("rejects a drifted transaction response", async () => {
    const { http } = setup(ok(fx.transaction({ payment: { ...fx.transaction().payment, status: "BOGUS" } })));
    await expect(new TransactionsResource(http).retrieve("pay_1")).rejects.toBeInstanceOf(HsrcpayResponseError);
  });
});
