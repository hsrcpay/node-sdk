import { describe, expect, test } from "bun:test";
import { HsrcpayResponseError, HsrcpayValidationError } from "../src";
import { createHttpClient } from "../src/core/config";
import { KeyKind } from "../src/core/key";
import { PaymentMethodsResource } from "../src/modules/payment-methods";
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
    expect(result.display_suffix).toBe("1111");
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
