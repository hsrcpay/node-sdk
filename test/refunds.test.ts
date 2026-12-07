import { describe, expect, test } from "bun:test";
import { HsrcpayClient } from "../src";
import { refund } from "./fixtures";
import { mockFetch, ok, page, queryOf } from "./helpers";

const setup = (...replies: Parameters<typeof mockFetch>) => {
  const mock = mockFetch(...replies);
  return {
    client: new HsrcpayClient({ apiKey: "sk_test_k", baseUrl: "http://api.test", fetch: mock.fetch, validateResponses: true }),
    calls: mock.calls,
  };
};

describe("refunds", () => {
  test("retrieve", async () => {
    const { client, calls } = setup(ok(refund()));
    expect((await client.refunds.retrieve("ref_1")).amount).toBe(2500);
    expect(calls[0]?.url).toBe("http://api.test/v1/refunds/ref_1");
  });

  test("list filters by payment", async () => {
    const { client, calls } = setup(page([refund()]));
    const result = await client.refunds.list({ payment_id: "pay_1", page: 2 });
    expect(result.data).toHaveLength(1);
    expect(queryOf(calls[0]!.url)).toEqual({ payment_id: "pay_1", page: "2" });
  });

  test("retrieve rejects an empty id", () => {
    const { client } = setup(ok(refund()));
    expect(() => client.refunds.retrieve(" ")).toThrow("refundId");
  });
});
