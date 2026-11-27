export class PolmexbotApiError extends Error {
  constructor(message, { status = 0, payload = null } = {}) {
    super(message);
    this.name = 'PolmexbotApiError';
    this.status = status;
    this.payload = payload;
  }
}

export class PolmexbotClient {
  constructor({ baseUrl, token = '', timeoutMs = 15000, fetchImpl = fetch }) {
    if (!baseUrl) throw new Error('POLMEXBOT_BASE_URL is required');
    const url = new URL(baseUrl);
    const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
      throw new Error('POLMEXBOT_BASE_URL must use HTTPS outside localhost');
    }
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  async request(method, path, body, { auth = true } = {}) {
    if (auth && !this.token) {
      throw new PolmexbotApiError('Authenticate first with POLMEXBOT_TOKEN or the autonomous connect_wallet tool');
    }
    const headers = { Accept: 'application/json' };
    if (auth) headers.Authorization = `Bearer ${this.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await this.fetch(this.baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new PolmexbotApiError(`Polmexbot request failed: ${error.message}`);
    }
    const text = await response.text();
    let payload;
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      throw new PolmexbotApiError(`Polmexbot returned non-JSON content (HTTP ${response.status})`, {
        status: response.status,
      });
    }
    if (!response.ok) {
      throw new PolmexbotApiError(payload.error || `Polmexbot HTTP ${response.status}`, {
        status: response.status,
        payload,
      });
    }
    if (payload.ok === false) {
      throw new PolmexbotApiError(payload.error || 'Polmexbot rejected the request', {
        status: response.status,
        payload,
      });
    }
    return payload;
  }
}
