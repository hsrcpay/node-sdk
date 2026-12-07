/** Wire-accurate payment method samples, one per kind, shaped like the backend `PaymentMethodPublicDtoSchema`. */

const T = "2026-01-01T00:00:00.000Z";

const base = {
  object: "payment_method",
  id: "pm_1",
  account_id: "acc_1",
  customer_id: "cus_1",
  status: "ACTIVE",
  is_guest: false,
  country: "TR",
  save_preference: { requested: true, affected: true },
  fingerprint: "fp_1",
  second_fingerprint: null,
  metadata: {},
  deleted: false,
  created_at: T,
  updated_at: T,
};

export const cardPaymentMethod = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  kind: "card",
  method_key: "card:visa",
  display_brand: "visa",
  display_suffix: "1111",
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
  ...overrides,
});

/** A card a provider-hosted page collected and has not reported yet: no brand, no networks. */
export const hostedCardPaymentMethod = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  kind: "card",
  method_key: "card:unknown",
  display_brand: "card",
  display_suffix: null,
  fingerprint: null,
  details: {
    brand: null,
    acceptance_networks: [],
    funding: null,
    issuer: null,
    iin: null,
    exp_month: null,
    exp_year: null,
    holder_name_masked: null,
  },
  ...overrides,
});

export const walletPaymentMethod = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  id: "pm_wallet",
  kind: "wallet",
  method_key: "wallet:cash_app_pay",
  display_brand: "cash_app_pay",
  display_suffix: "ada",
  country: null,
  fingerprint: null,
  details: { brand: "cash_app_pay", masked_handle: "$a**a" },
  ...overrides,
});

export const cryptoPaymentMethod = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  id: "pm_crypto",
  kind: "crypto",
  method_key: "crypto:usdc@solana",
  display_brand: "usdc",
  display_suffix: "9xQe",
  country: null,
  fingerprint: null,
  details: { asset: "usdc", network: "solana", payer_address: "7dHb...9xQe", refund_address: null },
  ...overrides,
});

export const bankDebitPaymentMethod = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  id: "pm_sepa",
  kind: "bank_debit",
  method_key: "bank_debit:sepa",
  display_brand: "sepa",
  display_suffix: null,
  fingerprint: null,
  details: { scheme: "sepa", bank_name: null, account_holder_masked: "A*** L****", mandate_reference: "MD-1" },
  ...overrides,
});

export const bankTransferPaymentMethod = (overrides: Record<string, unknown> = {}) => ({
  ...base,
  id: "pm_eft",
  kind: "bank_transfer",
  method_key: "bank_transfer:eft",
  display_brand: "eft",
  display_suffix: null,
  fingerprint: null,
  save_preference: undefined,
  details: { rail: "eft", bank_name: "Test Bank", account_holder_masked: null },
  ...overrides,
});

export const allPaymentMethodKinds = () => [
  cardPaymentMethod(),
  hostedCardPaymentMethod(),
  walletPaymentMethod(),
  cryptoPaymentMethod(),
  bankDebitPaymentMethod(),
  bankTransferPaymentMethod(),
];
