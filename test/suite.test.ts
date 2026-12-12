import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSmartRouteServer, selectModelRoute, SemanticCache } from '../src/index.ts';

describe('llm-smart-route', () => {
  it('hits semantic cache for exact and near-identical prompts', () => {
    const cache = new SemanticCache({ similarityThreshold: 0.85 });
    cache.set('Summarize this text into JSON', { text: '{}' }, 'ollama/llama3.2', 0.003);

    const exact = cache.lookup('Summarize this text into JSON');
    assert.equal(exact.hit, true);
    assert.equal(exact.similarity, 1);

    const near = cache.lookup('Summarize this text into JSON!');
    assert.equal(near.hit, true);
    assert.ok(near.similarity >= 0.85);
  });

  it('routes simple formatting to LOCAL_OLLAMA and complex architecture to FRONTIER_API', () => {
    const simple = selectModelRoute('Format this list into JSON: a, b, c');
    assert.equal(simple.tier, 'LOCAL_OLLAMA');
    assert.equal(simple.estimatedCostUsd, 0);

    const complex = selectModelRoute(
      'Architect a distributed Kubernetes cluster with security audit and deadlock prevention across multi-region SQL shards',
    );
    assert.equal(complex.tier, 'FRONTIER_API');
    assert.ok(complex.complexityScore >= 0.55);
  });

  it('serves OpenAI-compatible /v1/chat/completions and tracks cache/metrics', async () => {
    const { server } = createSmartRouteServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const res1 = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'auto', messages: [{ role: 'user', content: 'Format hello as JSON' }] }),
      });
      assert.equal(res1.status, 200);
      assert.equal(res1.headers.get('x-smart-route-tier'), 'LOCAL_OLLAMA');

      const res2 = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'auto', messages: [{ role: 'user', content: 'Format hello as JSON' }] }),
      });
      assert.equal(res2.status, 200);
      assert.equal(res2.headers.get('x-smart-route-tier'), 'CACHE');

      const metricsRes = await fetch(`http://127.0.0.1:${port}/metrics`);
      const metrics = (await metricsRes.json()) as { totalRequests: number; cacheHits: number };
      assert.equal(metrics.totalRequests, 2);
      assert.equal(metrics.cacheHits, 1);
    } finally {
      server.close();
    }
  });
});
