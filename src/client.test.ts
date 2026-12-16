import { readFileSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createMCPClient = vi.hoisted(() => vi.fn());
vi.mock('@ai-sdk/mcp', () => ({ createMCPClient }));

const { STRING_MCP_URL, createStringMCPClient, withStringTools } = await import('./client.js');

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const userAgent = `string-ai-sdk/${version}`;

function stubClient(tools: Record<string, unknown> = { web_access_search: {} }) {
  const client = {
    tools: vi.fn(async () => tools),
    close: vi.fn(async () => {}),
  };
  createMCPClient.mockResolvedValue(client);
  return client;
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

describe('createStringMCPClient', () => {
  it('connects to the hosted server over streamable HTTP with a bearer token and a User-Agent naming the package version', async () => {
    stubClient();

    await createStringMCPClient({ apiKey: 'explicit-key' });

    expect(createMCPClient).toHaveBeenCalledWith({
      clientName: '@usestring/ai-sdk',
      transport: {
        type: 'http',
        url: STRING_MCP_URL,
        headers: { 'User-Agent': userAgent, Authorization: 'Bearer explicit-key' },
      },
    });
    expect(STRING_MCP_URL).toBe('https://mcp.usestring.ai/v1/mcp');
  });

  it('falls back to STRING_API_KEY', async () => {
    stubClient();

    await createStringMCPClient();

    expect(createMCPClient.mock.calls[0][0].transport.headers.Authorization).toBe('Bearer env-key');
  });

  it('prefers an explicit key over the environment', async () => {
    stubClient();

    await createStringMCPClient({ apiKey: 'explicit-key' });

    expect(createMCPClient.mock.calls[0][0].transport.headers.Authorization).toBe(
      'Bearer explicit-key',
    );
  });

  it('throws a useful error when no key is available, without connecting', async () => {
    delete process.env.STRING_API_KEY;
    stubClient();

    await expect(createStringMCPClient()).rejects.toThrow(/No String API key/);
    expect(createMCPClient).not.toHaveBeenCalled();
  });

  it('honours a custom url, extra headers and client name', async () => {
    stubClient();

    await createStringMCPClient({
      apiKey: 'k',
      url: 'http://localhost:3000/mcp',
      headers: { 'X-Trace': 'abc' },
      clientName: 'my-agent',
    });

    expect(createMCPClient).toHaveBeenCalledWith({
      clientName: 'my-agent',
      transport: {
        type: 'http',
        url: 'http://localhost:3000/mcp',
        headers: { 'User-Agent': userAgent, Authorization: 'Bearer k', 'X-Trace': 'abc' },
      },
    });
  });

  it('does not let a custom header silently drop authentication', async () => {
    stubClient();

    await createStringMCPClient({
      apiKey: 'k',
      headers: { 'X-Other': '1', Authorization: 'Bearer stale' },
    });

    const { headers } = createMCPClient.mock.calls[0][0].transport;
    expect(headers.Authorization).toBe('Bearer k');
    expect(headers['X-Other']).toBe('1');
  });
});

describe('withStringTools', () => {
  it('hands the callback the tools and the client, and returns its value', async () => {
    const tools = { web_access_search: {}, web_access_fetch: {} };
    const client = stubClient(tools);

    const result = await withStringTools({ apiKey: 'k' }, async (context) => {
      expect(context.tools).toBe(tools);
      expect(context.client).toBe(client);
      return 'done';
    });

    expect(result).toBe('done');
    expect(client.close).toHaveBeenCalledOnce();
  });

  it('closes the client when the callback throws', async () => {
    const client = stubClient();

    await expect(
      withStringTools({ apiKey: 'k' }, async () => {
        throw new Error('generation failed');
      }),
    ).rejects.toThrow('generation failed');

    expect(client.close).toHaveBeenCalledOnce();
  });
});
