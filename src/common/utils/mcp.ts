/* eslint-disable import-x/no-unresolved -- the SDK's subpath exports resolve in TypeScript, not in the import plugin */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
/* eslint-enable import-x/no-unresolved -- only the two SDK imports above */
import { z } from 'zod';

import { getMcpUrl } from '@/configuration/environment.js';

const TIMEOUT_MS = 8_000;

const ContentSchema = z.array(
  z.object({ text: z.string().optional(), type: z.string() }),
);

// The JSON result of a tool on FINKI Hub's MCP server.
export const callMcpTool = async (
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> => {
  const transport = new StreamableHTTPClientTransport(new URL(getMcpUrl()));
  const client = new Client({
    name: 'finki-hub-discord-bot',
    version: '1.0.0',
  });

  try {
    await client.connect(transport, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const result = await client.callTool({ arguments: args, name }, undefined, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const content = ContentSchema.parse(result.content);

    return JSON.parse(
      content.find((part) => part.type === 'text')?.text ?? '{}',
    );
  } finally {
    await client.close();
  }
};
