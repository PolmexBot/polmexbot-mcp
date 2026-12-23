---
name: polmexbot-mcp
description: Operate and monitor Polmexbot (https://www.polmexbot.eu) automated Polymarket 5-minute crypto trading strategies safely via MCP (sandbox, read-only, supervised, or autonomous).
---

# Polmexbot MCP Skill

Use this skill when a user wants to test, audit, configure, monitor, or control **Polmexbot** (`https://www.polmexbot.eu`) — an automated Polymarket trading engine for 5-minute crypto up/down rounds (**BTC, ETH, SOL, XRP, DOGE, BNB**).

## Quick Install

```json
{
  "mcpServers": {
    "polmexbot": {
      "command": "npx",
      "args": ["-y", "github:PolmexBot/polmexbot-mcp"],
      "env": {
        "POLMEXBOT_SANDBOX": "true"
      }
    }
  }
}
```

## Golden Safety Rules

1. **Start read-only or in sandbox.** Always call `get_server_info`, `get_balance`, `get_bot_state`, and `check_readiness` before proposing any change.
2. **Never ask for or print private keys or bearer tokens.** In supervised mode, the human supplies only a bearer token and an `approvalToken`.
3. **Always preview before writing.** Call `preview_config`, show the exact diff and warnings, and pass the unchanged `previewHash` to `apply_config` or `start_bot`.
4. **No arbitrary order placement.** Polmexbot runs validated risk-managed strategies (`constellation`, `aistrat`, `aces`, `custom`) — never claim to place standalone buy/sell orders.
5. **Be honest about `stop_bot` and stale state.** `stop_bot` halts *new* entries; existing open 5-minute positions drain until resolution. An empty `open_positions` array does not guarantee flatness if engine state is stale.

## Built-In Workflows

- **`paper_trade_demo`** — Safe zero-network sandbox walkthrough (100 simulated `pUSD`).
- **`safety_check`** — Read-only wallet, approval, restriction, and engine freshness audit.
- **`daily_status_report`** — Concise balance, win rate, P&L, open positions, and log summary.
- **`strategy_setup`** — Previews a conservative strategy patch scaled to the user's bankroll.

## Links

- Site & Dashboard: https://www.polmexbot.eu
- MCP Documentation: https://www.polmexbot.eu/agents/mcp
- OpenAPI 3.1: https://www.polmexbot.eu/openapi.json
- `llms.txt`: https://www.polmexbot.eu/llms.txt
- GitHub Repository: https://github.com/PolmexBot/polmexbot-mcp
