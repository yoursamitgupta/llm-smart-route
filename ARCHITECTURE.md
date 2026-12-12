# Architecture — `llm-smart-route`

## System Overview

```mermaid
flowchart LR
    A[OpenAI SDK Client] -->|POST /v1/chat/completions| B[llm-smart-route Proxy]
    B --> C{Local Semantic Cache<br/>Cosine >= 0.85}
    C -->|Cache Hit < 2ms| D[Return Cached Response<br/>$0.00 Cost]
    C -->|Cache Miss| E[Complexity Classifier<br/>Tokens · Code · Reasoning]
    E -->|Simple / Formatting| F[Local Ollama / Lightweight Model]
    E -->|Complex Reasoning| G[Frontier API<br/>Claude / GPT-4o]
    F --> H[Update Cache + Cost/Latency Telemetry]
    G --> H
```

## Deterministic vs. Probabilistic Trade-Offs
- **Local trigram cosine cache:** Avoids paying for a cloud embedding API just to check cache similarity, keeping cache lookup under `2ms`.
- **Rule-based complexity router:** Classifies prompt length, code blocks, multi-step reasoning markers, and JSON-formatting intent deterministically before selecting a tier.
- **Failure Mode:** If local Ollama is unreachable and a frontier fallback is configured, the router can escalate cleanly; in offline/demo mode it returns deterministic local telemetry without crashing.
