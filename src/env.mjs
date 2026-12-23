export function readEnv(suffix, fallback = '') {
  const candidates = [
    process.env[`POLMEXBOT_${suffix}`],
    process.env[`POLMEXBOTEU_${suffix}`],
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
  const usesXyz = Object.keys(process.env).some(key => key.startsWith('POLMEXBOTXYZ_') && process.env[key]);
  if (usesXyz) return 'https://www.polmexbot.xyz';
  const usesPro = Object.keys(process.env).some(key => key.startsWith('POLMEXBOTPRO_') && process.env[key]);
  if (usesPro) return 'https://www.polmexbot.pro';
  return 'https://www.polmexbot.eu';
}
