export function readEnv(suffix, fallback = '') {
  const candidates = [
    process.env[`POLMEXBOT_${suffix}`],
    process.env[`POLMEXBOTXYZ_${suffix}`],
    process.env[`POLMEXBOTPRO_${suffix}`],
  ];
  for (const value of candidates) {
    if (value !== undefined && value !== '') return value;
  }
  return fallback;
}

export function defaultBaseUrl() {
  const explicit = readEnv('BASE_URL');
  if (explicit) return explicit;
  const usesPro = Object.keys(process.env).some(key => key.startsWith('POLMEXBOTPRO_') && process.env[key]);
  return usesPro ? 'https://www.polmexbot.pro' : 'https://www.polmexbot.xyz';
}
