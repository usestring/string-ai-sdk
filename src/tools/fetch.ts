import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { callStringTool, type StringClientOptions } from '../client.js';

export interface StringFetchOptions extends StringClientOptions {
  /** Two-letter ISO 3166-1 country code the page is fetched from, such as `'US'`. */
  countryCode?: string;
  /** Set to `false` to fail fast on a challenge page instead of solving it. Defaults to `true`. */
  solveCaptcha?: boolean;
}

/** What the model sends when it calls the tool. */
export interface StringFetchInput {
  url: string;
  format?: 'markdown' | 'raw' | 'json';
  executeJS?: boolean;
}

/**
 * String Web Access fetch tool for the AI SDK.
 * Fetches a URL and returns the page as clean Markdown, its verbatim body, or a JSON envelope.
 */
export const stringFetch = (options: StringFetchOptions = {}): Tool<StringFetchInput, unknown> =>
  tool({
    description:
      "Fetch a web page and return its content as clean Markdown. Set format to 'raw' for the verbatim body, or 'json' for the status code, headers and body.",
    inputSchema: z.object({
      url: z.string().describe('The full http(s) URL to fetch.'),
      format: z
        .enum(['markdown', 'raw', 'json'])
        .optional()
        .describe("'markdown' (default), 'raw' for the verbatim body, or 'json' for { statusCode, headers, data }."),
      executeJS: z
        .boolean()
        .optional()
        .describe('Render JavaScript before reading the page. Set it when the Markdown comes back empty or incomplete.'),
    }),
    execute: (input, { abortSignal }) =>
      callStringTool(
        'web_access_fetch',
        { ...input, countryCode: options.countryCode, solveCaptcha: options.solveCaptcha },
        options,
        abortSignal,
      ),
  });
