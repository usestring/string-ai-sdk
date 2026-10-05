import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { callStringTool, type StringClientOptions } from '../client.js';

export interface StringRequestOptions extends StringClientOptions {
  /** Two-letter ISO 3166-1 country code the request is sent from, such as `'US'`. */
  countryCode?: string;
  /** Set to `false` to fail fast on a challenge page instead of solving it. Defaults to `true`. */
  solveCaptcha?: boolean;
}

/** What the model sends when it calls the tool. */
export interface StringRequestInput {
  url: string;
  method: 'POST' | 'PUT' | 'PATCH';
  body?: string | Record<string, unknown>;
  format?: 'json' | 'markdown' | 'raw';
}

/**
 * String Web Access request tool for the AI SDK.
 * Sends a POST, PUT or PATCH with a body to a URL and returns the response. The request reaches
 * the destination, so give this tool only to agents that should submit data.
 */
export const stringRequest = (options: StringRequestOptions = {}): Tool<StringRequestInput, unknown> =>
  tool({
    description:
      'Send a POST, PUT or PATCH request with a body to a URL and return the response, by default as JSON with the status code, headers and body. Use it only for a request the user asked for, such as a GraphQL query or a JSON API that does not accept GET.',
    inputSchema: z.object({
      url: z.string().describe('The full http(s) URL to send the request to.'),
      method: z.enum(['POST', 'PUT', 'PATCH']).describe('The HTTP method.'),
      body: z
        .union([z.string(), z.record(z.string(), z.unknown())])
        .optional()
        .describe('The request body. A string is sent as-is; an object is sent as JSON.'),
      format: z
        .enum(['json', 'markdown', 'raw'])
        .optional()
        .describe("'json' (default) for { statusCode, headers, data }, 'markdown', or 'raw' for the verbatim body."),
    }),
    execute: (input, { abortSignal }) =>
      callStringTool(
        'web_access_request',
        { ...input, countryCode: options.countryCode, solveCaptcha: options.solveCaptcha },
        options,
        abortSignal,
      ),
  });
