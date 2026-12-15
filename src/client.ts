import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';

import { VERSION } from './version.js';

/** The hosted String Web Access MCP server. */
export const STRING_MCP_URL = 'https://mcp.usestring.ai/v1/mcp';

/** Connection options shared by every String Web Access tool. */
export interface StringClientOptions {
  /**
   * String API key. Falls back to the `STRING_API_KEY` environment variable.
   * Get one at https://portal.usestring.ai/settings.
   */
  apiKey?: string;
  /**
   * MCP endpoint to connect to. Defaults to the hosted server. Point this at your own server if
   * you self-host.
   */
  url?: string;
  /** Extra HTTP headers to send with every request to the server. */
  headers?: Record<string, string>;
  /** Client name advertised during initialization. Defaults to `@usestring/ai-sdk`. */
  clientName?: string;
}

function resolveApiKey(apiKey?: string): string {
  // The AI SDK runs on edge runtimes where `process` is not defined.
  const fromEnv = typeof process === 'undefined' ? undefined : process.env.STRING_API_KEY;
  const key = apiKey ?? fromEnv;
  if (!key) {
    throw new Error(
      'No String API key. Set STRING_API_KEY, or pass { apiKey }. Get a key at https://portal.usestring.ai/settings.',
    );
  }
  return key;
}

function openClient(options: StringClientOptions, signal?: AbortSignal): Promise<MCPClient> {
  const { apiKey, url = STRING_MCP_URL, headers, clientName = '@usestring/ai-sdk' } = options;

  return createMCPClient({
    clientName,
    transport: {
      type: 'http',
      url,
      headers: {
        // First, so a caller's own User-Agent in `headers` replaces it.
        'User-Agent': `string-ai-sdk/${VERSION}`,
        ...headers,
        // Last, so a stray Authorization in `headers` cannot silently unauthenticate the client.
        Authorization: `Bearer ${resolveApiKey(apiKey)}`,
      },
    },
    ...(signal && { initializationOptions: { signal } }),
  });
}

/**
 * Open an MCP client against the String Web Access server.
 *
 * Prefer the tool factories, which open and close a connection per call, or
 * `withStringTools`, which closes the client for you. Use this when one connection should
 * outlive a single call — a long-running agent, or one that reuses it across turns. The caller
 * owns `close()`.
 */
export async function createStringMCPClient(options: StringClientOptions = {}): Promise<MCPClient> {
  return openClient(options);
}

/**
 * Run `callback` with every tool the String Web Access server lists, then close the connection.
 *
 * The client is closed whether the callback resolves or throws, so a failed generation does not
 * leak the connection.
 *
 * ```ts
 * const result = await withStringTools({}, async ({ tools }) =>
 *   generateText({
 *     model: 'openai/gpt-5-mini',
 *     tools,
 *     stopWhen: isStepCount(5),
 *     prompt: 'Find the latest Node.js LTS release and list the three most important changes.',
 *   }),
 * );
 * ```
 */
export async function withStringTools<T>(
  options: StringClientOptions,
  callback: (context: {
    tools: Awaited<ReturnType<MCPClient['tools']>>;
    client: MCPClient;
  }) => Promise<T>,
): Promise<T> {
  const client = await createStringMCPClient(options);
  try {
    return await callback({ tools: await client.tools(), client });
  } finally {
    await client.close();
  }
}

/**
 * Call one String Web Access tool on its own connection and return what the server sent back:
 * its structured content when there is any, otherwise its text.
 */
export async function callStringTool(
  name: string,
  args: Record<string, unknown>,
  options: StringClientOptions,
  signal?: AbortSignal,
): Promise<unknown> {
  const client = await openClient(options, signal);
  try {
    const result = (await client.callTool({ name, arguments: args, options: { signal } })) as {
      content?: Array<{ type: string; text?: unknown }>;
      structuredContent?: unknown;
      isError?: boolean;
      toolResult?: unknown;
    };
    if (result.toolResult !== undefined) return result.toolResult;

    const text = (result.content ?? [])
      .flatMap((part) => (part.type === 'text' && typeof part.text === 'string' ? [part.text] : []))
      .join('\n');
    if (result.isError) throw new Error(text || `${name} failed`);
    return result.structuredContent ?? text;
  } finally {
    await client.close();
  }
}
