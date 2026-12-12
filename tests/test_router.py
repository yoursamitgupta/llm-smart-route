import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from llm_smart_route import SmartRouteEngine  # noqa: E402


class TestSmartRoutePython(unittest.TestCase):
    def test_sqlite_semantic_cache_and_routing(self) -> None:
        engine = SmartRouteEngine(db_path=":memory:")
        _, h1 = engine.handle_chat_completion(
            {"model": "auto", "messages": [{"role": "user", "content": "Format hello as JSON"}]}
        )
        self.assertEqual(h1["x-smart-route-tier"], "LOCAL_OLLAMA")

        _, h2 = engine.handle_chat_completion(
            {"model": "auto", "messages": [{"role": "user", "content": "Format hello as JSON!"}]}
        )
        self.assertEqual(h2["x-smart-route-tier"], "CACHE")

        _, h3 = engine.handle_chat_completion(
            {
                "model": "auto",
                "messages": [
                    {
                        "role": "user",
                        "content": "Architect a distributed Kubernetes cluster with security audit and deadlock prevention",
                    }
                ],
            }
        )
        self.assertEqual(h3["x-smart-route-tier"], "FRONTIER_API")


if __name__ == "__main__":
    unittest.main()
