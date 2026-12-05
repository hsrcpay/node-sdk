import { z } from "zod";
import { IdSchema, InstantSchema } from "../../core/schemas";
import { EntitlementValueResponseSchema, EntitlementValueSchema } from "../features/schemas";

/* ---------- responses ---------- */

/** A feature attached to a product, or to one price of it. */
export const ProductFeatureSchema = z.looseObject({
  id: z.string(),
  account_id: z.string(),
  product_id: z.string(),
  /** Null: the value applies to every price of the product. A price row wins for that price. */
  price_id: z.string().nullable(),
  feature_id: z.string(),
  value: EntitlementValueResponseSchema,
  created_at: InstantSchema,
  updated_at: InstantSchema,
});
export type ProductFeature = z.infer<typeof ProductFeatureSchema>;

/* ---------- request parameters ---------- */

export const ListProductFeaturesParamsSchema = z.strictObject({
  /** Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
});
export type ListProductFeaturesParams = z.input<typeof ListProductFeaturesParamsSchema>;

export const SetProductFeatureParamsSchema = z.strictObject({
  /** Sent as a query parameter. Defaults to the account of the API key. */
  account_id: IdSchema.optional(),
  /** Omitted or null: the product. A price id: an override for that price only. */
  price_id: IdSchema.nullable().optional(),
  value: EntitlementValueSchema,
});
export type SetProductFeatureParams = z.input<typeof SetProductFeatureParamsSchema>;

export const RemoveProductFeatureParamsSchema = z.strictObject({
  account_id: IdSchema.optional(),
  /** Removes the price override instead of the product-level value. */
  price_id: IdSchema.optional(),
});
export type RemoveProductFeatureParams = z.input<typeof RemoveProductFeatureParamsSchema>;
