# Where `account_id` is needed

With an API key the account is the key's account, so **`account_id` is almost never required**. It only exists for
callers that can act on several accounts. When you do pass it, it travels in one of four places, mirroring the API:

| Where | Calls |
|---|---|
| **Query** | `payments.create`, `payments.list`, `payments.retrieve`, `payments.lookupCard`, `charges.list`, `refunds.list`, `customers.create`, `customers.list`, `products.list`, `prices.list`, `checkoutSessions.create`, `checkoutSessions.list`, `checkoutSessions.search`, `subscriptions.create`, `subscriptions.list`, `subscriptions.extendTrial`, `subscriptions.retryPayment`, `subscriptions.sendReminder`, `subscriptions.stats`, `invoices.create`, `invoices.list`, `invoices.pay`, `invoices.summary`, `paymentMethods.list`, `paymentProviders.list`, `paymentProviders.retrieve`, `paymentProviderConfigs.list`, `paymentProviderConfigs.create`, `paymentProviderConfigs.routing`, `search.query`, `routingPlans.list`, `paymentLinks.create`, `paymentLinks.list`, `webhooks.list`, `webhooks.create`, `webhooks.deliveries.list`, `billingSettings.retrieve`, `billingSettings.update`, `reports.paymentsSummary`, `reports.export`, `reports.today`, `entitlements.check`, `meterEvents.ingest`, and **every** call of `disputes.*`, `features.*`, `meters.*`, `products.features.*` and `customers.entitlements.*` |
| **Request body** | `products.create`, `paymentMethods.create` |
| **Path** | every `account.*` call (`account.retrieve(accountId)`, `account.delete`, `account.settings.*`, `account.activity.*`, `account.requirements.*`) |
| **Query** (routing policy) | **every** call of `routingPolicy.*`, including `draft.*`, `versions.*` and `testCases.*` |
| **Nowhere** (payments) | `payments.accept`, `payments.methods` |
| **Nowhere** | everything else that takes a resource id: `retrieve`, `update`, `delete`, `confirm`, `capture`, `cancel`, `refund`, `timeline`, address calls, `products.prices.*`, `checkoutSessions.retrieve/update/expire`, `subscriptions.retrieve/update/cancel/resume/changes.*`, `invoices.retrieve/update/delete/finalize/markPaid/markUncollectible/void/lines.*`, `customers.credits.*`, `customers.pendingInvoiceItems.*`, `paymentMethods.retrieve/delete/attach/detach`, `paymentProviderConfigs.retrieve/update/delete/feeRules.*`, `paymentLinks.retrieve/update/archive/open/stats`, `webhooks.retrieve/update/delete/secret`, `webhooks.deliveries.retrieve/retryFailed`, `transactions.retrieve`, `routingPlans.retrieve`, and the whole publishable-key client |

For calls in the last row the id already identifies the account, so the SDK has no `account_id` parameter and the
strict parameter objects reject it. Disputes, features, meters, product features and customer entitlements are the
exception among id-based calls: the API accepts an optional `account_id` query on all of them. On
`paymentProviders.*` the catalog is global and `account_id` only picks its mode (a test account is sandbox), like
`sandbox_mode`.

Three calls require it:

- `checkoutSessions.search`: the API scopes the search to one account and requires both `q` and `account_id`.
- `paymentProviderConfigs.create`: the API answers 400 without it, even with an API key.
- `search.query`: the API scopes the search to one account.

If neither the key nor the call identifies an account, the API answers `400 Account ID is required`.
