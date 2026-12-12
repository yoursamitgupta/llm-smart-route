import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from llm_smart_route import SmartRouteEngine  # noqa: E402


def main() -> None:
    engine = SmartRouteEngine(db_path=":memory:")
    prompts = [
        "Format these tags as JSON: alpha, beta",
        "Format these tags as JSON: alpha, beta!",
        "Architect a distributed Kubernetes MCP gateway with zero-trust network egress",
    ]
    latencies_ms = []
    for _ in range(400):
        for p in prompts:
            t0 = time.perf_counter()
            engine.handle_chat_completion({"model": "auto", "messages": [{"role": "user", "content": p}]})
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)

    latencies_ms.sort()
    p50 = latencies_ms[int(len(latencies_ms) * 0.50)]
    p95 = latencies_ms[int(len(latencies_ms) * 0.95)]
    print("| Metric | Measured Value (Python + SQLite Router) |")
    print("| :--- | :--- |")
    print(f"| Total Routed Queries | {len(latencies_ms)} |")
    print(f"| Cache Hits | {engine.metrics['cache_hits']} |")
    print(f"| p50 Latency | {p50:.3f} ms |")
    print(f"| p95 Latency | {p95:.3f} ms |")


if __name__ == "__main__":
    main()
