import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { readEnv } from '../src/env.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export async function connect(sandbox, { autonomous = false } = {}) {
  const client = new Client({ name: 'polmexbot-reference-agent', version: '1.2.0' });
  const existingApproval = readEnv('APPROVAL_TOKEN');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve(here, '../src/server.mjs')],
    env: {
      ...process.env,
      POLMEXBOT_SANDBOX: sandbox ? 'true' : 'false',
      POLMEXBOT_AUTONOMOUS: autonomous ? 'true' : 'false',
      POLMEXBOT_APPROVAL_TOKEN: sandbox
        ? (existingApproval || 'SANDBOX-APPROVAL')
        : existingApproval,
    },
  });
  await client.connect(transport);
  return client;
}

export async function call(client, name, args = {}) {
  const response = await client.callTool({ name, arguments: args });
  if (response.isError) {
    const message = response.content?.find(item => item.type === 'text')?.text || 'Tool failed';
    throw new Error(message);
  }
  if (response.structuredContent) return response.structuredContent;
  const text = response.content?.find(item => item.type === 'text')?.text;
  return text ? JSON.parse(text) : {};
}

export function print(label, value) {
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(value, null, 2));
}
