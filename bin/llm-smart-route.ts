#!/usr/bin/env node
import { createSmartRouteServer, selectModelRoute, SemanticCache } from '../src/index.ts';

const args = process.argv.slice(2);
const cmd = args[0] ?? 'help';

function runDemo() {
  console.log('\n=== llm-smart-route 60-Second Aha! Demo ===\n');
  const cache = new SemanticCache({ similarityThreshold: 0.82 });
  const prompts = [
    'Format this user list into clean JSON: Alice, Bob',
    'Format this user list into clean JSON: Alice, Bob.',
    'Architect a distributed Kubernetes MCP gateway with zero-trust network egress and deadlock prevention',
  ];

  for (const p of prompts) {
    const start = performance.now();
    const hit = cache.lookup(p);
    if (hit.hit) {
      const ms = (performance.now() - start).toFixed(3);
      console.log(`[CACHE HIT] sim=${hit.similarity} latency=${ms}ms cost=$0.0000`);
      console.log(`  Prompt: "${p}"\n`);
      continue;
    }
    const route = selectModelRoute(p);
    cache.set(p, { ok: true }, route.targetModel, route.baselineFrontierCostUsd);
    const ms = (performance.now() - start).toFixed(3);
    console.log(`[${route.tier}] model=${route.targetModel} complexity=${route.complexityScore} latency=${ms}ms estCost=$${route.estimatedCostUsd}`);
    console.log(`  Prompt: "${p}"\n`);
  }
}

if (cmd === 'demo') {
  runDemo();
} else if (cmd === 'serve') {
  const portIdx = args.indexOf('--port');
  const port = portIdx !== -1 ? Number(args[portIdx + 1]) : 8788;
  const { server } = createSmartRouteServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`llm-smart-route OpenAI-compatible proxy listening on http://127.0.0.1:${port}`);
  });
} else {
  console.log(`llm-smart-route — OpenAI-Compatible Cost & Latency Router

Commands:
  demo                  Simulate semantic cache hits + Ollama vs frontier routing
  serve [--port 8788]   Start OpenAI-compatible /v1/chat/completions HTTP proxy
`);
}
