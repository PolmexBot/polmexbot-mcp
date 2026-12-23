import { z } from 'zod';

const STRATEGIES = ['constellation', 'aistrat', 'aces', 'custom'];

export function registerPrompts(server, { sandbox = false, autonomous = false } = {}) {
  server.registerPrompt(
    'paper_trade_demo',
    {
      title: 'Run a Zero-Risk Paper Trade Demo',
      description: 'Walks through a safe sandbox cycle: inspect server info, preview a conservative config, apply it, start the bot, inspect state, and stop.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'Run a step-by-step Polmexbot paper-trade walkthrough:',
              '1. Call get_server_info and confirm whether we are in sandbox mode.',
              '2. If NOT in sandbox mode, STOP immediately and tell me to enable POLMEXBOT_SANDBOX=true before running this demo.',
              '3. Call preview_config with { strategy: "constellation", initialBuy: 5, maxPerTrade: 5, dcaMode: "off", bankroll: 100, maxConcurrent: 1 }.',
              '4. Apply it using apply_config with the returned previewHash and approvalToken "SANDBOX-APPROVAL".',
              '5. Call preview_config with {} and then start_bot with the fresh previewHash and "SANDBOX-APPROVAL".',
              '6. Inspect get_bot_state and get_balance, then call stop_bot.',
              '7. Summarize what happened in a short table.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'safety_check',
    {
      title: 'Full Wallet & Engine Safety Audit',
      description: 'Checks balance, wallet pairing, restrictions, readiness, engine freshness, and open positions without making any changes.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'Perform a read-only safety audit of my Polmexbot account before making any trading changes:',
              '1. Call get_server_info, get_balance, get_bot_state, get_positions, and check_readiness.',
              '2. Check for: low pUSD collateral, un-wrapped USDC.e, missing approvals, proxy/key mismatch, account restrictions (R1/R2/R3), or stale engine state.',
              '3. Report a clear PASS / WARN / BLOCK verdict with the exact next step to fix any warning.',
              '4. Do NOT modify configuration or start/stop the bot.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'daily_status_report',
    {
      title: 'Daily Performance & Activity Report',
      description: 'Generates a concise summary of balance, win rate, P&L, open positions, recent trades, and notable log errors or skips.',
    },
    () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              'Generate a concise daily report for my Polmexbot account:',
              '1. Call get_balance, get_bot_state, get_positions, get_trades, and get_logs.',
              '2. Summarize: engine status (running vs halted vs stale), pUSD balance, open positions, recent win/loss count, net P&L, and win rate.',
              '3. Highlight any repeated errors or skipped signals from the logs with plain-English explanations.',
              '4. Keep the report scannable with bullet points.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'strategy_setup',
    {
      title: 'Preview a Conservative Strategy Setup',
      description: 'Builds and previews a validated strategy configuration using preview_config without applying changes until approved.',
      argsSchema: {
        strategy: z.enum(STRATEGIES).optional().describe('Strategy preset: constellation, aistrat, aces, or custom'),
        bankroll: z.string().optional().describe('Target bankroll in pUSD (e.g. "100" or "500")'),
      },
    },
    ({ strategy = 'constellation', bankroll = '100' } = {}) => {
      const bankrollNum = Math.max(10, Number(bankroll) || 100);
      const initialBuy = Math.max(5, Math.min(25, Math.floor(bankrollNum * 0.05)));
      const modeNote = sandbox
        ? 'Sandbox mode is active.'
        : autonomous
          ? 'Autonomous mode is active — confirm the diff with me before calling apply_config or start_bot.'
          : 'Show me the exact diff and ask for my approvalToken before calling apply_config or start_bot.';

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Prepare a conservative Polmexbot strategy setup using strategy="${strategy}" and bankroll=${bankrollNum} pUSD.`,
                `1. Call check_readiness and get_balance first.`,
                `2. Call preview_config with { strategy: "${strategy}", bankroll: ${bankrollNum}, initialBuy: ${initialBuy}, maxPerTrade: ${initialBuy}, maxConcurrent: ${bankrollNum >= 250 ? 3 : 1}, dcaMode: "off" }.`,
                '3. Present the exact diff, any warnings returned, and the previewHash.',
                `4. ${modeNote}`,
                '5. Do NOT start the bot until I explicitly confirm.',
              ].join('\n'),
            },
          },
        ],
      };
    },
  );
}
