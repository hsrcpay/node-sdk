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
  clientConfirm: {
    type: "client_confirm",
    charge_id: "chg_1",
    driver: "stripe",
    public_key: "pk_test_stripe",
    params: { client_secret: "pi_1_secret_2" },
  },
} as const;

export const paymentPreparation = (overrides: Record<string, unknown> = {}) => ({
  object: "payment_preparation",
  id: "pprep_1",
  payment_id: "pay_1",
  status: "open",
  source: "server",
  card: {
    brand: "visa",
    network: "visa",
    funding: "credit",
    origin: "domestic",
    issuer: "Test Bank",
    issuer_country: "TR",
    bin: "411111",
    last4: "1111",
    exp_month: 12,
    exp_year: 2030,
  },
  risk: { card_country: "TR", ip_country: null, country_match: null, entry: "checkout", entry_origin: "https://checkout.hsrcpay.com" },
  options: { installments: [1, 3, 6], three_ds_required: false },
  route_preview: { drivers: ["stripe"], popup: false },
  amount: 1000,
  currency: "TRY",
  expires_at: T,
  used_at: null,
  created_at: T,
  ...overrides,
});

export const cardLookup = (overrides: Record<string, unknown> = {}) => ({
  object: "card_lookup",
  bin: "424242",
  card: { brand: "Visa", network: "visa", funding: "credit", origin: "domestic", issuer: "Test Bank", issuer_country: "TR" },
  options: { installments: [2, 3], three_ds_required: false },
  payable: true,
  amount: 2500,
  currency: "TRY",
  payment_id: null,
  ...overrides,
});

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
  status: "CONSUMED",
  usage: "single_use",
  country: "TR",
  details: { brand: "visa", acceptance_networks: ["visa"], funding: "credit", issuer: "Garanti BBVA", iin: 411111, exp_month: 12, exp_year: 2030, holder_name_masked: "A*** L***" },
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

/** A routing policy document: rules with `when` conditions and a `route`, plus the default route. */
export const routingPolicyDocument = () => ({
  rules: [
    {
      id: "rule_tr_cards",
      name: "TR cards",
      enabled: true,
      when: [
        { field: "method.kind", op: "eq", value: "card" },
        { field: "amount", op: "gte", value: 1000, currency: "TRY" },
      ],
      route: {
        kind: "steps",
        steps: [
          { id: "step_1", target: { config_id: "ppc_1" }, continue_on: ["soft_decline", "provider_error"] },
          { id: "step_2", target: { config_id: "ppc_2" }, continue_on: [] },
        ],
      },
    },
    { id: "rule_block_crypto", name: "No crypto", enabled: false, when: [{ field: "method.kind", op: "eq", value: "crypto" }], route: { kind: "block", reason: "not offered" } },
  ],
  default_route: { kind: "autopilot", continue_on: ["soft_decline"] },
});

