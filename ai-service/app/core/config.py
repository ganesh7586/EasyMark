"""
Configuration settings for the AI Service using Pydantic Settings.
"""

from functools import lru_cache
import hashlib
from pathlib import Path
from typing import List, Optional, Union
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BASE_DIR / ".env"


class Settings(BaseSettings):
    """Application settings schema with fail-fast validation."""

    PROJECT_NAME: str = "Company Intelligence AI Service"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Critical security key shared with the Node.js Express Gateway
    INTERNAL_API_KEY: str = Field(
        ...,
        description="Shared secret key required in the x-internal-key header",
    )
    INTEGRATION_ENCRYPTION_KEY: Optional[str] = Field(
        default=None,
        description="Shared secret for AES-256-GCM integration credential encryption",
    )
    REQUIRE_TENANT_CONTEXT: bool = Field(
        default=False,
        description="Enforce signed X-EasyMark-Context headers on internal AI endpoints",
    )
    DEFAULT_ORG_ID: str = Field(
        default="default_org",
        description="Fallback organization identifier for single-tenant standalone tests",
    )

    # Allowed CORS origins
    ALLOWED_ORIGINS: Union[List[str], str] = [
        "http://localhost:5000",
        "http://localhost:5173",
        "http://127.0.0.1:5000",
        "http://127.0.0.1:5173",
    ]

    # MongoDB Atlas Database Configuration
    MONGODB_URI: Optional[str] = Field(
        default=None,
        description="MongoDB Atlas connection string (mongodb+srv://...)",
    )
    MONGODB_DB_NAME: str = Field(
        default="company_intelligence",
        description="Target MongoDB database name",
    )
    VECTOR_INDEX_NAME: str = Field(
        default="vector_index",
        description="Atlas Vector Search index name on document_chunks collection",
    )

    # Groq LLM Configuration
    GROQ_API_KEY: Optional[str] = Field(
        default=None,
        description="Groq Cloud API Key",
    )
    GROQ_MODEL: str = Field(
        default="openai/gpt-oss-120b",
        description="Groq LLM model identifier",
    )

    # Jira MCP Integration
    JIRA_BASE_URL: Optional[str] = Field(
        default=None,
        description="Atlassian Jira Cloud URL (e.g. https://your-domain.atlassian.net)",
    )
    JIRA_EMAIL: Optional[str] = Field(
        default=None,
        description="Atlassian account email address",
    )
    JIRA_API_TOKEN: Optional[str] = Field(
        default=None,
        description="Atlassian API token for REST API authentication",
    )
    JIRA_PROJECT_KEY: str = Field(
        default="ALPHA",
        description="Default target Jira project key",
    )

    # Notion MCP Integration
    NOTION_API_KEY: Optional[str] = Field(
        default=None,
        description="Notion internal integration token (secret_...)",
    )
    NOTION_DATABASE_ID: Optional[str] = Field(
        default=None,
        description="Notion target database ID for specs and meeting notes",
    )

    # Gmail MCP Integration
    GMAIL_CLIENT_ID: Optional[str] = Field(
        default=None,
        description="Google Workspace OAuth Client ID",
    )
    GMAIL_CLIENT_SECRET: Optional[str] = Field(
        default=None,
        description="Google Workspace OAuth Client Secret",
    )
    GMAIL_REFRESH_TOKEN: Optional[str] = Field(
        default=None,
        description="Google Workspace OAuth Refresh Token",
    )

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @property
    def effective_encryption_key(self) -> str:
        """Resolve integration encryption key matching Express Gateway derivation."""
        if self.INTEGRATION_ENCRYPTION_KEY and self.INTEGRATION_ENCRYPTION_KEY.strip():
            return self.INTEGRATION_ENCRYPTION_KEY.strip()
        if self.is_production:
            raise ValueError("Missing INTEGRATION_ENCRYPTION_KEY in production environment.")
        return hashlib.sha256(f"{self.INTERNAL_API_KEY}:dev-enc".encode("utf-8")).hexdigest()

    @property
    def cors_origins(self) -> List[str]:
        if isinstance(self.ALLOWED_ORIGINS, str):
            import json
            try:
                return json.loads(self.ALLOWED_ORIGINS)
            except Exception:
                return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",")]
        return self.ALLOWED_ORIGINS


@lru_cache()
def get_settings() -> Settings:
    """Returns cached Settings instance."""
    return Settings()


def get_company_docs_dir() -> Optional[Path]:
    """Locate company-docs directory across local monorepo and container layouts."""
    for candidate in (BASE_DIR / "company-docs", BASE_DIR.parent / "company-docs"):
        if candidate.exists() and candidate.is_dir():
            return candidate
    return None


settings = get_settings()
