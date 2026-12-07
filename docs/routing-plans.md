# Routing plans

Needs a **secret key**. A routing plan is the provider routing decision taken for one confirm of a payment.

| Method | Request |
|---|---|
| `routingPlans.list(params?)` | `GET /v1/routing-plans` |
| `routingPlans.retrieve(id, params?)` | `GET /v1/routing-plans/:id` |

```ts
import { RoutingExecutionStepSchema, RoutingPlanMetadataSchema } from "@hsrcpay/sdk";

const { data } = await hsrcpay.routingPlans.list({ include_charges: true, limit: 20 });
const plan = await hsrcpay.routingPlans.retrieve("rp_1", { include_payment: true });

const steps = RoutingExecutionStepSchema.array().parse(plan.candidates);
const { rejected } = RoutingPlanMetadataSchema.parse(plan.metadata);
```

- `list` is paginated and takes `account_id` (query, defaults to the account of the key). `retrieve` has no
  `account_id`.
- `include_charges` and `include_payment` add the charges and the payment to each plan. `include_attempts` is accepted
  by the API but adds nothing today. All flags are off by default.
- `routing_origin` says what decided the order: `PINNED` (`preferences.configIds`), `POLICY` (a
  [routing policy](routing-policy.md) rule) or `AUTOPILOT` (cost order).
- `candidates` are the execution steps in run order (`configId`, `providerIdentifier`, `methodKey`, `customerAction`,
  `cardFlow`, ...). A step with `preconditions` is a 3D Secure fallback of the same plan. `metadata.rejected` lists the
  configs left out, with the reason. Both stay `unknown` on the plan because older plans have other shapes; parse them
  with the exported schemas as above.
