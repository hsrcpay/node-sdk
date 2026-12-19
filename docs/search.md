# Search

Needs a **secret key**. Finds the resources of one account that match a text.

| Method | Request |
|---|---|
| `search.query(text, params)` | `GET /v1/search/:query?account_id=&category=` |

```ts
const hits = await hsrcpay.search.query("ada", { account_id: "acc_1", category: "customer" });
for (const hit of hits as Array<{ resource: string; id?: string }>) console.log(hit.resource, hit.id);
```

- The text is at least 3 characters (checked by the API) and travels URL-encoded in the path.
- `account_id` is required, even with an API key: the API scopes the search to one account.
- `category` is optional in the contract, but send one: `customer`, `account`, `payment_provider` or `routing_plan`.
  Without a category the API also searches API keys and account members, which no API key may read, and the whole
  call fails with 403. `api_key` and `account_membership` answer 403 for the same reason.
- The result is a plain list (typed `unknown[]`), not a page. Each hit is the resource plus `resource`, its category. A payment provider
  hit has an `identifier` instead of an `id`.
