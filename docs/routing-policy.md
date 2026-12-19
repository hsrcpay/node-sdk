# Routing policy

Needs a **secret key**. The routing policy is a document of ordered rules that picks and orders the provider configs
of a payment. Without an active policy the account runs on autopilot (cost order). A payment that pins configs with
`preferences.configIds` skips the policy.

Changes go through a single **draft**: save it, check it, then publish it. Saving never changes live routing.

| Method | Request |
|---|---|
| `routingPolicy.retrieve(params?)` | `GET /v1/routing-policy` |
| `routingPolicy.disable(params?)` | `DELETE /v1/routing-policy` |
| `routingPolicy.validate(params)` | `POST /v1/routing-policy/validate` |
| `routingPolicy.simulate(params)` | `POST /v1/routing-policy/simulate` |
| `routingPolicy.replay(params?)` | `POST /v1/routing-policy/replay` |
| `routingPolicy.draft.save(params)` | `PUT /v1/routing-policy/draft` |
| `routingPolicy.draft.discard(params?)` | `DELETE /v1/routing-policy/draft` |
| `routingPolicy.draft.diff(params?)` | `GET /v1/routing-policy/draft/diff` |
| `routingPolicy.draft.publish(params)` | `POST /v1/routing-policy/draft/publish` |
| `routingPolicy.versions.list(params?)` | `GET /v1/routing-policy/versions` |
| `routingPolicy.versions.retrieve(id, params?)` | `GET /v1/routing-policy/versions/:id` |
| `routingPolicy.versions.diff(id, params?)` | `GET /v1/routing-policy/versions/:id/diff` |
| `routingPolicy.versions.restore(id, params?)` | `POST /v1/routing-policy/versions/:id/restore` |
| `routingPolicy.testCases.list(params?)` | `GET /v1/routing-policy/test-cases` |
| `routingPolicy.testCases.create(params)` | `POST /v1/routing-policy/test-cases` |
| `routingPolicy.testCases.update(id, params)` | `PUT /v1/routing-policy/test-cases/:id` |
| `routingPolicy.testCases.delete(id, params?)` | `DELETE /v1/routing-policy/test-cases/:id` |
| `routingPolicy.testCases.run(params)` | `POST /v1/routing-policy/test-cases/run` |

Every method takes `account_id` (query, defaults to the account of the key).

## Draft and publish

```ts
const document = {
  rules: [
    {
      id: "tr_cards",
      name: "TR cards",
      enabled: true,
      when: [
        { field: "method.kind", op: "eq", value: "card" },
        { field: "amount", op: "gte", value: 1000, currency: "TRY" },
      ],
      route: {
        kind: "steps",
        steps: [
          { id: "s1", target: { config_id: "ppc_a" }, continue_on: ["soft_decline", "provider_error"] },
          { id: "s2", target: { config_id: "ppc_b" }, continue_on: [] },
        ],
      },
    },
  ],
  default_route: { kind: "autopilot", continue_on: ["soft_decline"] },
};

const { draft, validation } = await hsrcpay.routingPolicy.draft.save({ document });
const changes = await hsrcpay.routingPolicy.draft.diff();
const { policy } = await hsrcpay.routingPolicy.draft.publish({ document_hash: draft.document_hash });
```

- The document is `{ rules: [{ id, name, enabled, when: [{ field, op, value, currency?, key? }], route }], default_route }`.
  Rules match in order; a `route` lists steps (each targets a config, a split or `cheapest`) or blocks the payment.
- `draft.save` stores the whole document, even with errors; the findings come back in `validation`. `layout` holds the
  flow editor positions (at most 256 KB): omitted keeps the stored layout, `null` clears it. `draft.save` is sent
  **once**, never retried.
- `draft.publish` takes the `document_hash` you reviewed (409 when the draft changed since). It answers 422
  `routing_policy_invalid` with `errors` and `warnings`, or `routing_policy_tests_failed` with the test `run` unless
  `acknowledge_failing_tests` is set. The previous version is archived.
- `validate` checks any document against the account's configs and stores nothing.

## Read, disable and history

```ts
const { active, draft, draft_validation } = await hsrcpay.routingPolicy.retrieve(); // active is null on autopilot
const { disabled, policy_id, version } = await hsrcpay.routingPolicy.disable(); // the draft is kept
const { data } = await hsrcpay.routingPolicy.versions.list({ limit: 20 });
await hsrcpay.routingPolicy.versions.restore(data[1]!.id); // copies it into the draft; publish to make it live
```

## Simulate, replay and test cases

```ts
const sim = await hsrcpay.routingPolicy.simulate({
  source: "draft", // "active", "draft" or "document" (then pass `document`)
  sample: {
    amount_minor: 15900,
    currency: "TRY",
    method: { kind: "card", brand: "troy", country: "TR", three_ds: "enrolled" },
    installments: 3,
  },
  outcomes: ["soft_decline", "success"],
});
// sim.matched_rule_id, sim.steps, sim.rejected, sim.cascade

const replay = await hsrcpay.routingPolicy.replay({ days: 30 });
// replay.changed: recent payments that the draft routes differently
```

- `simulate` runs the real resolver on a sample payment and writes nothing. `outcomes[i]` is the result of attempt `i`
  (default: the first attempt succeeds). `seed` in the sample makes splits reproducible.
- `replay` compares which rule recent payments (at most 1000) hit under the active policy and under the draft.
- `testCases` stores sample payments with their expected result; `testCases.run({ source })` runs them all against the
  draft (`"draft"`) or the active policy (`"active"`). `draft.publish` runs them too.
