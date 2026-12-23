import assert from 'node:assert/strict';
import test from 'node:test';
import { call, connect } from '../examples/_client.mjs';

test('sandbox supervised preview -> approve -> start -> stop loop', async () => {
  const client = await connect(true);
  try {
    const { tools } = await client.listTools();
    const names = tools.map(t => t.name);
    assert.ok(names.includes('get_server_info'));
    assert.ok(names.includes('preview_config'));
    assert.ok(names.includes('apply_config'));
    assert.ok(names.includes('start_bot'));
    assert.ok(names.includes('stop_bot'));

    const info = await call(client, 'get_server_info');
    assert.equal(info.ok, true);
    assert.equal(info.sandbox, true);
    assert.equal(info.repository, 'https://github.com/PolmexBot/polmexbot-mcp');

    const patch = { strategy: 'constellation', initialBuy: 5, maxPerTrade: 5, dcaMode: 'off', bankroll: 100, maxConcurrent: 1 };
    const preview = await call(client, 'preview_config', { patch });
    assert.equal(preview.valid, true);
    assert.equal(preview.previewHash.length, 64);

    const applied = await call(client, 'apply_config', {
      patch,
      previewHash: preview.previewHash,
      approvalToken: 'SANDBOX-APPROVAL',
    });
    assert.equal(applied.ok, true);

    const startPreview = await call(client, 'preview_config', { patch: {} });
    const started = await call(client, 'start_bot', {
      previewHash: startPreview.previewHash,
      approvalToken: 'SANDBOX-APPROVAL',
    });
    assert.equal(started.botActive, true);

    const stopped = await call(client, 'stop_bot');
    assert.equal(stopped.botActive, false);
  } finally {
    await client.close();
  }
});

test('sandbox autonomous direct-EOA connect -> prepare -> start -> stop loop', async () => {
  const client = await connect(true, { autonomous: true });
  try {
    const connected = await call(client, 'connect_wallet', {
      privateKey: `0x${'11'.repeat(32)}`,
      walletMode: 'eoa',
    });
    assert.equal(connected.connected, true);
    assert.equal(connected.walletMode, 'eoa');

    const before = await call(client, 'prepare_eoa_wallet', { approve: false });
    assert.equal(before.needsApproval, true);

    const after = await call(client, 'prepare_eoa_wallet', { approve: true });
    assert.equal(after.ready, true);

    const ready = await call(client, 'check_readiness');
    assert.equal(ready.ready, true);

    const startPreview = await call(client, 'preview_config', { patch: {} });
    const started = await call(client, 'start_bot', { previewHash: startPreview.previewHash });
    assert.equal(started.botActive, true);

    const stopped = await call(client, 'stop_bot');
    assert.equal(stopped.botActive, false);
  } finally {
    await client.close();
  }
});

test('sandbox registers built-in MCP prompts', async () => {
  const client = await connect(true);
  try {
    const { prompts } = await client.listPrompts();
    const names = prompts.map(p => p.name);
    for (const expected of ['paper_trade_demo', 'safety_check', 'daily_status_report', 'strategy_setup']) {
      assert.ok(names.includes(expected), `missing prompt ${expected}`);
    }

    const demo = await client.getPrompt({ name: 'paper_trade_demo' });
    assert.equal(demo.messages.length, 1);
    assert.match(demo.messages[0].content.text, /SANDBOX-APPROVAL/);

    const setup = await client.getPrompt({
      name: 'strategy_setup',
      arguments: { strategy: 'aistrat', bankroll: '500' },
    });
    assert.equal(setup.messages.length, 1);
    assert.match(setup.messages[0].content.text, /aistrat/);
    assert.match(setup.messages[0].content.text, /500/);
  } finally {
    await client.close();
  }
});
