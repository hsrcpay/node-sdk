import { z } from "zod";
import { Resource } from "../../core/resource";
import type { RequestOptions } from "../../core/schemas";
import { SearchHitSchema, SearchParamsSchema, type SearchHit, type SearchParams } from "./schemas";

/** Search across the resources of one account. */
export class SearchResource extends Resource {
  /** The resources of one category that match `query`, as a plain list (not paginated). */
  query(params: SearchParams, options: RequestOptions = {}): Promise<SearchHit[]> {
    const { query: text, ...query } = this.input(SearchParamsSchema, params, "search.query params");
    const path = `/v1/search/${encodeURIComponent(text)}`;
    return this.http.data({ method: "GET", path, query, ...options }, z.array(SearchHitSchema));
  }
}
