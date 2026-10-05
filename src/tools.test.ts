import type { ToolExecutionOptions } from 'ai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createMCPClient = vi.hoisted(() => vi.fn());
vi.mock('@ai-sdk/mcp', () => ({ createMCPClient }));

const { createStringTools, stringFetch, stringRequest, stringSearch, stringSitemap } = await import(
  './index.js'
);

// Argument names the hosted server's tools accept, as its tools/list reports them. The server
// rejects any other key, so every argument a tool here can send must be one of these.
const SERVER_ARGUMENTS = {
  web_access_search: ['query', 'country', 'language', 'location', 'coordinates', 'searchCount', 'aiMode'],
  web_access_fetch: ['url', 'format', 'executeJS', 'actions', 'headers', 'countryCode', 'solveCaptcha'],
  web_access_request: ['url', 'method', 'body', 'headers', 'countryCode', 'format', 'solveCaptcha'],
  web_access_sitemap: [
    'action',
    'url',
    'jobId',
    'maxPages',
    'maxDepth',
    'pathPrefix',
    'budgetUsd',
    'useSitemap',
    'limit',
    'offset',
  ],
};

type CallResult = {
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: unknown;
  isError?: boolean;
};

function stubClient(result: CallResult = { content: [{ type: 'text', text: 'ok' }] }) {
  const client = {
    callTool: vi.fn(async () => result),
    close: vi.fn(async () => {}),
  };
  createMCPClient.mockResolvedValue(client);
  return client;
}

const callOptions = (abortSignal?: AbortSignal) =>
  ({ toolCallId: 'call-1', messages: [], abortSignal }) as unknown as ToolExecutionOptions;

async function run(tool: { execute?: unknown }, input: Record<string, unknown>, signal?: AbortSignal) {
  const execute = tool.execute as (input: unknown, options: ToolExecutionOptions) => Promise<unknown>;
  return execute(input, callOptions(signal));
}

const originalKey = process.env.STRING_API_KEY;

beforeEach(() => {
  createMCPClient.mockReset();
  process.env.STRING_API_KEY = 'env-key';
});

afterEach(() => {
  if (originalKey === undefined) delete process.env.STRING_API_KEY;
  else process.env.STRING_API_KEY = originalKey;
});

describe('tool factories', () => {
  it('stringSearch calls web_access_search with the input and the code-set searchCount', async () => {
    const client = stubClient();

    const output = await run(stringSearch({ apiKey: 'k', searchCount: 30 }), { query: 'node lts', country: 'GB' });

    expect(client.callTool).toHaveBeenCalledWith({
      name: 'web_access_search',
      arguments: { query: 'node lts', country: 'GB', searchCount: 30 },
      options: { signal: undefined },
    });
    expect(output).toBe('ok');
    expect(client.close).toHaveBeenCalledOnce();
  });

  it('stringFetch adds countryCode and solveCaptcha from its options', async () => {
    const client = stubClient();

    await run(stringFetch({ countryCode: 'DE', solveCaptcha: false }), { url: 'https://example.com' });

    expect(client.callTool.mock.calls[0][0].arguments).toEqual({
      url: 'https://example.com',
      countryCode: 'DE',
      solveCaptcha: false,
    });
  });

  it('stringRequest passes the method and body through', async () => {
    const client = stubClient();

    await run(stringRequest(), { url: 'https://api.example.com/graphql', method: 'POST', body: { query: '{ a }' } });

    expect(client.callTool.mock.calls[0][0]).toMatchObject({
      name: 'web_access_request',
      arguments: { url: 'https://api.example.com/graphql', method: 'POST', body: { query: '{ a }' } },
    });
  });

  it('stringSitemap sends the budget only with submit', async () => {
    const client = stubClient();
    const sitemap = stringSitemap({ budgetUsd: 2 });

    await run(sitemap, { action: 'submit', url: 'https://example.com' });
    await run(sitemap, { action: 'approve', jobId: 'job-1' });

    expect(client.callTool.mock.calls[0][0].arguments).toEqual({
      action: 'submit',
      url: 'https://example.com',
      budgetUsd: 2,
    });
    expect(client.callTool.mock.calls[1][0].arguments).toEqual({ action: 'approve', jobId: 'job-1' });
  });

  it('returns structured content when the server sends it', async () => {
    stubClient({ content: [{ type: 'text', text: '{}' }], structuredContent: { results: [] } });

    await expect(run(stringSearch(), { query: 'q' })).resolves.toEqual({ results: [] });
  });

  it('joins the text parts of a text result', async () => {
    stubClient({
      content: [
        { type: 'text', text: '# Title' },
        { type: 'image' },
        { type: 'text', text: 'Body' },
      ],
    });

    await expect(run(stringFetch(), { url: 'https://example.com' })).resolves.toBe('# Title\nBody');
  });

  it('throws the server message on a tool error, and still closes the connection', async () => {
    const client = stubClient({ content: [{ type: 'text', text: 'invalid url' }], isError: true });

    await expect(run(stringFetch(), { url: 'nope' })).rejects.toThrow('invalid url');
    expect(client.close).toHaveBeenCalledOnce();
  });

  it('passes the abort signal to the connection and the call', async () => {
    const client = stubClient();
    const { signal } = new AbortController();

    await run(stringSearch(), { query: 'q' }, signal);

    expect(createMCPClient.mock.calls[0][0].initializationOptions).toEqual({ signal });
    expect(client.callTool.mock.calls[0][0].options).toEqual({ signal });
  });

  it('builds without a key and fails at call time, before connecting', async () => {
    delete process.env.STRING_API_KEY;
    stubClient();
    const search = stringSearch();

    await expect(run(search, { query: 'q' })).rejects.toThrow(/No String API key/);
    expect(createMCPClient).not.toHaveBeenCalled();
  });

  it('only ever sends argument names the server accepts', async () => {
    const tools = createStringTools({ request: true, sitemap: true });
    const optionKeys: Record<string, string[]> = {
      web_access_search: ['searchCount'],
      web_access_fetch: ['countryCode', 'solveCaptcha'],
      web_access_request: ['countryCode', 'solveCaptcha'],
      web_access_sitemap: ['budgetUsd'],
    };

    for (const [name, tool] of Object.entries(tools)) {
      const shape = (tool.inputSchema as unknown as { shape: Record<string, unknown> }).shape;
      const sent = [...Object.keys(shape), ...optionKeys[name]];
      const accepted = SERVER_ARGUMENTS[name as keyof typeof SERVER_ARGUMENTS];
      expect(sent.filter((key) => !accepted.includes(key)), name).toEqual([]);
    }
  });
});

describe('createStringTools', () => {
  it('gives search and fetch by default', () => {
    expect(Object.keys(createStringTools())).toEqual(['web_access_search', 'web_access_fetch']);
  });

  it('adds request and sitemap only when asked, and drops what is set to false', () => {
    const tools = createStringTools({ search: false, request: true, sitemap: {} });

    expect(Object.keys(tools)).toEqual(['web_access_fetch', 'web_access_request', 'web_access_sitemap']);
  });

  it('applies shared connection options and per-tool settings', async () => {
    const client = stubClient();
    const tools = createStringTools({ apiKey: 'shared', search: { searchCount: 20 } });

    await run(tools.web_access_search!, { query: 'q' });

    expect(createMCPClient.mock.calls[0][0].transport.headers.Authorization).toBe('Bearer shared');
    expect(client.callTool.mock.calls[0][0].arguments).toEqual({ query: 'q', searchCount: 20 });
  });
});
