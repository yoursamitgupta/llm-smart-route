import { selectModelRoute, SemanticCache } from '../src/index.ts';

const cache = new SemanticCache();
const latencies: number[] = [];
const prompts = [
  'Format these tags as JSON: alpha, beta, gamma',
  'Format these tags as JSON: alpha, beta, gamma!',
  'Summarize this short status update into two bullets',
  'Architect a distributed consensus protocol with Byzantine fault tolerance and security audit',
];

let frontierBaseline = 0;
let routedCost = 0;

for (let i = 0; i < 500; i++) {
  for (const p of prompts) {
    const start = performance.now();
    const hit = cache.lookup(p);
    const route = selectModelRoute(p);
    frontierBaseline += route.baselineFrontierCostUsd;
    if (!hit.hit) {
      cache.set(p, { ok: true }, route.targetModel, route.baselineFrontierCostUsd);
      routedCost += route.estimatedCostUsd;
    }
    latencies.push(performance.now() - start);
  }
}

latencies.sort((a, b) => a - b);
const p50 = latencies[Math.floor(latencies.length * 0.5)].toFixed(3);
const p99 = latencies[Math.floor(latencies.length * 0.99)].toFixed(3);
const costCutPct = (((frontierBaseline - routedCost) / frontierBaseline) * 100).toFixed(1);
const rssMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);

console.log('| Metric | Measured Value |');
console.log('| :--- | :--- |');
console.log(`| Total Routed Queries | ${latencies.length} |`);
console.log(`| p50 Routing + Cache Overhead | ${p50} ms |`);
console.log(`| p99 Routing + Cache Overhead | ${p99} ms |`);
console.log(`| Cache Hit Rate | ${((cache.hits / latencies.length) * 100).toFixed(1)}% |`);
console.log(`| Simulated Cost Reduction | ${costCutPct}% |`);
console.log(`| Memory Footprint (RSS) | ${rssMb} MB |`);
