import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { callStringTool, type StringClientOptions } from '../client.js';

export interface StringSearchOptions extends StringClientOptions {
  /**
   * Organic results to collect, from 1 to 300. Results come about ten to a page and each page is
   * billed as one search, so this is set in code rather than by the model. Defaults to one page.
   */
  searchCount?: number;
}

/** What the model sends when it calls the tool. */
export interface StringSearchInput {
  query: string;
  country?: string;
  language?: string;
  location?: string;
}

/**
 * String Web Access search tool for the AI SDK.
 * Searches the web and returns ranked results with their titles, links and snippets.
 */
export const stringSearch = (options: StringSearchOptions = {}): Tool<StringSearchInput, unknown> =>
  tool({
    description:
      'Search the web and return ranked results with their titles, links and snippets. Use it to find pages when you do not have a URL yet.',
    inputSchema: z.object({
      query: z.string().describe('The search query. Be specific.'),
      country: z
        .string()
        .optional()
        .describe("Two-letter ISO 3166-1 country code to search from, such as 'GB'. Defaults to 'US'."),
      language: z.string().optional().describe("Language of the results, such as 'en' or 'pt-br'."),
      location: z
        .string()
        .optional()
        .describe(
          "A place to search from, such as 'Austin,Texas,United States'. Results lean toward it, most strongly for 'near me' queries.",
        ),
    }),
    execute: (input, { abortSignal }) =>
      callStringTool('web_access_search', { ...input, searchCount: options.searchCount }, options, abortSignal),
  });
