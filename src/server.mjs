#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { PolmexbotClient } from './api-client.mjs';
import { defaultBaseUrl, readEnv } from './env.mjs';
import { SandboxClient } from './sandbox.mjs';
import { registerPrompts } from './prompts.mjs';
import { registerTools } from './tools.mjs';

const sandbox = readEnv('SANDBOX') === 'true';
const autonomous = readEnv('AUTONOMOUS') === 'true';
const controls = sandbox || autonomous || readEnv('ENABLE_CONTROLS') === 'true';
const token = readEnv('TOKEN');
const approvalToken = sandbox
  ? (readEnv('APPROVAL_TOKEN') || 'SANDBOX-APPROVAL')
  : readEnv('APPROVAL_TOKEN');
const baseUrl = defaultBaseUrl();

if (controls && !sandbox && !autonomous && !approvalToken) {
  throw new Error('POLMEXBOT_APPROVAL_TOKEN is required when supervised live controls are enabled');
}
if (!sandbox && !autonomous && !token) {
  throw new Error('POLMEXBOT_TOKEN is required outside sandbox and autonomous modes');
}

const client = sandbox
  ? new SandboxClient({ baseUrl })
  : new PolmexbotClient({ baseUrl, token });

const instructions = autonomous
  ? [
      'Autonomous mode is enabled. connect_wallet accepts a dedicated wallet private key and establishes an in-memory bearer session.',
      'Never print, log, or return a private key or bearer token. Use a dedicated limited-funds wallet and never use test or example keys in live mode.',
      'Default polymarket mode derives the account wallet. Explicit walletMode=eoa uses the signing EOA directly with pUSD on Polygon and no developerAddress; call prepare_eoa_wallet before check_readiness. Its approval transaction requires explicit approve=true.',
      'After connect_wallet and any required EOA preparation, preview and validate configuration before apply_config or start_bot. No separate approval token is required in this mode.',
      'Polmexbot controls an existing strategy engine; no arbitrary buy/sell endpoint exists.',
      'Stop disables new activity but does not liquidate positions. Never claim a fill without confirming it in state, trades, or logs.',
    ].join(' ')
  : [
      'Use read-only tools first and establish wallet readiness before proposing changes.',
      'Polmexbot controls an existing strategy engine; no arbitrary buy/sell endpoint exists.',
      'Before apply_config or start_bot, show the owner the exact configuration diff and obtain the approval token directly.',
      'Never ask for a wallet private key. The MCP server uses only a bearer token.',
      'Stop disables new activity but does not liquidate positions. Never claim a fill without confirming it in state, trades, or logs.',
    ].join(' ');

const server = new McpServer(
  { name: 'polmexbot-mcp', version: '1.3.0' },
  { instructions },
);

registerTools(server, client, { sandbox, controls, approvalToken, autonomous });
registerPrompts(server, { sandbox, autonomous });
await server.connect(new StdioServerTransport());
console.error(`Polmexbot MCP ready (${sandbox ? autonomous ? 'sandbox autonomous' : 'sandbox supervised' : autonomous ? 'live autonomous' : controls ? 'live read/control' : 'live read-only'}) [${baseUrl}]`);