/** A stored policy document: the active version, an archived one or the draft (`version: null`). */
export const routingPolicy = (overrides: Record<string, unknown> = {}) => ({
  object: "routing_policy",
  id: "rpol_1",
  account_id: "acc_1",
  version: 3,
  status: "active",
  document: routingPolicyDocument(),
  document_hash: "sha256:abc",
  layout: { rule_tr_cards: { x: 120, y: 40 } },
  created_by: "usr_1",
  published_by: "usr_1",
  published_at: T,
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const routingPolicyDraftObject = (overrides: Record<string, unknown> = {}) =>
  routingPolicy({ id: "rpol_draft", version: null, status: "draft", document_hash: "sha256:def", published_by: null, published_at: null, ...overrides });

export const routingPolicyFinding = (overrides: Record<string, unknown> = {}) => ({
  path: "rules[1].when",
  code: "catch_all_not_last",
  message: "A catch-all rule hides the rules after it",
  ...overrides,
});

/** `GET /v1/routing-policy`: the active policy, the draft and the draft's findings. */
export const routingPolicyState = (overrides: Record<string, unknown> = {}) => ({
  active: routingPolicy(),
  draft: routingPolicyDraftObject(),
  draft_validation: { errors: [], warnings: [routingPolicyFinding()] },
  ...overrides,
});

/** `PUT /v1/routing-policy/draft` and `POST .../versions/{id}/restore`. */
export const routingPolicyDraft = (overrides: Record<string, unknown> = {}) => ({
  draft: routingPolicyDraftObject(),
  validation: { errors: [], warnings: [routingPolicyFinding()] },
  ...overrides,
});

export const routingPolicyDiff = (overrides: Record<string, unknown> = {}) => ({
  base_version: 3,
  added: [{ id: "rule_new", name: "New rule" }],
  removed: [],
  changed: [{ id: "rule_tr_cards", name: "TR cards", fields: ["when", "route"] }],
  default_route_changed: false,
  unchanged: false,
  ...overrides,
});

export const routingPolicyPublished = (overrides: Record<string, unknown> = {}) => ({
  policy: routingPolicy({ version: 4 }),
  diff: routingPolicyDiff(),
  warnings: [],
  ...overrides,
});

export const routingPolicyVersion = (overrides: Record<string, unknown> = {}) => ({
  object: "routing_policy_version",
  id: "rpol_1",
  version: 3,
  status: "active",
  published_by: "usr_1",
  published_at: T,
  rule_count: 2,
  ...overrides,
});

export const disabledRoutingPolicy = (overrides: Record<string, unknown> = {}) => ({
  disabled: true,
  policy_id: "rpol_1",
  version: 3,
  ...overrides,
});

export const simulationStep = (overrides: Record<string, unknown> = {}) => ({
  config_id: "ppc_1",
  provider_identifier: "iyzico",
  method_key: "card:visa",
  policy_step_id: "step_1",
  continue_on: ["soft_decline", "provider_error"],
  estimated_cost_minor: "75",
  customer_action: "three_ds",
  card_flow: "three_ds",
  preconditions: [],
  ...overrides,
});

export const routingSimulation = (overrides: Record<string, unknown> = {}) => ({
  policy_source: "draft",
  routing_origin: "policy",
  matched_rule_id: "rule_tr_cards",
  route_kind: "steps",
  blocked: null,
  steps: [simulationStep(), simulationStep({ config_id: "ppc_2", policy_step_id: "step_2", continue_on: [], estimated_cost_minor: null })],
  rejected: [{ config_id: "ppc_3", reason: "currency_unsupported" }],
  cascade: [
    { step_index: 0, config_id: "ppc_1", outcome: "soft_decline", decision: "next", reason: "continue_on matched" },
    { step_index: 1, config_id: "ppc_2", outcome: "success", decision: "stop", reason: "succeeded" },
  ],
  warnings: [],
  ...overrides,
});

export const routingReplay = (overrides: Record<string, unknown> = {}) => ({
  days: 7,
  payments_considered: 120,
  changed: 4,
  active_rule_hits: { rule_tr_cards: 100, default: 20 },
  draft_rule_hits: { rule_tr_cards: 96, rule_new: 4, default: 20 },
  ...overrides,
});

export const routingSample = () => ({ amount_minor: 15900, currency: "TRY", method: { kind: "card", brand: "troy", bin: "979200" }, customer_country: "TR" });

export const routingTestCase = (overrides: Record<string, unknown> = {}) => ({
  object: "routing_policy_test_case",
  id: "rtc_1",
  name: "TR card goes to iyzico",
  sample: routingSample(),
  expect: { matched_rule_id: "rule_tr_cards", first_config_id: "ppc_1" },
  created_at: T,
  updated_at: T,
  ...overrides,
});

export const routingTestRun = (overrides: Record<string, unknown> = {}) => ({
  source: "draft",
  passed: 1,
  failed: 1,
  results: [
    { test_case_id: "rtc_1", name: "TR card goes to iyzico", passed: true, actual: { matched_rule_id: "rule_tr_cards", first_config_id: "ppc_1", blocked: false }, mismatches: [] },
    { test_case_id: "rtc_2", name: "Crypto is blocked", passed: false, actual: { matched_rule_id: "default", first_config_id: "ppc_9", blocked: false }, mismatches: ["matched_rule_id", "blocked"] },
  ],
  ...overrides,
});
