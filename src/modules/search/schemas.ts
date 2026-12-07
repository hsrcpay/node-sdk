import { z } from "zod";
import { IdSchema } from "../../core/schemas";

/**
 * What a search looks through. `account_membership` and `api_key` need permissions no API key holds, so with a
 * secret key they answer 403.
 */
export const SearchCategory = {
  CUSTOMER: "customer",
  ACCOUNT: "account",
  ACCOUNT_MEMBERSHIP: "account_membership",
  API_KEY: "api_key",
  PAYMENT_PROVIDER: "payment_provider",
  ROUTING_PLAN: "routing_plan",
} as const;
export const SearchCategorySchema = z.enum(SearchCategory);
export type SearchCategory = z.infer<typeof SearchCategorySchema>;

/* ---------- responses ---------- */

/**
 * One hit: the fields of the matched resource plus `resource`, the category it came from. The other fields depend
 * on the category (a payment provider has an `identifier` instead of an `id`).
 */
export const SearchHitSchema = z.looseObject({
  /** A `SearchCategory` value. */
  resource: z.string(),
});
export type SearchHit = z.infer<typeof SearchHitSchema>;

/* ---------- request parameters ---------- */

/**
 * `account_id` is required by the API, even with an API key. `category` is required by the SDK: without one the API
 * runs every category, including the two closed to API keys, and the whole search fails with 403.
 */
export const SearchParamsSchema = z.strictObject({
  /** Text to find, at least 3 characters. Sent as a path segment. */
  query: z.string().min(3),
  account_id: IdSchema,
  category: SearchCategorySchema,
});
export type SearchParams = z.input<typeof SearchParamsSchema>;
