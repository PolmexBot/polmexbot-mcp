import { readEnv } from '../src/env.mjs';
import { call, connect, print } from './_client.mjs';

const sandbox = readEnv('SANDBOX') === 'true' || process.argv.includes('--sandbox');
const execute = sandbox || process.argv.includes('--execute');
const keepRunning = process.argv.includes('--keep-running');
const eoaMode = process.argv.includes('--eoa');
const privateKey = sandbox ? `0x${'11'.repeat(32)}` : readEnv('PRIVATE_KEY');
if (!privateKey) throw new Error('Set POLMEXBOT_PRIVATE_KEY in the environment; never pass it as a command-line argument');

const client = await connect(sandbox, { autonomous: true });
try {
  print('Wallet connection', await call(client, 'connect_wallet', {
    privateKey,
    ...(eoaMode ? { walletMode: 'eoa' } : {}),
  }));
  if (eoaMode) {
    print('EOA preparation', await call(client, 'prepare_eoa_wallet', { approve: execute }));
  }
  print('Balance', await call(client, 'get_balance'));
  print('Readiness', await call(client, 'check_readiness'));

  const patch = {
    strategy: 'constellation',
    initialBuy: 5,
    maxPerTrade: 5,
    dcaMode: 'off',
    bankroll: 100,
    maxConcurrent: 1,
  };
  const preview = await call(client, 'preview_config', { patch });
  print('Proposed configuration diff', {
    valid: preview.valid,
    errors: preview.errors,
    warnings: preview.warnings,
    diff: preview.diff,
    previewHash: preview.previewHash,
  });
  if (!preview.valid) throw new Error('Refusing to continue with an invalid configuration');

  if (!execute) {
    console.log('\nWallet connected and configuration previewed. Add --execute to apply the configuration and start real trading.');
  } else {
    print('Applied configuration', await call(client, 'apply_config', {
      patch,
      previewHash: preview.previewHash,
    }));
    const startPreview = await call(client, 'preview_config', { patch: {} });
    print('Start engine', await call(client, 'start_bot', {
      previewHash: startPreview.previewHash,
    }));
    print('Running state', await call(client, 'get_bot_state'));
    print('Logs', await call(client, 'get_logs'));
    if (!keepRunning) {
      print('Safety stop', await call(client, 'stop_bot'));
      print('Stopped state', await call(client, 'get_bot_state'));
    }
  }
} finally {
  await client.close();
}
