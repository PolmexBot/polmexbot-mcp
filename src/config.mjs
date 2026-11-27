import { createHash } from 'node:crypto';

const MODE_PRESETS = {
  selective: { upThreshold: 0.08, downThreshold: 0.14, entryLow: 0.42, entryHigh: 0.62, maxConcurrent: 2 },
  balanced: { upThreshold: 0.055, downThreshold: 0.10, entryLow: 0.38, entryHigh: 0.68, maxConcurrent: 3 },
  aggressive: { upThreshold: 0.015, downThreshold: 0.03, entryLow: 0.35, entryHigh: 0.75, maxConcurrent: 4 },
};

const DCA_PRESETS = {
  standard: { dca1: 3, dca2: 2.5, maxPerTrade: 10.5 },
  off: { dca1: 0, dca2: 0, maxPerTrade: 5 },
  capped: { dca1: 2, dca2: 0, maxPerTrade: 7 },
  confirm: { dca1: 3, dca2: 2.5, maxPerTrade: 10.5 },
};

const numberRules = {
  initialBuy: [1, 10000],
  maxPerTrade: [1, 100000],
  bankroll: [1, 10000000],
  entryLow: [0, 1],
  entryHigh: [0, 1],
  avoidLow: [0, 1],
  avoidHigh: [0, 1],
  upThreshold: [0, 1],
  downThreshold: [0, 1],
  laggardGap: [0, 1],
  dca1: [0, 100000],
  dca2: [0, 100000],
  dcaDrop: [0, 1],
  stopLoss: [0, 1],
};

const integerRules = {
  maxConcurrent: [1, 6],
  minAgree: [2, 6],
  streakLength: [2, 100],
};

const enums = {
  strategy: ['constellation', 'aistrat', 'aces', 'custom'],
  mode: Object.keys(MODE_PRESETS),
  dcaMode: Object.keys(DCA_PRESETS),
};

const booleans = new Set(['tradeUp', 'tradeDown', 'streakReversal']);
const assets = new Set(['btc', 'eth', 'sol', 'xrp', 'doge', 'bnb']);
const allowed = new Set([
  ...Object.keys(numberRules), ...Object.keys(integerRules), ...Object.keys(enums),
  ...booleans, 'assets', 'skipHours',
]);

function expandPresets(patch) {
  const expanded = { ...patch };
  if (MODE_PRESETS[patch.mode]) {
    for (const [key, value] of Object.entries(MODE_PRESETS[patch.mode])) {
      if (expanded[key] === undefined) expanded[key] = value;
    }
  }
  if (DCA_PRESETS[patch.dcaMode]) {
    for (const [key, value] of Object.entries(DCA_PRESETS[patch.dcaMode])) {
      if (expanded[key] === undefined) expanded[key] = value;
    }
  }
  return expanded;
}

function validatePatch(patch) {
  if (!patch || Array.isArray(patch) || typeof patch !== 'object') {
    return ['patch must be a JSON object'];
  }
  const errors = [];
  for (const [key, value] of Object.entries(patch)) {
    if (!allowed.has(key)) {
      errors.push(`unsupported configuration key: ${key}`);
      continue;
    }
    if (numberRules[key]) {
      const [min, max] = numberRules[key];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
        errors.push(`${key} must be a finite number from ${min} to ${max}`);
      }
    } else if (integerRules[key]) {
      const [min, max] = integerRules[key];
      if (!Number.isInteger(value) || value < min || value > max) {
        errors.push(`${key} must be an integer from ${min} to ${max}`);
      }
    } else if (enums[key] && !enums[key].includes(value)) {
      errors.push(`${key} must be one of: ${enums[key].join(', ')}`);
    } else if (booleans.has(key) && typeof value !== 'boolean') {
      errors.push(`${key} must be true or false`);
    }
  }
  if (patch.assets !== undefined) {
    if (!Array.isArray(patch.assets) || !patch.assets.length || patch.assets.length > 6
        || patch.assets.some(asset => typeof asset !== 'string' || !assets.has(asset.toLowerCase()))) {
      errors.push(`assets must contain 1-6 of: ${[...assets].join(', ')}`);
    } else if (new Set(patch.assets.map(asset => asset.toLowerCase())).size !== patch.assets.length) {
      errors.push('assets must not contain duplicates');
    }
  }
  if (patch.skipHours !== undefined) {
    if (!Array.isArray(patch.skipHours) || patch.skipHours.length > 24
        || patch.skipHours.some(hour => !Number.isInteger(hour) || hour < 0 || hour > 23)) {
      errors.push('skipHours must be an array of UTC integers from 0 to 23');
    } else if (new Set(patch.skipHours).size !== patch.skipHours.length) {
      errors.push('skipHours must not contain duplicates');
    }
  }
  return errors;
}

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function hashPreview(current, proposed) {
  return createHash('sha256').update(stable({ current, proposed })).digest('hex');
}

export async function buildPreview(client, patch) {
  const errors = validatePatch(patch);
  const expanded = expandPresets(patch);
  const account = await client.request('GET', '/api/me');
  const current = account.user.config || {};
  const proposed = { ...current, ...expanded };
  if (proposed.entryLow >= proposed.entryHigh) errors.push('entryLow must be below entryHigh');
  if (proposed.avoidLow > proposed.avoidHigh) errors.push('avoidLow must not exceed avoidHigh');
  if (proposed.maxPerTrade < proposed.initialBuy) errors.push('maxPerTrade must be at least initialBuy');
  if (proposed.bankroll < proposed.initialBuy) errors.push('bankroll must be at least initialBuy');
  const warnings = [];
  let balance = null;
  try {
    balance = await client.request('GET', '/api/wallet/balance');
    if (Number.isFinite(balance.pusd) && proposed.initialBuy > balance.pusd) {
      errors.push(`initialBuy $${proposed.initialBuy} exceeds available pUSD $${balance.pusd}`);
    }
    if (Number.isFinite(balance.bankroll) && proposed.bankroll > balance.bankroll) {
      warnings.push(`Configured bankroll $${proposed.bankroll} exceeds live cash plus open-position value $${balance.bankroll}`);
    }
  } catch (error) {
    warnings.push(`Affordability could not be verified: ${error.message}`);
  }
  if (proposed.maxConcurrent * proposed.initialBuy > proposed.bankroll) {
    warnings.push('maxConcurrent × initialBuy exceeds the configured bankroll');
  }
  const diff = {};
  for (const [key, value] of Object.entries(expanded)) {
    if (stable(current[key]) !== stable(value)) diff[key] = { from: current[key], to: value };
  }
  return {
    ok: true,
    valid: errors.length === 0,
    errors,
    warnings,
    current,
    proposed,
    diff,
    previewHash: hashPreview(current, proposed),
    balance: balance ? {
      pusd: balance.pusd,
      bankroll: balance.bankroll,
      deployed: balance.deployed,
    } : null,
  };
}

export function assertPreview(preview) {
  if (!preview.valid) throw new Error(`Invalid configuration: ${preview.errors.join('; ')}`);
}

export function assertApprovalToken(actual, expected) {
  if (!expected) throw new Error('POLMEXBOT_APPROVAL_TOKEN is not configured');
  if (typeof actual !== 'string' || actual.length !== expected.length || actual !== expected) {
    throw new Error('Invalid approval token; ask the account owner for it');
  }
}
