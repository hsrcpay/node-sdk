/** Wire-accurate sample payloads of the payments group (routing plans, routing policy, transactions, methods). */
import { charge, payment } from "./fixtures";

const T = "2026-01-01T00:00:00.000Z";

export const nextActions = {
  threeDsForm: { type: "three_ds_form", url: "https://api.hsrcpay.com/v1/l/abc" },
  redirect: { type: "redirect", url: "https://api.hsrcpay.com/v1/l/def" },
  qr: { type: "qr", data: "cashapp://pay/1", expires_at: T },
  pushTransfer: {
    type: "push_transfer",
    address: "So1anaAddr",
    asset: "usdc",
    network: "solana",
    amount: "25.000000",
    expires_at: T,
    memo: "42",
  },
} as const;

const threeDs = {
  provider_reference: "ref_1",
  eci: "05",
  cavv: null,
  xid: null,
  md_status: "1",
  transaction_id: null,
  ds_trans_id: null,
  acs_trans_id: null,
  three_ds_version: "2.2.0",
  trans_status: "Y",
  authentication_value: null,
  liability_shift: true,
  enrolled: "Y",
};

const network = {
  auth_code: "123456",
  rrn: "000111",
  stan: "222",
  host_response_code: "00",
  response_code: "00",
  response_message: "Approved",
};

export const attemptDetails = () => ({
  authorizations: [
    {
      object: "charge_authorization",
      id: "auth_1",
      payment_id: "pay_1",
      charge_id: "ch_1",
      status: "AUTHORIZED",
      amount: 2500,
      currency: "TRY",
      error: null,
      ...network,
      ...threeDs,
      created_at: T,
      updated_at: T,
    },
  ],
  captures: [
    {
      object: "charge_capture",
      id: "cap_1",
      payment_id: "pay_1",
      charge_id: "ch_1",
      amount: 2500,
      currency: "TRY",
      status: "COMPLETED",
      authorization_id: "auth_1",
      ...network,
      ...threeDs,
      authentication_value: null,
      enrolled: null,
      transaction_id: null,
      created_at: T,
      updated_at: T,
    },
  ],
  three_ds_challenges: [
    {
      object: "charge_three_ds_challenge",
      id: "tds_1",
      payment_id: "pay_1",
      charge_id: "ch_1",
      status: "AUTHENTICATED",
      error_code: null,
      error_message: null,
      hsrcpay_comment: null,
      ...threeDs,
      created_at: T,
      updated_at: T,
    },
  ],
});

export const cryptoCharge = (overrides: Record<string, unknown> = {}) =>
  charge({
    status: "UNDERPAID",
    method_key: "crypto:usdc@solana",
    customer_action: "push_transfer",
    capture_mode: "none",
    quote: {
      asset: "usdc",
      network: "solana",
      asset_amount: "25.000000",
      rate: "1.00",
      expires_at: T,
      provider_quote_id: "q_1",
      received_amount: "20.000000",
    },
    ...overrides,
  });

export const availableMethods = () => ({
  methods: [
    { method_key: "card:visa", kind: "card", label: "Visa", customer_actions: ["three_ds", "none"], customer_countries: null },
    { method_key: "wallet:cash_app_pay", kind: "wallet", label: "Cash App Pay", customer_actions: ["redirect", "qr"], customer_countries: ["US"] },
  ],
});

export const executionStep = (overrides: Record<string, unknown> = {}) => ({
  configId: "ppc_1",
  providerIdentifier: "iyzico",
  family: "iyzico",
  methodKey: "card:visa",
  operation: "sale",
  captureMode: "native",
  customerAction: "three_ds",
  cardFlow: "three_ds",
  installments: null,
  estimatedCostMinor: "75",
  definitionHash: "def_1",
  timeout: 30000,
  ...overrides,
});

