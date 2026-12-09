"""
Internal security authentication module.
Protects AI endpoints using x-internal-key and verified HMAC-signed tenant context headers.
"""

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import List, Optional
from fastapi import Depends, Header, HTTPException, Security, status
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, Field

from app.core.config import settings

INTERNAL_KEY_NAME = "x-internal-key"

api_key_header = APIKeyHeader(
    name=INTERNAL_KEY_NAME,
    auto_error=False,
    description="Shared internal security key required for service-to-service communication",
)


class TenantContext(BaseModel):
    """Verified organization and user execution context supplied by Express Gateway."""

    org_id: str = Field(default_factory=lambda: settings.DEFAULT_ORG_ID)
    user_id: str = "employee_default"
    role: str = "company_admin"
    permissions: List[str] = Field(default_factory=list)
    allowed_sources: List[str] = Field(
        default_factory=lambda: ["docs", "gmail", "notion", "jira"]
    )
    is_authenticated_context: bool = False


def _b64url_decode(data: str) -> bytes:
    padding = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(data + padding)


async def verify_internal_key(
    provided_key: str = Security(api_key_header),
) -> str:
    """Validates that incoming internal requests contain the valid x-internal-key."""
    if not provided_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing required internal security header: 'x-internal-key'.",
            headers={"WWW-Authenticate": "ApiKey"},
        )

    expected_key = settings.INTERNAL_API_KEY
    if not secrets.compare_digest(provided_key, expected_key):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Invalid internal security key.",
        )

    return provided_key


async def verify_tenant_context(
    _internal_key: str = Depends(verify_internal_key),
    encoded_context: Optional[str] = Header(default=None, alias="X-EasyMark-Context"),
    signature: Optional[str] = Header(default=None, alias="X-EasyMark-Signature"),
) -> TenantContext:
    """
    Validates optional or required HMAC-SHA256 signed tenant context headers
    originating from the Express Gateway.
    """
    if not encoded_context:
        if settings.REQUIRE_TENANT_CONTEXT:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing required signed tenant context header: 'X-EasyMark-Context'.",
            )
        return TenantContext(is_authenticated_context=False)

    if not signature:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing signed context signature header: 'X-EasyMark-Signature'.",
        )

    expected_sig_bytes = hmac.new(
        settings.INTERNAL_API_KEY.encode("utf-8"),
        encoded_context.encode("utf-8"),
        hashlib.sha256,
    ).digest()
    expected_sig = base64.urlsafe_b64encode(expected_sig_bytes).decode("ascii").rstrip("=")

    if not hmac.compare_digest(signature, expected_sig):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Invalid tenant context signature.",
        )

    try:
        payload = json.loads(_b64url_decode(encoded_context).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Malformed tenant context payload: {exc}",
        ) from exc

    exp = payload.get("exp")
    if isinstance(exp, (int, float)) and time.time() > float(exp):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tenant context token has expired.",
        )

    return TenantContext(
        org_id=str(payload.get("org_id") or settings.DEFAULT_ORG_ID),
        user_id=str(payload.get("user_id") or "employee_default"),
        role=str(payload.get("role") or "employee"),
        permissions=list(payload.get("permissions") or []),
        allowed_sources=list(payload.get("allowed_sources") or []),
        is_authenticated_context=True,
    )
