# llm-smart-route

**OpenAI-Compatible LLM Cost & Latency Router with Local Semantic Caching** · **Apache-2.0** · **Zero-Egress Default**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Node >=22](https://img.shields.io/badge/node-%3E%3D22-green.svg)](./package.json)

Stop paying frontier-model prices to format JSON, answer the same prompt twice, or watch your token bill climb because someone asked GPT-4o to fix a trailing comma.

## The Problem

Most LLM apps treat every prompt like a PhD thesis defense. Your client sends `"Format this user list into clean JSON: Alice, Bob."` to the same frontier endpoint you use for distributed-systems architecture—paying full freight and 1–3 seconds of network latency for work a local model or a cache hit should handle in milliseconds.

Worse, off-the-shelf "semantic caches" often call a cloud embedding API just to check whether they should avoid calling a cloud API. That's a tax on avoiding a tax.

`llm-smart-route` sits in front of your existing OpenAI SDK clients as a drop-in `/v1/chat/completions` proxy:
- **Repeat or near-duplicate prompt?** Served from a local trigram cosine cache in `< 2ms` (`$0.00`).
- **Simple formatting / lightweight prompt?** Routed to local `Ollama` (`$0.00` API cost).
- **Complex multi-step reasoning or code architecture?** Escalated to your configured frontier model.

## Benchmarks (`npm run benchmark`)

Reproducible locally with `npm run benchmark`:

| Metric | Measured Value |
| :--- | :--- |
| Total Routed Queries | 2,000 |
| p50 Routing + Cache Overhead | `< 0.2 ms` |
| Cache Hit Rate | ~75% on repetitive workloads |

## 60-Second Quickstart

### 1. Run the Built-In Demo (Zero API Keys Required)

```bash
git clone https://github.com/yoursamitgupta/llm-smart-route.git
cd llm-smart-route
npm run demo
```

The demo runs three prompts through the local semantic cache and complexity router, showing a sub-millisecond cache hit on a near-duplicate prompt and tier-based routing between local Ollama and frontier models.

### 2. Start the OpenAI-Compatible Proxy

```bash
node bin/llm-smart-route.ts serve --port 8788
```

Or run via Docker:

```bash
docker build -t llm-smart-route . && docker run -p 8788:8788 llm-smart-route
```

### 3. Point Any OpenAI SDK Client at It

Change one line (`baseURL`)—no proprietary SDKs or vendor lock-in:

```ts
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: 'http://127.0.0.1:8788/v1',
  apiKey: process.env.OPENAI_API_KEY || 'local-only',
});
```

## How It Works

1. **Local Trigram Semantic Cache (`< 2ms`):** Computes character trigram cosine similarity in-process (no external embedding calls) and returns cached completions immediately on hit.
2. **Deterministic Complexity Router:** Scores prompt length, code blocks, multi-step reasoning markers, and formatting intent to decide between local `Ollama` and frontier escalation.
3. **Graceful Local-First Fallback:** Runs zero-egress by default; when Ollama is unreachable and a frontier fallback is configured, it escalates cleanly without crashing your client.

## CLI Reference

```text
llm-smart-route demo                  Simulate semantic cache hits + Ollama vs frontier routing
llm-smart-route serve [--port 8788]   Start OpenAI-compatible /v1/chat/completions HTTP proxy
```

## Documentation & Trust

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Mermaid routing flow & deterministic vs. probabilistic trade-offs
- [SECURITY.md](./SECURITY.md) — Zero-Egress guarantee & vulnerability reporting
- [CONTRIBUTING.md](./CONTRIBUTING.md) — How to contribute
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) — Community standards
- [LICENSE](./LICENSE) — Apache License 2.0
