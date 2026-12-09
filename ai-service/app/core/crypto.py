"""
Cross-Service AES-256-GCM Credential Encryption Utility.
Interoperable bit-for-bit with backend/src/config/encryption.js.
"""

import base64
import hashlib
import os
from typing import Dict, Optional
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings


def derive_aes_key(secret_override: Optional[str] = None) -> bytes:
    """Derive a deterministic 256-bit key via SHA-256."""
    raw = secret_override or settings.effective_encryption_key
    if not raw:
        raise ValueError("Missing integration encryption key.")
    return hashlib.sha256(raw.encode("utf-8")).digest()


def encrypt_secret(plaintext: str, secret_override: Optional[str] = None) -> Dict[str, object]:
    """Encrypt plaintext using AES-256-GCM and return {v, iv, tag, ciphertext}."""
    if plaintext is None:
        raise ValueError("Cannot encrypt None secret.")

    key = derive_aes_key(secret_override)
    iv = os.urandom(12)
    aesgcm = AESGCM(key)
    combined = aesgcm.encrypt(iv, str(plaintext).encode("utf-8"), None)
    ciphertext, tag = combined[:-16], combined[-16:]

    return {
        "v": 1,
        "iv": base64.b64encode(iv).decode("ascii"),
        "tag": base64.b64encode(tag).decode("ascii"),
        "ciphertext": base64.b64encode(ciphertext).decode("ascii"),
    }


def decrypt_secret(payload: Dict[str, object], secret_override: Optional[str] = None) -> str:
    """Decrypt and authenticate an AES-256-GCM {iv, tag, ciphertext} payload."""
    if not isinstance(payload, dict) or not all(k in payload for k in ("iv", "tag", "ciphertext")):
        raise ValueError("Invalid encrypted secret payload structure.")

    key = derive_aes_key(secret_override)
    iv = base64.b64decode(str(payload["iv"]))
    tag = base64.b64decode(str(payload["tag"]))
    ciphertext = base64.b64decode(str(payload["ciphertext"]))

    aesgcm = AESGCM(key)
    plaintext_bytes = aesgcm.decrypt(iv, ciphertext + tag, None)
    return plaintext_bytes.decode("utf-8")
