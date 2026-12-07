# Invoices

Create a draft, add lines, finalize it to `open`, then collect it or mark it paid.

```ts
const draft = await hsrcpay.invoices.create({
  customer_id: "cus_...",
  currency: "TRY",
  lines: [{ type: "custom", description: "Setup fee", amount: 1000, currency: "TRY" }],
});

await hsrcpay.invoices.lines.add(draft.id, { type: "discount", description: "Promo", amount: -200, currency: "TRY" });
const open = await hsrcpay.invoices.finalize(draft.id);
```

| Method | Does |
|---|---|
| `create({ customer_id, currency, lines?, ... })` | Creates a **draft** |
| `list({ customer_id?, status?, page?, limit? })` | Newest first |
| `retrieve(id)` | With `lines` |
| `update(id, { description?, collection_behavior?, metadata? })` | Drafts only |
| `delete(id)` | Deletes a draft: the API voids it and keeps it in the history, and gives back an applied customer credit. Other statuses answer 400 |
| `finalize(id)` | `draft` to `open` |
| `markPaid(id)` | `open` or `uncollectible` to `paid`, for a payment collected outside the platform |
| `markUncollectible(id)` | `open` to `uncollectible` (can still be paid or voided later) |
| `void(id)` | Voids a `draft`, `open` or `uncollectible` invoice |
| `lines.add(id, line)` / `lines.update(id, lineId, fields)` / `lines.remove(id, lineId)` | Draft lines |

Amounts are integers in minor units. Statuses: `draft`, `open`, `paid`, `void`, `expired`, `uncollectible`.

Line `type` values: `custom`, `discount`, `tax`, `credit`, `subscription`, `proration_credit`, `proration_debit`,
`usage`, `overage`. Only `custom`, `discount` and `tax` can be given by hand: `create` and `lines.add` refuse the
platform-generated ones with 400 `system_line_type_not_allowed`. A line change on a non-draft invoice answers 409
`invoice_not_draft`; removing a platform-generated line answers 409 `system_line_not_removable`. All three arrive as
`error.errorCode`, see [Errors](errors.md#refusal-codes).

- A line in `create` and in `lines.update` may have `quantity: null` and a `meter_id`; `lines.add` takes neither.
- `lines.update` does not keep the fields you leave out: the API currently resets `quantity` to 1, `metadata` to `{}`
  and `unit_amount`, `subscription_id`, `subscription_item_id` and `price_id` to null. Send every field the line should
  keep.
- On `usage` and `overage` lines, `usage_quantity` is the quantity scaled by 10^9 (1.5 units is `1500000000`) and
  `quantity_decimal` is the exact value as text.
- Metadata has no key limit here.

Date and bigint-only fields of the API schema (`due_at`, line `period_*`, `quantity_decimal`, `usage_*`) are not
offered: a JSON body cannot carry them.
