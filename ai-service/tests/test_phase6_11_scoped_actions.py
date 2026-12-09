"""
Verification tests for Per-Organization Scoped Integrations, Read/Write RBAC,
and AI Email Action Drafting / Execution.
"""

import asyncio
from fastapi import HTTPException
import pytest

from app.agent.orchestrator import AgentOrchestrator
from app.api.actions import ExecuteActionRequest, execute_confirmed_action
from app.core.security import TenantContext
from app.mcp_server.tools.gmail_tool import GmailClient, get_gmail_client
from app.mcp_server.tools.jira_tool import get_jira_client
from app.mcp_server.tools.org_context import org_runtime_scope


def run_coroutine(coro):
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


class TestOrgScopedIsolation:
    """Ensures strict_org_mode isolates tenants and prevents .env/fixture leakage."""

    def test_unconnected_org_never_falls_back_to_env_or_fixtures(self):
        with org_runtime_scope(org_id="org_empty", credentials={}, strict_org_mode=True):
            gmail = get_gmail_client()
            jira = get_jira_client()
            assert gmail.force_disconnected is True
            assert jira.force_disconnected is True
            assert gmail.search_emails("Acme Corp") == []
            assert jira.get_sprint_issues() == []
            send_res = gmail.send_email("hr@org.com", "Test", "Body")
            assert send_res["error"] == "INTEGRATION_NOT_CONNECTED"

    def test_connected_org_uses_only_its_credentials(self):
        creds = {
            "gmail": {
                "client_id": "cid_a",
                "client_secret": "csec_a",
                "refresh_token": "rtok_a",
                "mailbox_email": "ops@technova.com",
            },
            "jira": {
                "base_url": "https://technova.atlassian.net",
                "email": "admin@technova.com",
                "api_token": "tok_a",
                "project_key": "TNVA",
            },
        }
        with org_runtime_scope(org_id="org_technova", credentials=creds, strict_org_mode=True):
            gmail = get_gmail_client()
            jira = get_jira_client()
            assert gmail.client_id == "cid_a"
            assert gmail.mailbox_email == "ops@technova.com"
            assert jira.default_project == "TNVA"


class TestActionSendEmailPipeline:
    """Verifies AI drafting of work update emails and RBAC permission gating."""

    def test_ai_drafts_email_to_company_email_without_auto_sending(self):
        orch = AgentOrchestrator()
        state = orch.process_query(
            query="Send a work update email about our Jira blockers to company email",
            org_id="org_test",
            company_email="updates@technova.com",
            permitted_actions=["actions.send_email"],
        )
        assert state.route == "action_proposal"
        assert state.evidence_valid is True
        assert state.proposed_action is not None
        assert state.proposed_action["tool_name"] == "gmail_send_email"
        assert state.proposed_action["arguments"]["to"] == "updates@technova.com"
        assert len(state.proposed_action["arguments"]["subject"]) > 0
        assert len(state.proposed_action["arguments"]["body"]) > 0

    def test_ai_blocks_email_draft_when_send_permission_missing(self):
        orch = AgentOrchestrator()
        state = orch.process_query(
            query="Send email to manager@technova.com about deployment",
            org_id="org_test",
            company_email="updates@technova.com",
            permitted_actions=[],
        )
        assert state.route == "action_proposal"
        assert state.proposed_action is None
        assert "permission" in (state.final_answer or "").lower()

    def test_action_execute_endpoint_enforces_write_permission(self):
        req = ExecuteActionRequest(
            tool_name="gmail_send_email",
            arguments={"to": "ops@technova.com", "subject": "Update", "body": "Done."},
        )
        unauthorized_ctx = TenantContext(
            org_id="org_test",
            user_id="user_readonly",
            role="employee",
            permissions=["docs.read", "integrations.read"],
            is_authenticated_context=True,
        )
        with pytest.raises(HTTPException) as exc:
            run_coroutine(execute_confirmed_action(payload=req, tenant=unauthorized_ctx))
        assert exc.value.status_code == 403

    def test_action_execute_endpoint_succeeds_with_permission(self):
        req = ExecuteActionRequest(
            tool_name="gmail_send_email",
            arguments={"to": "ops@technova.com", "subject": "Sprint Update", "body": "Completed task."},
        )
        authorized_ctx = TenantContext(
            org_id="org_test",
            user_id="user_rahul",
            role="employee",
            permissions=["actions.send_email"],
            strict_org_mode=False,
            is_authenticated_context=True,
        )
        res = run_coroutine(execute_confirmed_action(payload=req, tenant=authorized_ctx))
        assert res["success"] is True
        assert res["result"]["status"] == "simulated"
        assert res["result"]["to"] == "ops@technova.com"
