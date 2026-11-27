const DEFAULT_CONFIG = {
  bankroll: 100,
  mode: 'aggressive',
  dcaMode: 'off',
  initialBuy: 5,
  dca1: 0,
  dca2: 0,
  dcaDrop: 0.09,
  maxPerTrade: 5,
  stopLoss: 0.20,
  entryLow: 0.35,
  entryHigh: 0.75,
  upThreshold: 0.015,
  downThreshold: 0.03,
  maxConcurrent: 2,
  minAgree: 4,
  laggardGap: 0.15,
  avoidLow: 0,
  avoidHigh: 0,
  skipHours: [],
  streakReversal: false,
  streakLength: 7,
  tradeUp: true,
  tradeDown: true,
  strategy: 'constellation',
};

export class SandboxClient {
  constructor({ baseUrl = 'https://www.polmexbot.xyz' } = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = 'sandbox-session';
    this.config = { ...DEFAULT_CONFIG };
    this.botActive = false;
    this.logs = [];
    this.startedAt = null;
    this.walletMode = 'polymarket';
    this.eoaApproved = false;
  }

  log(kind, msg) {
    this.logs.push({ ts: Date.now() / 1000, kind, level: kind === 'error' ? 'error' : 'ok', msg });
  }

  account() {
    return {
      id: 'sandbox',
      username: 'sandbox-agent',
      createdAt: '2026-01-01T00:00:00.000Z',
      wallet: {
        connected: true,
        address: '0x0000000000000000000000000000000000000001',
        proxy: this.walletMode === 'eoa' ? '0x0000000000000000000000000000000000000001' : '0x0000000000000000000000000000000000000002',
        walletMode: this.walletMode,
        pk: '***REDACTED***',
        botActive: this.botActive,
      },
      config: { ...this.config },
      stats: { trades: 0, wins: 0, losses: 0, pnl: 0, winRate: 0, today: 0 },
      trades: [],
    };
  }

  state() {
    const now = Date.now() / 1000;
    return {
      ok: true,
      sandbox: true,
      running: this.botActive,
      botActive: this.botActive,
      proxyRestricted: false,
      link: null,
      notice: null,
      state: {
        alive: this.botActive,
        updated_at: now,
        age_seconds: 0,
        stale: false,
        session_started_at: this.startedAt,
        bankroll: this.config.bankroll,
        open_positions: [],
        recent_trades: [],
        logs: [...this.logs],
        stats: { trades: 0, wins: 0, losses: 0, pnl: 0, win_rate: 0, today: 0 },
        trading_paused: false,
      },
      trades: [],
      stats: { trades: 0, wins: 0, losses: 0, pnl: 0, winRate: 0, today: 0 },
    };
  }

