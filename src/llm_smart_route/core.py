"""SQLite exact + trigram semantic cache and complexity router for llm-smart-route."""

from __future__ import annotations

import json
import math
import re
import sqlite3
import time
from collections import Counter
from typing import Any, Dict, Optional, Tuple


_COMPLEX_RE = re.compile(
    r"\b(architect|distributed|prove|theorem|trade-?off|security audit|refactor|kubernetes|deadlock|race condition|algorithm)\b",
    re.IGNORECASE,
)
_SIMPLE_RE = re.compile(
    r"\b(format|summarize|translate|json|csv|extract|classify|bullet|hello)\b",
    re.IGNORECASE,
)


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def _trigrams(text: str) -> Counter[str]:
    padded = f" {text} "
    return Counter(padded[i : i + 3] for i in range(max(0, len(padded) - 2)))


def _cosine(a: Counter[str], b: Counter[str]) -> float:
    if not a or not b:
        return 0.0
    dot = sum(v * b[k] for k, v in a.items() if k in b)
    na = math.sqrt(sum(v * v for v in a.values()))
    nb = math.sqrt(sum(v * v for v in b.values()))
    return dot / (na * nb) if na and nb else 0.0


class SQLiteSemanticCache:
    """Persistent SQLite exact + semantic trigram cache."""

    def __init__(self, db_path: str = ":memory:", similarity_threshold: float = 0.85) -> None:
        self.conn = sqlite3.connect(db_path, check_same_thread=False)
        self.similarity_threshold = similarity_threshold
        self.hits = 0
        self.misses = 0
        self.conn.execute(
            """
            CREATE TABLE IF NOT EXISTS cache_entries (
                norm_prompt TEXT PRIMARY KEY,
                trigrams_json TEXT NOT NULL,
                response_json TEXT NOT NULL,
                model TEXT NOT NULL,
                saved_cost_usd REAL NOT NULL,
                created_at REAL NOT NULL
            )
            """
        )
        self.conn.commit()

    def lookup(self, prompt: str) -> Tuple[bool, float, Optional[Dict[str, Any]]]:
        norm = _normalize(prompt)
        row = self.conn.execute(
            "SELECT response_json, model, saved_cost_usd FROM cache_entries WHERE norm_prompt = ?",
            (norm,),
        ).fetchone()
        if row:
            self.hits += 1
            return True, 1.0, {"response": json.loads(row[0]), "model": row[1], "saved_cost_usd": row[2]}

        q_vec = _trigrams(norm)
        best_sim = 0.0
        best_payload: Optional[Dict[str, Any]] = None
        for tri_json, resp_json, model, saved_cost in self.conn.execute(
            "SELECT trigrams_json, response_json, model, saved_cost_usd FROM cache_entries ORDER BY created_at DESC LIMIT 200"
        ):
            sim = _cosine(q_vec, Counter(json.loads(tri_json)))
            if sim > best_sim:
                best_sim = sim
                best_payload = {"response": json.loads(resp_json), "model": model, "saved_cost_usd": saved_cost}

        if best_payload and best_sim >= self.similarity_threshold:
            self.hits += 1
            return True, round(best_sim, 4), best_payload

        self.misses += 1
        return False, round(best_sim, 4), None

    def set(self, prompt: str, response: Dict[str, Any], model: str, saved_cost_usd: float) -> None:
        norm = _normalize(prompt)
        tri = json.dumps(dict(_trigrams(norm)))
        self.conn.execute(
            """
            INSERT OR REPLACE INTO cache_entries
            (norm_prompt, trigrams_json, response_json, model, saved_cost_usd, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (norm, tri, json.dumps(response), model, saved_cost_usd, time.time()),
        )
        self.conn.commit()


def classify_and_route(prompt: str, requested_model: str = "auto") -> Dict[str, Any]:
    tokens_approx = max(1, math.ceil(len(prompt) / 4))
    complexity = 0.25
    if tokens_approx > 250:
        complexity += 0.35
    elif tokens_approx > 80:
        complexity += 0.15
    if _COMPLEX_RE.search(prompt):
        complexity += 0.40
    if "```" in prompt:
        complexity += 0.25
    if _SIMPLE_RE.search(prompt) and not _COMPLEX_RE.search(prompt):
        complexity -= 0.15
    complexity = round(min(max(complexity, 0.05), 1.0), 3)

    baseline_cost = round(((tokens_approx + 150) / 1000.0) * 0.015, 6)
    if complexity < 0.55:
        target = requested_model if requested_model.startswith("ollama/") else "ollama/llama3.2"
        return {
            "tier": "LOCAL_OLLAMA",
            "target_model": target,
            "complexity_score": complexity,
            "estimated_cost_usd": 0.0,
            "baseline_frontier_cost_usd": baseline_cost,
        }
    return {
        "tier": "FRONTIER_API",
        "target_model": requested_model if requested_model != "auto" else "gpt-4o",
        "complexity_score": complexity,
        "estimated_cost_usd": baseline_cost,
        "baseline_frontier_cost_usd": baseline_cost,
    }


class SmartRouteEngine:
    def __init__(self, db_path: str = ":memory:") -> None:
        self.cache = SQLiteSemanticCache(db_path=db_path)
        self.metrics: Dict[str, Any] = {
            "total_requests": 0,
            "cache_hits": 0,
            "local_routed": 0,
            "frontier_routed": 0,
            "estimated_savings_usd": 0.0,
        }

    def handle_chat_completion(self, payload: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, str]]:
        t0 = time.perf_counter()
        messages = payload.get("messages", [])
        prompt_text = "\n".join(f"{m.get('role', 'user')}: {m.get('content', '')}" for m in messages)
        self.metrics["total_requests"] += 1

        hit, sim, entry = self.cache.lookup(prompt_text)
        if hit and entry:
            self.metrics["cache_hits"] += 1
            self.metrics["estimated_savings_usd"] = round(
                self.metrics["estimated_savings_usd"] + float(entry["saved_cost_usd"]), 6
            )
            lat = round((time.perf_counter() - t0) * 1000.0, 2)
            return entry["response"], {
                "x-smart-route-tier": "CACHE",
                "x-smart-route-similarity": str(sim),
                "x-smart-route-latency-ms": str(lat),
            }

        route = classify_and_route(prompt_text, str(payload.get("model", "auto")))
        if route["tier"] == "LOCAL_OLLAMA":
            self.metrics["local_routed"] += 1
            self.metrics["estimated_savings_usd"] = round(
                self.metrics["estimated_savings_usd"] + float(route["baseline_frontier_cost_usd"]), 6
            )
        else:
            self.metrics["frontier_routed"] += 1

        response = {
            "id": f"chatcmpl-{int(time.time() * 1000)}",
            "object": "chat.completion",
            "model": route["target_model"],
            "choices": [
                {
                    "index": 0,
                    "message": {
                        "role": "assistant",
                        "content": f"[{route['tier']} -> {route['target_model']}] complexity={route['complexity_score']}",
                    },
                    "finish_reason": "stop",
                }
            ],
            "smart_route_telemetry": route,
        }
        self.cache.set(prompt_text, response, route["target_model"], float(route["baseline_frontier_cost_usd"]))
        lat = round((time.perf_counter() - t0) * 1000.0, 2)
        return response, {
            "x-smart-route-tier": route["tier"],
            "x-smart-route-model": route["target_model"],
            "x-smart-route-latency-ms": str(lat),
        }
