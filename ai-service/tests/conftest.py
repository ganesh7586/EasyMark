"""
Global pytest configuration ensuring deterministic unit tests even when
local .env files contain live external API credentials.
"""

import pytest
from app.core.config import settings


@pytest.fixture(autouse=True, scope="session")
def _isolate_external_credentials_for_unit_tests():
    """Prevent local .env live Jira/Notion/Gmail/Mongo keys from hijacking fixture tests."""
    mp = pytest.MonkeyPatch()
    for field in (
        "JIRA_BASE_URL",
        "JIRA_EMAIL",
        "JIRA_API_TOKEN",
        "NOTION_API_KEY",
        "NOTION_DATABASE_ID",
        "GMAIL_CLIENT_ID",
        "GMAIL_CLIENT_SECRET",
        "GMAIL_REFRESH_TOKEN",
        "GROQ_API_KEY",
    ):
        mp.setattr(settings, field, None, raising=False)
    mp.setattr(settings, "JIRA_PROJECT_KEY", "ALPHA", raising=False)
    yield
    mp.undo()
