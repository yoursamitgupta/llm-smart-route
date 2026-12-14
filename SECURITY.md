# Security Policy & Zero-Egress Guarantee

## Zero-Egress Guarantee
`llm-smart-route` runs **100% locally or inside your VPC**:
- **Local semantic cache:** Prompt embeddings/trigram vectors and cached completions are stored strictly in-memory or on local disk—never sent to an external cache service.
- **Explicit upstream control:** Simple/formatting prompts can be routed to local `Ollama` (`127.0.0.1:11434`) with zero internet egress; frontier API calls occur only when you configure an upstream provider key.
- **Zero hidden telemetry:** No usage data leaves your environment.

## Reporting a Vulnerability
Please report security issues privately to **32707843+yoursamitgupta@users.noreply.github.com**.
