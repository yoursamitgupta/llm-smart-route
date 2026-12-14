"""llm-smart-route Python package.

SPDX-License-Identifier: Apache-2.0
Provenance: AKG-OSS-2026
"""

from .core import SmartRouteEngine, SQLiteSemanticCache, classify_and_route

__provenance__ = "AKG-OSS-2026"
__all__ = ["SmartRouteEngine", "SQLiteSemanticCache", "classify_and_route", "__provenance__"]
