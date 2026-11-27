import { readEnv } from '../src/env.mjs';
import { call, connect } from './_client.mjs';

const sandbox = readEnv('SANDBOX') === 'true' || process.argv.includes('--sandbox');
const webhook = process.env.ALERT_WEBHOOK_URL || '';
const intervalMs = Math.max(10000, Number(process.env.ALERT_INTERVAL_MS || 30000));
const iterations = Math.max(1, Number(process.env.ALERT_ITERATIONS || 1));
const client = await connect(sandbox);
let previous = '';

try {
  for (let iteration = 0; iteration < iterations; iteration++) {
    const state = await call(client, 'get_bot_state');
    const logs = await call(client, 'get_logs');
    const latest = logs.logs?.at(-1);
    const signature = JSON.stringify({
      botActive: state.botActive,
      running: state.running,
      latest,
    });
    if (signature !== previous) {
      const alert = {
        source: 'polmexbot-agent',
        observedAt: new Date().toISOString(),
        botActive: state.botActive,
        running: state.running,
        openPositions: state.state?.open_positions?.length || 0,
        latestLog: latest || null,
      };
      console.log(JSON.stringify(alert, null, 2));
      if (webhook) {
        const response = await fetch(webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(alert),
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error(`Alert webhook returned HTTP ${response.status}`);
      }
      previous = signature;
    }
    if (iteration + 1 < iterations) await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
} finally {
  await client.close();
}
