"""
Internal security authentication module.
Protects AI endpoints using x-internal-key, HMAC-signed tenant context headers,
and AES-256-GCM encrypted per-organization integration secrets.
"""

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, List, Optional
from fastapi import Depends, Header, HTTPException, Security, status
from fastapi.security import APIKeyHeader
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.crypto import decrypt_secret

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
    company_email: Optional[str] = None
    org_credentials: Dict[str, Any] = Field(default_factory=dict)
    strict_org_mode: bool = False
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
    encoded_org_secrets: Optional[str] = Header(default=None, alias="X-EasyMark-Org-Secrets"),
) -> TenantContext:
    """
    Validates optional or required HMAC-SHA256 signed tenant context headers
    and optional encrypted org integration credentials forwarded by Express Gateway.
    """
    if not encoded_context:
        if settings.REQUIRE_TENANT_CONTEXT:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing required signed tenant context header: 'X-EasyMark-Context'.",
            )
        return TenantContext(is_authenticated_context=False, strict_org_mode=False)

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

    org_credentials: Dict[str, Any] = {}
    company_email: Optional[str] = payload.get("company_email")
    strict_org_mode = bool(payload.get("strict_org_mode", False))

    if isinstance(encoded_org_secrets, str) and encoded_org_secrets:
        try:
            encrypted_bundle = json.loads(_b64url_decode(encoded_org_secrets).decode("utf-8"))
            decrypted_json = decrypt_secret(encrypted_bundle)
            parsed_bundle = json.loads(decrypted_json)
            if isinstance(parsed_bundle, dict):
                org_credentials = parsed_bundle.get("credentials") or {}
                company_email = parsed_bundle.get("company_email") or company_email
                if "strict_org_mode" in parsed_bundle:
                    strict_org_mode = bool(parsed_bundle["strict_org_mode"])
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Unable to decrypt tenant integration bundle: {exc}",
            ) from exc

    return TenantContext(
        org_id=str(payload.get("org_id") or settings.DEFAULT_ORG_ID),
        user_id=str(payload.get("user_id") or "employee_default"),
        role=str(payload.get("role") or "employee"),
        permissions=list(payload.get("permissions") or []),
        allowed_sources=list(payload.get("allowed_sources") or []),
        company_email=company_email,
        org_credentials=org_credentials,
        strict_org_mode=strict_org_mode,
        is_authenticated_context=True,
    )