export const routingPlan = (overrides: Record<string, unknown> = {}) => ({
  object: "routing_plan",
  id: "rp_1",
  account_id: "acc_1",
  payment_id: "pay_1",
  request_id: null,
  trace_id: null,
  current_index: 0,
  routing_origin: "POLICY",
  candidates: [
    executionStep(),
    executionStep({ customerAction: "none", cardFlow: "non_secure", preconditions: ["after_three_ds_unavailable"] }),
  ],
  metadata: { rejected: [{ configId: "ppc_2", reason: "currency_unsupported" }] },
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const routingPlanPayment = (overrides: Record<string, unknown> = {}) => ({
  object: "payment",
  id: "pay_1",
  account_id: "acc_1",
  customer_id: null,
  amount: 2500,
  currency: "TRY",
  status: "SUCCEEDED",
  metadata: {},
  created_at: T,
  updated_at: T,
  checkout_session_id: null,
  installments: null,
  routing_origin: "POLICY",
  ...overrides,
});

export const transactionPaymentMethod = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_method",
  id: "pm_1",
  account_id: "acc_1",
  customer_id: null,
  kind: "card",
  method_key: "card:visa",
  display_brand: "visa",
  display_suffix: "1111",
  status: "ACTIVE",
  is_guest: true,
  country: "TR",
  details: { brand: "visa", acceptance_networks: ["visa"], funding: "credit", exp_month: 12, exp_year: 2030 },
  metadata: {},
  deleted: false,
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const transaction = (overrides: Record<string, unknown> = {}) => ({
  payment: payment({ status: "SUCCEEDED", routing_origin: "AUTOPILOT", charges: [charge()] }),
  payment_methods: [transactionPaymentMethod()],
  payment_provider_configs: [
    {
      object: "payment_provider_config",
      id: "ppc_1",
      account_id: "acc_1",
      name: "Iyzico TR",
      provider_identifier: "iyzico",
      status: "active",
      deleted: false,
      created_at: T,
      updated_at: T,
    },
  ],
  payment_providers: [{ object: "payment_provider", identifier: "iyzico", name: "iyzico" }],
  ...overrides,
});

export const routingPolicyRule = (overrides: Record<string, unknown> = {}) => ({
  object: "routing_policy_rule",
  id: "rpr_1",
  priority: 1,
  when: { methodKinds: ["card"], currencies: ["TRY"], amountMinor: { min: "1000", max: "500000" }, cardCountries: ["TR"] },
  then: { configIds: ["ppc_1", "ppc_2"], strategy: "weighted", weights: { ppc_1: 70, ppc_2: 30 } },
  ...overrides,
});

export const routingPolicy = (overrides: Record<string, unknown> = {}) => ({
  object: "routing_policy",
  id: "rpol_1",
  account_id: "acc_1",
  version: 3,
  status: "active",
  layout: null,
  created_by: "usr_1",
  created_at: T,
  rules: [routingPolicyRule(), routingPolicyRule({ id: "rpr_2", priority: 2, when: {}, then: { configIds: ["ppc_3"], strategy: "ordered" } })],
  ...overrides,
});

export const routingPolicyVersion = (overrides: Record<string, unknown> = {}) => ({
  object: "routing_policy_version",
  id: "rpol_1",
  version: 3,
  status: "active",
  created_by: "usr_1",
  created_at: T,
  rule_count: 2,
  ...overrides,
});

export const savedRoutingPolicy = () => ({
  policy: routingPolicy(),
  warnings: [{ path: "rules[1].when", code: "catch_all_not_last", message: "A catch-all rule hides the rules after it" }],
});

export const disabledRoutingPolicy = (overrides: Record<string, unknown> = {}) => ({
  disabled: true,
  policy_id: "rpol_1",
  version: 3,
  ...overrides,
});

export const routingSimulation = (overrides: Record<string, unknown> = {}) => ({
  policy_source: "candidate",
  routing_origin: "policy",
  steps: [executionStep(), executionStep({ configId: "ppc_2", estimatedCostMinor: null })],
  rejected: [{ configId: "ppc_3", reason: "currency_unsupported" }],
  warnings: [],
  ...overrides,
});