  async request(method, path, body) {
    if (method === 'POST' && path === '/api/wallet/derive-address') {
      return {
        ok: true,
        sandbox: true,
        eoa: this.account().wallet.address,
        address: this.account().wallet.proxy,
        kind: 'deposit',
        deployed: true,
      };
    }
    if (method === 'POST' && path === '/api/wallet/connect') {
      this.walletMode = body?.walletMode || 'polymarket';
      this.eoaApproved = false;
      return {
        ok: true,
        sandbox: true,
        token: 'sandbox-session',
        address: this.account().wallet.address,
        proxy: this.account().wallet.proxy,
        walletMode: this.walletMode,
        signatureType: this.walletMode === 'eoa' ? 0 : undefined,
        proxyRestricted: false,
        link: null,
        message: 'Sandbox wallet connected; no private key was retained.',
      };
    }
    if (method === 'GET' && path === '/api/me') return { ok: true, sandbox: true, user: this.account() };
    if (method === 'GET' && path === '/api/wallet/balance') {
      return {
        ok: true, sandbox: true, pusd: 100, usdce: 0, pol: 1, usdc: 100,
        deployed: true, walletMode: this.walletMode, signatureType: this.walletMode === 'eoa' ? 0 : undefined,
        positionsValue: 0, positionsCost: 0, bankroll: 100,
        proxyRestricted: false, link: null, restrict: null,
        warning: this.botActive ? null : {
          level: 'info', title: 'Sandbox bot is not running',
          detail: 'Preview the simulated configuration and start the in-memory engine.',
        },
      };
    }
    if (method === 'POST' && path === '/api/wallet/eoa/prepare') {
      if (this.walletMode !== 'eoa') return { ok: false, code: 'EOA_MODE_REQUIRED', error: 'Connect with walletMode=eoa first' };
      const amountUsd = body?.amountUsd || this.config.bankroll;
      if (body?.approve === true) {
        this.eoaApproved = true;
        this.log('approval', `Simulated ${amountUsd} pUSD approval; no transaction was sent`);
      }
      return {
        ok: true, sandbox: true, ready: this.eoaApproved, walletMode: 'eoa', signatureType: 0,
        eoa: this.account().wallet.address, pusd: 100, usdce: 0, pol: 1,
        allowance: this.eoaApproved ? amountUsd : 0, needsApproval: !this.eoaApproved,
        gasSufficient: true, code: this.eoaApproved ? null : 'PUSD_ALLOWANCE_REQUIRED',
        nextAction: this.eoaApproved ? 'check_readiness' : 'approve_eoa',
        approval: {
          token: '0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB',
          spender: '0xE111180000d2663C0091e4f400237545B87B996B',
          amountUsd, estimatedGas: 50000, estimatedPol: 0.001,
        },
        approvalSent: false,
        transaction: body?.approve === true ? { hash: 'sandbox-approval', status: 'simulated', amountUsd } : undefined,
      };
    }
    if (method === 'POST' && path === '/api/wallet/approve') {
      const eoaMode = this.walletMode === 'eoa';
      return {
        ok: true, sandbox: true, ready: eoaMode ? this.eoaApproved : true,
        deployed: true, walletMode: this.walletMode, signatureType: eoaMode ? 0 : undefined,
        code: eoaMode && !this.eoaApproved ? 'PUSD_ALLOWANCE_REQUIRED' : null,
        nextAction: eoaMode && !this.eoaApproved ? 'prepare_eoa_wallet' : undefined,
        pusd: 100, usdce: 0,
      };
    }
    if (method === 'GET' && path === '/api/bot/state') return this.state();
    if (method === 'GET' && path === '/api/trades') {
      return { ok: true, sandbox: true, trades: [], stats: this.account().stats };
    }
    if (method === 'GET' && path === '/api/logs') return { ok: true, sandbox: true, logs: [...this.logs] };
    if (method === 'GET' && path === '/api/prices') {
      return {
        ok: true, sandbox: true,
        prices: {
          btc: { usd: 100000, chg: 0, chg1h: 0 }, eth: { usd: 3500, chg: 0, chg1h: 0 },
          sol: { usd: 200, chg: 0, chg1h: 0 }, xrp: { usd: 2, chg: 0, chg1h: 0 },
          bnb: { usd: 900, chg: 0, chg1h: 0 },
        },
      };
    }
    if (method === 'POST' && (path === '/api/bot/config' || path === '/api/config')) {
      this.config = { ...this.config, ...body };
      this.log('config', `Sandbox configuration saved: ${JSON.stringify(body)}`);
      return { ok: true, sandbox: true, config: { ...this.config } };
    }
    if (method === 'POST' && path === '/api/bot/start') {
      this.botActive = true;
      this.startedAt = Date.now() / 1000;
      this.log('start', 'Sandbox engine started; no real orders can be placed');
      return { ok: true, sandbox: true, botActive: true };
    }
    if (method === 'POST' && path === '/api/bot/stop') {
      this.botActive = false;
      this.log('stop', 'Sandbox engine stopped');
      return { ok: true, sandbox: true, botActive: false };
    }
    throw new Error(`Sandbox route not implemented: ${method} ${path}`);
  }
}
