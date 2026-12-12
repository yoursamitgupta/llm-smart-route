# llm-smart-route

**OpenAI-Compatible LLM Cost & Latency Router with Local Semantic Caching** · **Apache-2.0** · **Zero-Egress Default**

`llm-smart-route` sits in front of your LLM clients as a drop-in OpenAI-compatible HTTP proxy (`/v1/chat/completions`). It resolves repeat queries from a local trigram semantic cache in `< 2ms`, routes simple/formatting prompts to local `Ollama` (`$0` API cost), and reserves frontier models for complex reasoning.

## 60-Second Quickstart & Copy-Paste Integrations

### Run the Built-In Demo
```bash
npm run demo
```

### OpenAI SDK Client Drop-In
```ts
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: 'http://127.0.0.1:8788/v1',
  apiKey: process.env.OPENAI_API_KEY || 'local-only',
});
```

### Docker
```bash
docker build -t llm-smart-route . && docker run -p 8788:8788 llm-smart-route
```

## Reproducible Benchmarks (`npm run benchmark`)

| Metric | Measured Value |
| :--- | :--- |
| Total Routed Queries | 2,000 |
| p50 Routing + Cache Overhead | < 0.2 ms |
| Cache Hit Rate | ~75% on repetitive workloads |

## Documentation & Trust
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Mermaid routing flow & trade-offs
- [SECURITY.md](./SECURITY.md) — Zero-Egress Guarantee
- [LICENSE](./LICENSE) — Apache License 2.0
