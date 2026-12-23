import { z } from 'zod';
import { assertApprovalToken, assertPreview, buildPreview, hashPreview } from './config.mjs';

const patchSchema = z.record(z.string(), z.any());
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
const CONTROL = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true,
};

function result(payload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function failure(error) {
  return result({
    ok: false,
    error: error.message,
    status: error.status || undefined,
    details: error.payload || undefined,
  });
}

function register(server, name, definition, handler) {
  server.registerTool(name, definition, async args => {
    try {
      return result(await handler(args));
    } catch (error) {
      return { ...failure(error), isError: true };
    }
  });
}

export function registerTools(server, client, { sandbox = false, controls = false, approvalToken = '', autonomous = false } = {}) {
  const baseUrl = (client.baseUrl || 'https://www.polmexbot.eu').replace(/\/+$/, '');
  const read = (name, title, description, path, method = 'GET', auth = true) => {
    register(server, name, {
      title,
      description,
      inputSchema: {},
      annotations: READ_ONLY,
    }, () => client.request(method, path, undefined, { auth }));
  };

  register(server, 'get_server_info', {
    title: 'Get Polmexbot integration information',
    description: 'Returns integration mode, documentation links, and whether control tools are enabled. No credentials required.',
    inputSchema: {},
    annotations: { ...READ_ONLY, openWorldHint: false },
  }, () => ({
    ok: true,
    name: 'Polmexbot',
    version: '1.2.0',
    sandbox,
    controlsEnabled: controls,
    autonomousEnabled: autonomous,
    privateKeyLoginEnabled: autonomous,
    authenticated: Boolean(client.token),
    baseUrl,
    mirrors: ['https://www.polmexbot.eu', 'https://www.polmexbot.xyz', 'https://www.polmexbot.pro'],
    repository: 'https://github.com/PolmexBot/polmexbot-mcp',
    documentation: `${baseUrl}/agents/mcp`,
    openapi: `${baseUrl}/openapi.json`,
    llmsTxt: `${baseUrl}/llms.txt`,
    arbitraryOrderPlacement: false,
  }));

  read('get_public_prices', 'Get public crypto prices', 'Gets the current public BTC, ETH, SOL, XRP, and BNB price snapshot. No account credentials required.', '/api/prices', 'GET', false);
  read('get_account', 'Get account and configuration', 'Gets the authenticated account, current strategy configuration, wallet-link metadata, recent trades, and statistics. Private keys are redacted by the API.', '/api/me');
  read('get_balance', 'Get wallet balance', 'Gets pUSD, USDC.e, POL, open-position value, live bankroll, deployment, wallet-link warnings, and restrictions.', '/api/wallet/balance');
  read('get_bot_state', 'Get engine state', 'Gets requested and actual engine state, freshness, open positions, recent trades, notices, and statistics.', '/api/bot/state');
  read('get_trades', 'Get persisted trades', 'Gets up to 200 persisted resolved trades and all-time aggregate statistics.', '/api/trades');
  read('get_logs', 'Get activity logs', 'Gets engine activity, skips, errors, and durable trade-result logs.', '/api/logs');
  read('check_readiness', 'Check trading readiness', 'Verifies wallet deployment, key/developer-address pairing, collateral, and trading readiness without submitting a transaction or starting the bot.', '/api/wallet/approve', 'POST');

  register(server, 'get_positions', {
    title: 'Get open positions',
    description: 'Gets open positions from the current engine state. An empty array does not prove the wallet is flat if the engine state is stale; inspect get_bot_state and Polymarket before reporting.',
    inputSchema: {},
    annotations: READ_ONLY,
  }, async () => {
    const state = await client.request('GET', '/api/bot/state');
    return {
      ok: true,
      botActive: state.botActive,
      running: state.running,
      stale: state.state?.stale ?? null,
      positions: state.state?.open_positions || [],
    };
  });

  register(server, 'preview_config', {
    title: 'Preview and validate a strategy change',
    description: 'Read-only. Merges a partial strategy patch with the current configuration, validates keys, ranges, affordability, and cross-field rules, and returns the exact diff plus a previewHash required for apply_config or start_bot. No settings are saved.',
    inputSchema: { patch: patchSchema.describe('Partial configuration using documented Polmexbot keys') },
    annotations: READ_ONLY,
  }, async ({ patch }) => buildPreview(client, patch));

  if (!controls) return;

  if (autonomous) {
    register(server, 'connect_wallet', {
      title: 'Connect a wallet for autonomous trading',
      description: 'Accepts a dedicated wallet private key and establishes an account bearer session in memory. Default polymarket mode derives the deployed Polymarket developer address when omitted. Explicit walletMode=eoa instead uses the private key address directly with signature type 0 and requires no Polymarket website or developer address. The private key is sent only to the configured Polmexbot HTTPS API and is never returned. Use a dedicated limited-funds wallet; MCP clients may retain tool arguments.',
      inputSchema: {
        privateKey: z.string().regex(/^(?:0x)?[0-9a-fA-F]{64}$/, 'Expected 64 hexadecimal characters with an optional 0x prefix'),
        developerAddress: z.string().regex(/^(?:0x)?[0-9a-fA-F]{40}$/, 'Expected 40 hexadecimal characters with an optional 0x prefix').optional(),
        walletMode: z.enum(['polymarket', 'eoa']).optional().describe('Use eoa for direct EOA trading with pUSD already on Polygon; omit developerAddress in that mode'),
      },
      annotations: CONTROL,
    }, async ({ privateKey, developerAddress, walletMode = 'polymarket' }) => {
      if (walletMode === 'eoa' && developerAddress)
        throw new Error('Do not supply developerAddress in direct EOA mode');
      const derived = walletMode === 'eoa' || developerAddress ? null : await client.request('POST', '/api/wallet/derive-address', { privateKey }, { auth: false });
      if (derived && !derived.deployed) {
        return {
          ok: true,
          connected: false,
          ready: false,
          code: 'POLYMARKET_ACCOUNT_REQUIRED',
          nextAction: 'human_setup_required',
          eoa: derived.eoa,
          address: derived.address,
          deployed: false,
          message: 'No deployed Polymarket wallet exists for this key. Create and fund that account first, or use walletMode=eoa with pUSD held directly by this EOA.',
        };
      }
      const connected = await client.request('POST', '/api/wallet/connect', {
        privateKey,
        walletMode,
        ...(walletMode === 'eoa' ? {} : { proxyAddress: developerAddress || derived.address }),
      }, { auth: false });
      if (!connected.token) throw new Error('Wallet connection did not return an account token');
      if (connected.proxyRestricted || connected.link?.marks) {
        return {
          ok: true,
          connected: false,
          ready: false,
          code: 'WALLET_LINK_MISMATCH',
          nextAction: 'reconnect_with_own_polymarket_wallet',
          address: connected.address,
          proxy: connected.proxy,
          proxyRestricted: connected.proxyRestricted,
          link: connected.link,
        };
      }
      client.token = connected.token;
      return {
        ok: true,
        connected: true,
        ready: false,
        address: connected.address,
        proxy: connected.proxy,
        walletMode,
        signatureType: walletMode === 'eoa' ? 0 : undefined,
        proxyRestricted: connected.proxyRestricted,
        link: connected.link,
        deployed: derived?.deployed ?? (walletMode === 'eoa' ? true : null),
        walletKind: derived?.kind ?? (walletMode === 'eoa' ? 'eoa' : null),
        session: 'Bearer token cached in memory; private key and token are not returned',
        next: walletMode === 'eoa' ? ['prepare_eoa_wallet', 'check_readiness', 'preview_config'] : ['check_readiness', 'preview_config'],
      };
    });
  }

  register(server, 'prepare_eoa_wallet', {
    title: 'Check or approve direct EOA collateral',
    description: 'For an account connected with walletMode=eoa. Reads pUSD, POL, estimated approval gas, and the pUSD allowance to Polymarket Exchange V2. approve=false sends no transaction. approve=true explicitly broadcasts a capped pUSD approval from the user EOA; it never wraps, swaps, or starts the bot.',
    inputSchema: {
      approve: z.boolean().optional().describe('Set true only to authorize the exact capped approval shown by a prior read'),
      amountUsd: z.number().min(1).max(10000000).optional().describe('Allowance cap in pUSD; defaults to the configured bankroll'),
      approvalToken: z.string().min(1).optional().describe('Required for a live approval transaction in supervised mode, not in autonomous mode'),
    },
    annotations: CONTROL,
  }, async ({ approve = false, amountUsd, approvalToken: suppliedToken }) => {
    if (approve && !autonomous) assertApprovalToken(suppliedToken, approvalToken);
    return client.request('POST', '/api/wallet/eoa/prepare', { approve, amountUsd });
  });

  register(server, 'apply_config', {
    title: autonomous ? 'Apply an autonomous strategy change' : 'Apply an approved strategy change',
    description: autonomous
      ? 'Saves real strategy configuration after validation. Requires the unchanged previewHash from preview_config. No separate approval token is required in autonomous mode.'
      : 'Saves real strategy configuration. First call preview_config and show the owner the exact diff. Requires the owner-provided approvalToken and the unchanged previewHash.',
    inputSchema: {
      patch: patchSchema,
      previewHash: z.string().length(64),
      approvalToken: autonomous ? z.string().min(1).optional() : z.string().min(1),
    },
    annotations: CONTROL,
  }, async ({ patch, previewHash, approvalToken: suppliedToken }) => {
    if (!autonomous) assertApprovalToken(suppliedToken, approvalToken);
    const preview = await buildPreview(client, patch);
    if (preview.previewHash !== previewHash) throw new Error('Configuration changed since preview; request a new preview and approval');
    assertPreview(preview);
    const saved = await client.request('POST', '/api/bot/config', patch);
    return { ok: true, sandbox, saved: saved.config, previewHash };
  });

  register(server, 'start_bot', {
    title: 'Start the real trading engine',
    description: autonomous
      ? 'Starts real Polymarket strategy execution after a fresh empty-patch configuration preview and readiness check. Requires previewHash; no separate approval token is required in autonomous mode. There is no arbitrary buy/sell tool.'
      : 'Starts real Polymarket strategy execution after a fresh configuration preview, readiness check, and owner approval. There is no arbitrary buy/sell tool. Requires approvalToken and a previewHash from preview_config with an empty patch.',
    inputSchema: {
      previewHash: z.string().length(64),
      approvalToken: autonomous ? z.string().min(1).optional() : z.string().min(1),
    },
    annotations: CONTROL,
  }, async ({ previewHash, approvalToken: suppliedToken }) => {
    if (!autonomous) assertApprovalToken(suppliedToken, approvalToken);
    const currentState = await client.request('GET', '/api/bot/state');
    if (currentState.botActive) return { ok: true, sandbox, alreadyActive: true, botActive: true };
    const preview = await buildPreview(client, {});
    const expected = hashPreview(preview.current, preview.proposed);
    if (expected !== previewHash) throw new Error('Configuration changed since preview; request a new empty-patch preview and approval');
    assertPreview(preview);
    const readiness = await client.request('POST', '/api/wallet/approve');
    if (readiness.ready !== true) throw new Error(readiness.note || readiness.error || 'Wallet is not ready to trade');
    const started = await client.request('POST', '/api/bot/start');
    return { ok: true, sandbox, botActive: started.botActive, previewHash };
  });

  register(server, 'stop_bot', {
    title: 'Stop new bot activity',
    description: 'Stops new strategy activity without requiring an approval token. This does not sell existing positions or guarantee immediate cancellation of already-submitted activity.',
    inputSchema: {},
    annotations: CONTROL,
  }, () => client.request('POST', '/api/bot/stop'));
}
