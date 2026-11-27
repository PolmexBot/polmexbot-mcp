import { readEnv } from '../src/env.mjs';
import { call, connect, print } from './_client.mjs';

const sandbox = readEnv('SANDBOX') === 'true' || process.argv.includes('--sandbox');
const approve = process.argv.includes('--approve');
const keepRunning = process.argv.includes('--keep-running');
const client = await connect(sandbox);

try {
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

  if (approve) {
    const approvalToken = sandbox
      ? (readEnv('APPROVAL_TOKEN') || 'SANDBOX-APPROVAL')
      : readEnv('APPROVAL_TOKEN');
    if (!approvalToken) throw new Error('Set POLMEXBOT_APPROVAL_TOKEN after reviewing the diff');
    print('Approved configuration', await call(client, 'apply_config', {
      patch,
      previewHash: preview.previewHash,
      approvalToken,
    }));
    const startPreview = await call(client, 'preview_config', { patch: {} });
    print('Start engine', await call(client, 'start_bot', {
      previewHash: startPreview.previewHash,
      approvalToken,
    }));
    print('Running state', await call(client, 'get_bot_state'));
    print('Logs', await call(client, 'get_logs'));
    if (!keepRunning) {
      print('Safety stop', await call(client, 'stop_bot'));
      print('Stopped state', await call(client, 'get_bot_state'));
    }
  } else {
    console.log('\nRead-only preview complete. No settings changed and the engine was not started.');
    console.log('After human review, add --approve to run the control loop; it stops immediately unless --keep-running is supplied.');
  }
} finally {
  await client.close();
}
