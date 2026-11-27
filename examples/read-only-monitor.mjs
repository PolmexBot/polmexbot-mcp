import { readEnv } from '../src/env.mjs';
import { call, connect, print } from './_client.mjs';

const sandbox = readEnv('SANDBOX') === 'true' || process.argv.includes('--sandbox');
const client = await connect(sandbox);
try {
  const tools = await client.listTools();
  print('Available tools', tools.tools.map(tool => ({
    name: tool.name,
    readOnly: tool.annotations?.readOnlyHint ?? false,
  })));
  print('Server info', await call(client, 'get_server_info'));
  print('Account', await call(client, 'get_account'));
  print('Balance', await call(client, 'get_balance'));
  print('Readiness', await call(client, 'check_readiness'));
  print('Engine state', await call(client, 'get_bot_state'));
  print('Trades', await call(client, 'get_trades'));
  print('Recent logs', await call(client, 'get_logs'));
} finally {
  await client.close();
}
