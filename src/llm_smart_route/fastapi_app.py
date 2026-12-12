"""FastAPI OpenAI-compatible HTTP proxy for llm-smart-route."""

from __future__ import annotations

import os
from typing import Any, Dict, List

from fastapi import FastAPI, Response
from pydantic import BaseModel

from .core import SmartRouteEngine

engine = SmartRouteEngine(db_path=os.environ.get("SMART_ROUTE_DB", "/tmp/smart_route_cache.db"))
app = FastAPI(title="llm-smart-route", version="0.2.0")


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    model: str = "auto"
    messages: List[ChatMessage]


@app.get("/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "service": "llm-smart-route", "cache_backend": "sqlite"}


@app.get("/metrics")
def metrics() -> Dict[str, Any]:
    return engine.metrics


@app.post("/v1/chat/completions")
def chat_completions(req: ChatRequest, response: Response) -> Dict[str, Any]:
    body, headers = engine.handle_chat_completion(req.model_dump())
    for k, v in headers.items():
        response.headers[k] = v
    return body
