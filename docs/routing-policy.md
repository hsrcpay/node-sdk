# Routing policy

Needs a **secret key**. The routing policy is an ordered list of rules that picks and orders the provider configs of a
payment. Without an active policy the account runs on autopilot (cost order). A payment that pins configs with
`preferences.configIds` skips the policy.

| Method | Request |
|---|---|
| `routingPolicy.retrieve(params?)` | `GET /v1/routing-policy` |
| `routingPolicy.save(params)` | `PUT /v1/routing-policy` |
| `routingPolicy.disable(params?)` | `DELETE /v1/routing-policy` |
| `routingPolicy.simulate(params)` | `POST /v1/routing-policy/simulate` |
| `routingPolicy.versions.list(params?)` | `GET /v1/routing-policy/versions` |
| `routingPolicy.versions.retrieve(id, params?)` | `GET /v1/routing-policy/versions/:id` |

Every method takes `account_id` (query, defaults to the account of the key).

## Save

```ts
const { policy, warnings } = await hsrcpay.routingPolicy.save({
  rules: [
    {
      when: { methodKinds: ["card"], currencies: ["TRY"], amountMinor: { min: 1000 } },
      then: { configIds: ["ppc_a", "ppc_b"], strategy: "weighted", weights: { ppc_a: 70, ppc_b: 30 } },
    },
    { then: { configIds: ["ppc_c"], strategy: "ordered" } }, // no `when`: matches every payment
  ],
});
```

- `rules` is the full list in priority order; it replaces the current one. Each save writes a new version and
  archives the previous one.
- `when` conditions (camelCase): `methodKinds`, `methodKeys`, `currencies`, `amountMinor` `{ min, max }` (numbers or
  decimal strings), `cardNetworks`, `cardCountries`, `issuers`, `binRanges` `[{ from, to }]`, `installments`
  `{ min, max }`, `metadata`. A rule without conditions matches every payment.
- `then`: `configIds` (at least one), `strategy` (`ordered`, `cheapest` or `weighted`) and `weights` for `weighted`.
- Rule errors answer `422` with the paths in `error.details.errors`. Warnings are saved and returned.
- `layout` stores opaque flow editor state (at most 256 KB).
- `save` is sent **once** by default (`maxRetries: 0`), unlike other `PUT` calls, because each call writes a new
  version. Pass `{ maxRetries: n }` as options to retry anyway.

## Read, disable and history

```ts
const active = await hsrcpay.routingPolicy.retrieve(); // null on autopilot
const { disabled, policy_id, version } = await hsrcpay.routingPolicy.disable();
const { data } = await hsrcpay.routingPolicy.versions.list({ limit: 20 });
const old = await hsrcpay.routingPolicy.versions.retrieve(data[1]!.id);
```

Stored rules come back with `amountMinor` as decimal strings.

## Simulate

Runs the real resolver on a sample payment and writes nothing. Pass candidate `rules` to try them before saving;
without `rules` the active policy runs.

```ts
const sim = await hsrcpay.routingPolicy.simulate({
  sample: {
    amount_minor: 15900,
    currency: "TRY",
    method: { kind: "card", brand: "troy", country: "TR", three_ds: "enrolled" },
    installments: 3,
    preferences: { card_authentication: "automatic" },
  },
  rules,
});
// sim.policy_source: "candidate" | "active" | "none"; sim.routing_origin: "autopilot" | "policy" | "pinned"
// sim.steps: execution steps in order; sim.rejected: [{ configId, reason }]
```

The sample keys are snake_case. `method` is card facts (`kind: "card"`), a crypto pair (`{ kind: "crypto", asset,
network }`) or the method key of a wallet or bank method (`{ kind: "wallet", method_key: "wallet:cash_app_pay" }`).
`seed` makes the `weighted` strategy reproducible. Note that `routing_origin` is lowercase here, unlike on plans and
payments.
