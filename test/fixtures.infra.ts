/** Wire-accurate sample payloads for the infra modules, shaped like the backend DTOs. */
import { paymentProvider, providerConfig } from "./fixtures.account-infra";

const T = "2026-01-01T00:00:00.000Z";

export const paymentMethod = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_method",
  id: "pm_1",
  account_id: "acc_1",
  customer_id: "cus_1",
  kind: "card",
  method_key: "card:visa",
  display_brand: "visa",
  display_suffix: "1111",
  status: "ACTIVE",
  usage: "saved",
  saved_from_id: "pm_once_1",
  consumed_at: null,
  country: "TR",
  details: {
    brand: "visa",
    acceptance_networks: ["visa"],
    funding: "credit",
    issuer: "Test Bank",
    iin: 411111,
    exp_month: 12,
    exp_year: 2030,
    holder_name_masked: "A*** L****",
  },
  fingerprint: "fp_1",
  metadata: {},
  deleted: false,
  created_at: T,
  updated_at: T,
  ...overrides,
});

/** The payment provider and config fixtures live with their group. */
export { paymentProvider, providerConfig };
