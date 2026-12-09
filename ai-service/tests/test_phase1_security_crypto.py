"""
Verification tests for AES-256-GCM integration encryption and
HMAC-signed multi-tenant internal context enforcement.
"""

import asyncio
import base64
import hashlib
import hmac
import json
import time
from fastapi import HTTPException
import pytest

from app.core.config import settings
from app.core.crypto import decrypt_secret, encrypt_secret
from app.core.security import TenantContext, verify_tenant_context


def run_coroutine(coro):
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


def _build_signed_headers(payload: dict, secret: str) -> tuple[str, str]:
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    encoded = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig_bytes = hmac.new(secret.encode("utf-8"), encoded.encode("utf-8"), hashlib.sha256).digest()
    sig = base64.urlsafe_b64encode(sig_bytes).decode("ascii").rstrip("=")
    return encoded, sig


class TestCrossServiceAESGCM:
    """Validates AES-256-GCM secret encryption & tampering rejection."""

    def test_encrypt_decrypt_roundtrip(self):
        secret_text = "1//04oauth_refresh_token_sample_xyz"
        payload = encrypt_secret(secret_text, secret_override="test-encryption-master-key")
        assert payload["v"] == 1
        assert payload["ciphertext"] != secret_text
        assert decrypt_secret(payload, secret_override="test-encryption-master-key") == secret_text

    def test_tampered_ciphertext_rejected(self):
        payload = encrypt_secret("top-secret-jira-token", secret_override="key-1")
        tampered = dict(payload)
        raw_ct = bytearray(base64.b64decode(tampered["ciphertext"]))
        raw_ct[0] ^= 0xFF
        tampered["ciphertext"] = base64.b64encode(bytes(raw_ct)).decode("ascii")

        with pytest.raises(Exception):
            decrypt_secret(tampered, secret_override="key-1")

    def test_wrong_key_rejected(self):
        payload = encrypt_secret("notion-secret", secret_override="key-a")
        with pytest.raises(Exception):
            decrypt_secret(payload, secret_override="key-b")


class TestSignedTenantContext:
    """Validates signed X-EasyMark-Context verification in FastAPI."""

    def test_valid_signed_context_decoded(self):
        payload = {
            "org_id": "org_technova_123",
            "user_id": "user_rahul_45",
            "role": "employee",
            "permissions": ["integrations.read", "docs.read"],
            "allowed_sources": ["docs", "gmail", "jira", "notion"],
            "iat": int(time.time()),
            "exp": int(time.time()) + 60,
        }
        encoded, sig = _build_signed_headers(payload, settings.INTERNAL_API_KEY)
        ctx = run_coroutine(
            verify_tenant_context(
                _internal_key=settings.INTERNAL_API_KEY,
                encoded_context=encoded,
                signature=sig,
            )
        )
        assert isinstance(ctx, TenantContext)
        assert ctx.is_authenticated_context is True
        assert ctx.org_id == "org_technova_123"
        assert ctx.user_id == "user_rahul_45"
        assert ctx.role == "employee"

    def test_tampered_signature_rejected_with_403(self):
        payload = {"org_id": "org_a", "user_id": "u1", "exp": int(time.time()) + 60}
        encoded, _ = _build_signed_headers(payload, settings.INTERNAL_API_KEY)
        with pytest.raises(HTTPException) as exc:
            run_coroutine(
                verify_tenant_context(
                    _internal_key=settings.INTERNAL_API_KEY,
                    encoded_context=encoded,
                    signature="invalid_tampered_sig",
                )
            )
        assert exc.value.status_code == 403

    def test_expired_context_rejected_with_401(self):
        payload = {"org_id": "org_a", "user_id": "u1", "exp": int(time.time()) - 10}
        encoded, sig = _build_signed_headers(payload, settings.INTERNAL_API_KEY)
        with pytest.raises(HTTPException) as exc:
            run_coroutine(
                verify_tenant_context(
                    _internal_key=settings.INTERNAL_API_KEY,
                    encoded_context=encoded,
                    signature=sig,
                )
            )
        assert exc.value.status_code == 401

    def test_strict_mode_requires_header(self, monkeypatch):
        monkeypatch.setattr(settings, "REQUIRE_TENANT_CONTEXT", True)
        with pytest.raises(HTTPException) as exc:
            run_coroutine(
                verify_tenant_context(
                    _internal_key=settings.INTERNAL_API_KEY,
                    encoded_context=None,
                    signature=None,
                )
            )
        assert exc.value.status_code == 401
