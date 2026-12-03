export function createApiClient({ url = process.env.SARA_API_URL, token = process.env.SARA_API_TOKEN, signal } = {}) {
  if (!url || !token) throw new Error('Set SARA_API_URL and SARA_API_TOKEN.');
  const base = new URL(url);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) throw new Error('Invalid API URL.');
  return async (path, options = {}) => {
    const response = await fetch(new URL(path, base), {
      ...options, signal, redirect: 'error',
      headers: { Authorization: `Bearer ${token}`, ...options.headers },
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(`HTTP ${response.status} ${payload?.error?.code ?? ''} ${payload?.error?.message ?? ''}`.trim());
    }
    return response;
  };
}
