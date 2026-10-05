import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { callStringTool, type StringClientOptions } from '../client.js';

export interface StringSitemapOptions extends StringClientOptions {
  /**
   * Spend ceiling in USD for each crawl this tool submits. The crawl stops once it would pass it.
   * Set in code so the model cannot raise it. Defaults to the approved quote.
   */
  budgetUsd?: number;
}

/** What the model sends when it calls the tool. */
export interface StringSitemapInput {
  action: 'submit' | 'approve' | 'status' | 'results' | 'cancel' | 'list';
  url?: string;
  jobId?: string;
  maxPages?: number;
  maxDepth?: number;
  pathPrefix?: string;
  useSitemap?: boolean;
  limit?: number;
  offset?: number;
}

/**
 * String Web Access sitemap tool for the AI SDK.
 * Lists the URLs on a website through an asynchronous crawl job: quote, approve, poll, read.
 */
export const stringSitemap = (options: StringSitemapOptions = {}): Tool<StringSitemapInput, unknown> =>
  tool({
    description:
      "List the URLs on a website with an asynchronous crawl job. 'submit' returns a cost quote and a job ID without crawling; 'approve' starts the billed crawl; 'status' reports progress; 'results' pages through the URLs found; 'cancel' stops a job; 'list' shows recent jobs.",
    inputSchema: z.object({
      action: z.enum(['submit', 'approve', 'status', 'results', 'cancel', 'list']).describe('The step to run.'),
      url: z.string().optional().describe('submit: the http(s) URL to start from. The crawl stays on its domain.'),
      jobId: z.string().optional().describe('approve, status, results, cancel: the job ID from submit.'),
      maxPages: z.number().int().min(1).max(10000).optional().describe('submit: most pages to crawl. Defaults to 10.'),
      maxDepth: z.number().int().min(1).max(100).optional().describe('submit: most links deep from the start URL. Defaults to 2.'),
      pathPrefix: z.string().optional().describe("submit: only crawl paths starting with this, such as '/docs'."),
      useSitemap: z.boolean().optional().describe("submit: also start from the site's /sitemap.xml."),
      limit: z.number().int().min(1).optional().describe('results, list: page size.'),
      offset: z.number().int().min(0).optional().describe('results, list: rows to skip.'),
    }),
    execute: (input, { abortSignal }) =>
      callStringTool(
        'web_access_sitemap',
        { ...input, budgetUsd: input.action === 'submit' ? options.budgetUsd : undefined },
        options,
        abortSignal,
      ),
  });
