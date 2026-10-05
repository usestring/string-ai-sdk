import type { Tool } from 'ai';
import type { StringClientOptions } from '../client.js';
import { stringFetch, type StringFetchInput, type StringFetchOptions } from './fetch.js';
import { stringRequest, type StringRequestInput, type StringRequestOptions } from './request.js';
import { stringSearch, type StringSearchInput, type StringSearchOptions } from './search.js';
import { stringSitemap, type StringSitemapInput, type StringSitemapOptions } from './sitemap.js';

type ToolSettings<T extends StringClientOptions> = boolean | Omit<T, keyof StringClientOptions>;

export interface StringToolsOptions extends StringClientOptions {
  /** `web_access_search`. On by default; pass `false` to leave it out, or an object to configure it. */
  search?: ToolSettings<StringSearchOptions>;
  /** `web_access_fetch`. On by default; pass `false` to leave it out, or an object to configure it. */
  fetch?: ToolSettings<StringFetchOptions>;
  /** `web_access_request`. Off by default, because it sends data to the destination. */
  request?: ToolSettings<StringRequestOptions>;
  /** `web_access_sitemap`. Off by default, because an approved crawl is billed per page. */
  sitemap?: ToolSettings<StringSitemapOptions>;
}

/** The tools `createStringTools` returns, keyed by their names on the server. */
export interface StringTools {
  web_access_search?: Tool<StringSearchInput, unknown>;
  web_access_fetch?: Tool<StringFetchInput, unknown>;
  web_access_request?: Tool<StringRequestInput, unknown>;
  web_access_sitemap?: Tool<StringSitemapInput, unknown>;
}

function settings<T>(value: boolean | T | undefined, onByDefault: boolean): T | undefined {
  const chosen = value ?? onByDefault;
  if (chosen === false) return undefined;
  return chosen === true ? ({} as T) : chosen;
}

/**
 * String Web Access tools for the AI SDK, keyed by their server names.
 * Search and fetch are on by default; request and sitemap are opt-in.
 *
 * ```ts
 * const tools = createStringTools({ sitemap: { budgetUsd: 1 } });
 * ```
 */
export function createStringTools(options: StringToolsOptions = {}): StringTools {
  const { search, fetch, request, sitemap, ...client } = options;
  const searchSettings = settings(search, true);
  const fetchSettings = settings(fetch, true);
  const requestSettings = settings(request, false);
  const sitemapSettings = settings(sitemap, false);

  return {
    ...(searchSettings && { web_access_search: stringSearch({ ...client, ...searchSettings }) }),
    ...(fetchSettings && { web_access_fetch: stringFetch({ ...client, ...fetchSettings }) }),
    ...(requestSettings && { web_access_request: stringRequest({ ...client, ...requestSettings }) }),
    ...(sitemapSettings && { web_access_sitemap: stringSitemap({ ...client, ...sitemapSettings }) }),
  };
}

export { stringFetch, stringRequest, stringSearch, stringSitemap };
export type {
  StringFetchInput,
  StringFetchOptions,
  StringRequestInput,
  StringRequestOptions,
  StringSearchInput,
  StringSearchOptions,
  StringSitemapInput,
  StringSitemapOptions,
};
