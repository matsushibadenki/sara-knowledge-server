import assert from 'node:assert/strict';

export function ollamaClient(endpoint, model) {
  const url = new URL(endpoint);
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'Use a local Ollama endpoint');
  return {
    async call(path, body) {
      const response = await fetch(new URL(path, url), {
        ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(120_000),
      });
      assert(response.ok, `Ollama returned HTTP ${response.status}`);
      return response.json();
    },
    async identify() {
      const { models } = await this.call('/api/tags');
      const id = models.find(({ name }) => name === model)?.digest;
      assert.match(id ?? '', /^[0-9a-f]{64}$/, `Model digest unavailable: ${model}`);
      return id;
    },
  };
}
