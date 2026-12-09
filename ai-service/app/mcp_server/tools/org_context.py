"""
Per-Request Multi-Tenant Organization Runtime Context.
Ensures MCP tools never leak or reuse credentials across organizations.
"""

from contextlib import contextmanager
from contextvars import ContextVar
from typing import Any, Dict, Optional

_org_runtime_ctx: ContextVar[Optional[Dict[str, Any]]] = ContextVar(
    "easymark_org_runtime",
    default=None,
)


def get_org_runtime_context() -> Optional[Dict[str, Any]]:
    """Return active per-request organization runtime context, or None in standalone mode."""
    return _org_runtime_ctx.get()


@contextmanager
def org_runtime_scope(
    org_id: str,
    credentials: Optional[Dict[str, Any]] = None,
    company_email: Optional[str] = None,
    strict_org_mode: bool = True,
):
    """Bind decrypted organization credentials strictly to the current execution context."""
    payload = {
        "org_id": org_id,
        "credentials": credentials or {},
        "company_email": company_email,
        "strict_org_mode": strict_org_mode,
    }
    token = _org_runtime_ctx.set(payload)
    try:
        yield payload
    finally:
        _org_runtime_ctx.reset(token)
