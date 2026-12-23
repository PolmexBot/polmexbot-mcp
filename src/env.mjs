export function readEnv(suffix, fallback = '') {
  const candidates = [
    process.env[`POLMEXBOT_${suffix}`],
    process.env[`POLMEXBOTEU_${suffix}`],
  ];
  for (const value of candidates) {
    if (value !== undefined && value !== '') return value;
  }
  return fallback;
}

export function defaultBaseUrl() {
  return readEnv('BASE_URL', 'https://www.polmexbot.eu');
}
