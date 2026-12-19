# Reports

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

| Method | Request |
|---|---|
| `reports.paymentsSummary(params?)` | `GET /v1/reports/payments-summary` |
| `reports.export(params)` | `POST /v1/reports/export` (`account_id` in the query) |
| `reports.today(params?)` | `GET /v1/reports/today` |

```ts
const summary = await hsrcpay.reports.paymentsSummary({ from: "2026-01-01", to: "2026-01-31", currency: "USD" });
const csv = await hsrcpay.reports.export({ type: "payments", from: "2026-01-01", to: "2026-01-31" });
```

- Days are UTC dates (`YYYY-MM-DD`). `to` is included and defaults to today; `from` defaults to 30 days ending on `to`.
  A range covers at most 366 days, and `from` must not be after `to`; the API checks both.
- Amounts are integers in minor units.
- `paymentsSummary` returns, per currency: `gross_volume`, `refunded_amount`, `disputed_amount`, `dispute_lost_amount`
  and `net_volume`, plus a zero-filled `series` with one point per day. `net_volume` is gross minus refunds minus lost
  disputes.
- `export` takes `type`: `payments`, `refunds` or `disputes`. The result holds the CSV as text (`content`), a suggested
  `filename` and `row_count`. A range with more than 20000 rows is refused by the API (`report_too_large`).
- `today` compares today, from local midnight to now, with the same stretch of yesterday: collected volume per currency,
  succeeded payments, refunds, failed attempts, attempt success rate and mean provider time. `time_zone` is an IANA
  zone (default: the account's); an unknown one answers 400 `report_time_zone_invalid`.
