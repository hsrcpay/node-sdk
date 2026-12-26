# Subscriptions

```ts
const subscription = await hsrcpay.subscriptions.create({
  customer_id: "cus_...",
  currency: "TRY",
  items: [{ price_id: "price_...", quantity: 2 }],
  payment_method_id: "pm_...",
  trial_period_days: 14,
});

await hsrcpay.subscriptions.cancel(subscription.id, { cancel: { cancel_at_period_end: true } });
await hsrcpay.subscriptions.resume(subscription.id);
```

| Method | Does |
|---|---|
| `create({ customer_id, currency, items, ... })` | 1 to 20 recurring items sharing one cadence; `trial_period_days` 1 to 730 |
| `list({ customer_id?, status?, page?, limit? })` | Paginated; `status` takes one status, several comma separated, or an array |
| `retrieve(id)` | Includes `items` and `dunning_state` |
| `update(id, { subscription: { payment_method_id?, metadata?, collection_behavior?, days_until_due? } })` | A new payment method on a subscription in dunning schedules an immediate retry |
| `cancel(id, { cancel: { cancel_at_period_end?, canceled_reason?, prorate? } })` | Immediate by default, see below. `prorate` with `cancel_at_period_end` is rejected |
| `resume(id)` | Clears `cancel_at_period_end` |
| `extendTrial(id, { trial_end_at })` | Moves the trial end of a `trialing` subscription later; nothing is charged |
| `retryPayment(id, params?)` | Charges the oldest open invoice now with the saved payment method; a decline returns `charged: false` |
| `sendReminder(id, params?)` | Emails the customer the pay link of the oldest open invoice |
| `stats(params?)` | Counts per status and how many renew in the next 7 days |

Statuses: `active`, `trialing`, `pending`, `past_due`, `unpaid`, `canceled`, `incomplete`, `expired`.

Canceling stops automatic collection. Open invoices stay open and payable: collect them, or void them with
`invoices.void(id)`. An immediate cancel also bills a closing invoice for the final partial period, and with `prorate`
credits the unused part of the paid period when no invoice was open. `cancel_at_period_end: true` only flags the
subscription; it ends at the end of the period.

The API sets no metadata key limit here; the SDK checks at most 100 keys, as for all metadata.

`billing_cycle_anchor` is ISO 8601 text with `Z` or a UTC offset: in the future, at most one billing interval from now, and
not together with a trial. The first, shorter period is billed pro rata.

## Changes

Upgrade, downgrade, change a quantity, or add or remove an item.

```ts
const preview = await hsrcpay.subscriptions.changes.preview(id, { change_type: "replace_item", item_id, price_id });
// preview.amount_due_now, preview.credit_amount (minor units)

await hsrcpay.subscriptions.changes.schedule(id, { change_type: "replace_item", item_id, price_id, timing: "period_end" });
```

| Method | Does |
|---|---|
| `changes.list(id)` | Applied, scheduled and canceled changes (a plain array) |
| `changes.preview(id, change)` | What it would charge or credit now; applies nothing |
| `changes.schedule(id, change)` | `timing: "immediate"` (default, prorated now) or `"period_end"` |
| `changes.cancel(id, changeId, { canceled_reason? })` | Cancels a pending change (`pending_payment`), see below |

A change takes `change_type` (`replace_item`, `add_item`, `remove_item`, `quantity_change`), `item_id`, `price_id`,
`quantity` (1 to 1,000,000), `timing`, `proration_behavior` (`none`, `create_prorations`, `always_invoice`) and
`payment_behavior`. An immediate change that owes money is invoiced first: with `pending_if_incomplete` (the default) it
stays `pending_payment` until the invoice is paid and ends `expired` or `payment_failed` when it is not; with
`allow_incomplete` it applies at once. Other immediate changes apply right away; a `period_end` change applies before
the next renewal.

`changes.cancel` works on any `pending_payment` change: one waiting for the period end, or an immediate one waiting for
its invoice. That invoice is voided, or credited back to the customer if it was paid meanwhile. If the invoice is
already paid, the change is applied instead and the call answers 409. A change that is already `canceled` comes back
as is; other statuses answer 409.
