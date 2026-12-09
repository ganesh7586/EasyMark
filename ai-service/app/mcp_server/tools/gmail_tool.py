"""
Gmail Model Context Protocol (MCP) Tool Integration.

Provides read-only access to customer escalation emails, executive threads, and security approvals.
Supports dual operational modes:
1. Live Mode: Real Google Workspace Gmail REST API v1
2. Development/Testing Mode: High-fidelity Project Alpha enterprise customer communications dataset
   directly correlating with Jira blockers (ALPHA-101, ALPHA-104) and SLA policies.
"""

import base64
from email.message import EmailMessage
import html
import re
from typing import Any, Dict, List, Optional
import httpx

from app.core.config import settings
from app.mcp_server.registry import mcp_tool
from app.mcp_server.tools.org_context import get_org_runtime_context

# High-fidelity realistic enterprise communications dataset for Project Alpha
PROJECT_ALPHA_GMAIL_THREADS: List[Dict[str, Any]] = [
    {
        "id": "GMAIL-THREAD-001",
        "subject": "[URGENT] 504 Gateway Timeouts during Payment Checkout - Acme Corp Escalation",
        "sender": "Johnathan Vance <j.vance@acmecorp.com>",
        "recipient": "support@northstar-systems.com, Sarah Chen <sarah.chen@northstar-systems.com>",
        "date": "2026-11-03T12:20:00Z",
        "category": "Customer Escalation",
        "severity": "SEV-1",
        "jira_correlation": "ALPHA-101",
        "status": "Acknowledged / In Progress",
        "snippet": "Our checkout portal has been failing with 504 Gateway Timeout since 12:15 IST. Over $45,000 in transactions affected.",
        "messages": [
            {
                "from": "Johnathan Vance <j.vance@acmecorp.com>",
                "date": "2026-11-03T12:20:00Z",
                "body": (
                    "URGENT: Our production checkout integration with Northstar Systems is failing. "
                    "Customers receive 504 Gateway Timeout errors upon submitting credit card payments. "
                    "We have experienced 14 failed checkouts in the last 15 minutes. "
                    "Please acknowledge per our Enterprise SLA agreement (SEV-1: 15 minutes)."
                ),
            },
            {
                "from": "Support Desk <support@northstar-systems.com>",
                "date": "2026-11-03T12:28:00Z",
                "body": (
                    "Hello Johnathan, we have received your escalation (acknowledged at 12:28 IST, within 8 minutes). "
                    "Incident INC-2026-1103 / Jira ALPHA-101 has been initiated. Senior Backend Engineer Sarah Chen "
                    "is actively mitigating database connection pool exhaustion. Next status update in 30 minutes."
                ),
            },
        ],
    },
    {
        "id": "GMAIL-THREAD-002",
        "subject": "Delays in Enterprise New User Welcome Verification Emails",
        "sender": "Marcus Sterling <m.sterling@fintech-global.com>",
        "recipient": "support@northstar-systems.com, Emily Watson <emily.watson@northstar-systems.com>",
        "date": "2026-11-03T14:45:00Z",
        "category": "Customer Escalation",
        "severity": "SEV-2",
        "jira_correlation": "ALPHA-104",
        "status": "Under Investigation",
        "snippet": "New employees onboarded today are waiting over 40 minutes for account verification emails.",
        "messages": [
            {
                "from": "Marcus Sterling <m.sterling@fintech-global.com>",
                "date": "2026-11-03T14:45:00Z",
                "body": (
                    "Hi Support, 12 new financial analysts onboarded this afternoon are reporting severe delays "
                    "in receiving the welcome password-reset emails. Delivery times are currently averaging 45 minutes."
                ),
            },
            {
                "from": "Emily Watson <emily.watson@northstar-systems.com>",
                "date": "2026-11-03T15:10:00Z",
                "body": (
                    "Hi Marcus, acknowledged within our SEV-2 1-hour SLA window. DevOps lead Priyansh Sharma is "
                    "investigating memory limits on our Kubernetes SMTP worker pod (tracked in Jira ALPHA-104)."
                ),
            },
        ],
    },
    {
        "id": "GMAIL-THREAD-003",
        "subject": "Security Audit Sign-Off: Gateway Service-to-Service Bridge (x-internal-key)",
        "sender": "Robert Vance <ciso@northstar-systems.com>",
        "recipient": "Alex Rivera <alex.rivera@northstar-systems.com>, Sarah Chen <sarah.chen@northstar-systems.com>",
        "date": "2026-11-02T16:15:00Z",
        "category": "Security Approval",
        "severity": "Normal",
        "status": "Approved",
        "snippet": "The constant-time secret comparison and internal HMAC header design passed external penetration audit.",
        "messages": [
            {
                "from": "Robert Vance <ciso@northstar-systems.com>",
                "date": "2026-11-02T16:15:00Z",
                "body": (
                    "Alex and Sarah, our external security evaluation team has reviewed the dual-tier architecture. "
                    "The constant-time token comparison (secrets.compare_digest) and internal network isolation "
                    "satisfy ISO-27001 compliance standards. Formal security sign-off granted for Milestone M2."
                ),
            }
        ],
    },
    {
        "id": "GMAIL-THREAD-004",
        "subject": "Invitation: Project Alpha Milestone M2 Stakeholder Demo & Architecture Review",
        "sender": "Sarah Chen <sarah.chen@northstar-systems.com>",
        "recipient": "leadership@northstar-systems.com, all-engineering@northstar-systems.com",
        "date": "2026-11-04T08:30:00Z",
        "category": "Announcement",
        "severity": "Low",
        "status": "Scheduled",
        "snippet": "Please join us this Friday at 15:00 IST for the end-to-end demonstration of Static PDF RAG and live MCP integrations.",
        "messages": [
            {
                "from": "Sarah Chen <sarah.chen@northstar-systems.com>",
                "date": "2026-11-04T08:30:00Z",
                "body": (
                    "Team, we are excited to invite you to the Milestone M2 architecture demonstration on Friday at 15:00 IST. "
                    "We will showcase our dual-tier Express Gateway + FastAPI AI Service, Static PDF RAG with exact [Doc, Page] citations, "
                    "and dynamic live MCP tool integrations for Jira, Notion, and Gmail."
                ),
            }
        ],
    },
]


class GmailClient:
    """Client for interacting with Google Workspace Gmail API v1 or enterprise dataset."""

    def __init__(
        self,
        client_id: Optional[str] = None,
        client_secret: Optional[str] = None,
        refresh_token: Optional[str] = None,
        force_disconnected: bool = False,
        mailbox_email: Optional[str] = None,
    ):
        self.force_disconnected = force_disconnected
        self.mailbox_email = mailbox_email
        if force_disconnected:
            self.client_id = None
            self.client_secret = None
            self.refresh_token = None
        else:
            self.client_id = client_id or settings.GMAIL_CLIENT_ID
            self.client_secret = client_secret or settings.GMAIL_CLIENT_SECRET
            self.refresh_token = refresh_token or settings.GMAIL_REFRESH_TOKEN

    @property
    def is_live(self) -> bool:
        """Returns True if Google OAuth2 credentials are configured."""
        return bool(not self.force_disconnected and self.client_id and self.client_secret and self.refresh_token)

    def _disconnected_error(self) -> Dict[str, Any]:
        return {
            "error": "INTEGRATION_NOT_CONNECTED",
            "message": "Your company has not connected a Gmail account yet. Ask a Company Admin to connect Company Gmail in Integrations.",
        }

    def get_thread(self, thread_id: str) -> Dict[str, Any]:
        """
        Retrieve complete email thread with messages by ID.

        Args:
            thread_id: Unique thread identifier (e.g. 'GMAIL-THREAD-001').

        Returns:
            Thread dictionary or error dict if not found.
        """
        raw_id = thread_id.strip()

        if self.force_disconnected:
            return self._disconnected_error()

        if self.is_live:
            return self._live_get_thread(raw_id)

        clean_id = raw_id.upper()
        for thread in PROJECT_ALPHA_GMAIL_THREADS:
            if thread["id"].upper() == clean_id:
                return thread

        return {
            "error": "Not Found",
            "message": f"Gmail thread '{thread_id}' was not found in enterprise inbox.",
        }

    def search_emails(
        self,
        query: str,
        max_results: int = 5,
    ) -> List[Dict[str, Any]]:
        """
        Search inbox messages by keyword across subject, body, sender, and snippet.

        Args:
            query: Keyword or search phrase (e.g. 'payments', '504 timeout', 'Acme Corp').
            max_results: Maximum matching threads to return.

        Returns:
            List of matching thread summaries.
        """
        clean_q = query.strip().lower()

        if self.force_disconnected:
            return []

        if self.is_live:
            return self._live_search(query, max_results)

        matches = []
        for thread in PROJECT_ALPHA_GMAIL_THREADS:
            in_subject = clean_q in thread["subject"].lower()
            in_sender = clean_q in thread["sender"].lower()
            in_snippet = clean_q in thread.get("snippet", "").lower()
            in_body = any(clean_q in m["body"].lower() for m in thread.get("messages", []))
            in_corr = clean_q in thread.get("jira_correlation", "").lower()

            if in_subject or in_sender or in_snippet or in_body or in_corr:
                matches.append({
                    "id": thread["id"],
                    "subject": thread["subject"],
                    "sender": thread["sender"],
                    "date": thread["date"],
                    "category": thread.get("category", "General"),
                    "severity": thread.get("severity", "Normal"),
                    "jira_correlation": thread.get("jira_correlation"),
                    "snippet": thread.get("snippet", ""),
                })
                if len(matches) >= max_results:
                    break

        return matches

    def get_customer_escalations(
        self,
        severity: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Filter inbox for high-priority customer escalation threads.

        Args:
            severity: Optional filter ('SEV-1', 'SEV-2').

        Returns:
            List of customer escalation threads.
        """
        escalations = [
            t for t in PROJECT_ALPHA_GMAIL_THREADS
            if t.get("category") == "Customer Escalation"
        ]

        if severity:
            target_sev = severity.strip().upper()
            escalations = [e for e in escalations if e.get("severity", "").upper() == target_sev]

        return [
            {
                "id": e["id"],
                "subject": e["subject"],
                "customer": e["sender"],
                "severity": e.get("severity"),
                "jira_correlation": e.get("jira_correlation"),
                "status": e.get("status"),
                "date": e["date"],
                "snippet": e.get("snippet"),
            }
            for e in escalations
        ]

    def check_pending_approvals(self) -> List[Dict[str, Any]]:
        """
        Retrieve security sign-offs, production release approvals, and compliance notices.

        Returns:
            List of approval email threads.
        """
        approvals = [
            t for t in PROJECT_ALPHA_GMAIL_THREADS
            if t.get("category") in ("Security Approval", "Approval")
        ]

        return [
            {
                "id": a["id"],
                "subject": a["subject"],
                "approver": a["sender"],
                "status": a.get("status"),
                "date": a["date"],
                "snippet": a.get("snippet"),
            }
            for a in approvals
        ]

    def _get_access_token(self) -> Optional[str]:
        """Exchange OAuth2 refresh token for a short-lived Gmail API access token."""
        try:
            with httpx.Client(timeout=10.0) as client:
                resp = client.post(
                    "https://oauth2.googleapis.com/token",
                    data={
                        "client_id": self.client_id,
                        "client_secret": self.client_secret,
                        "refresh_token": self.refresh_token,
                        "grant_type": "refresh_token",
                    },
                )
                if resp.status_code == 200:
                    return resp.json().get("access_token")
        except Exception:
            pass
        return None

    def _live_get_thread(self, thread_id: str) -> Dict[str, Any]:
        token = self._get_access_token()
        if not token:
            return {"error": "Live Google OAuth2 Token Exchange Failed", "detail": "Verify Gmail OAuth2 credentials in .env"}
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(
                    f"https://gmail.googleapis.com/gmail/v1/users/me/threads/{thread_id}",
                    headers={"Authorization": f"Bearer {token}"},
                    params={"format": "metadata", "metadataHeaders": ["Subject", "From", "Date"]},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    messages = []
                    subject = "Email Thread"
                    for msg in data.get("messages", []):
                        hdrs = {h["name"]: h["value"] for h in msg.get("payload", {}).get("headers", [])}
                        if "Subject" in hdrs:
                            subject = hdrs["Subject"]
                        messages.append({
                            "from": hdrs.get("From", "Unknown"),
                            "date": hdrs.get("Date", ""),
                            "body": msg.get("snippet", ""),
                        })
                    return {"id": data.get("id", thread_id), "subject": subject, "messages": messages}
                return {"error": f"Gmail API Error ({resp.status_code})", "detail": resp.text}
        except Exception as exc:
            return {"error": "Gmail API Request Failed", "detail": str(exc)}

    @staticmethod
    def _clean_email_text(text: str) -> str:
        """Decode HTML entities and strip zero-width/invisible padding characters."""
        if not text:
            return ""
        unescaped = html.unescape(text)
        no_zw = re.sub(r"[\u200b-\u200f\u202a-\u202e\ufeff\u034f\u00ad]+", " ", unescaped)
        return re.sub(r"\s+", " ", no_zw).strip()

    @classmethod
    def _extract_plain_body(cls, payload: Dict[str, Any]) -> str:
        """Extract decoded text/plain content recursively from a Gmail message payload."""
        if not isinstance(payload, dict):
            return ""

        mime = (payload.get("mimeType") or "").lower()
        body_data = (payload.get("body") or {}).get("data")
        if mime == "text/plain" and body_data:
            try:
                raw_bytes = base64.urlsafe_b64decode(body_data + "==")
                return cls._clean_email_text(raw_bytes.decode("utf-8", errors="replace"))
            except Exception:
                return ""

        for part in payload.get("parts") or []:
            extracted = cls._extract_plain_body(part)
            if extracted:
                return extracted

        if body_data and "text" in mime:
            try:
                raw_bytes = base64.urlsafe_b64decode(body_data + "==")
                stripped = re.sub(r"<[^>]+>", " ", raw_bytes.decode("utf-8", errors="replace"))
                return cls._clean_email_text(stripped)
            except Exception:
                return ""
        return ""

    def _live_search(self, query: str, max_results: int) -> List[Dict[str, Any]]:
        token = self._get_access_token()
        if not token:
            return []
        clean_q = (query or "").strip()
        if clean_q.lower() in ("", "recent", "latest", "inbox"):
            gmail_query = "in:inbox"
        elif clean_q.lower() in ("all", "all mail"):
            gmail_query = ""
        else:
            gmail_query = clean_q
        limit = min(max(int(max_results or 5), 1), 15)
        list_params: Dict[str, Any] = {"maxResults": limit}
        if gmail_query:
            list_params["q"] = gmail_query
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(
                    "https://gmail.googleapis.com/gmail/v1/users/me/messages",
                    headers={"Authorization": f"Bearer {token}"},
                    params=list_params,
                )
                if resp.status_code != 200:
                    return []
                results: List[Dict[str, Any]] = []
                for item in resp.json().get("messages", [])[:limit]:
                    msg_id = item.get("id")
                    m_resp = client.get(
                        f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{msg_id}",
                        headers={"Authorization": f"Bearer {token}"},
                        params={"format": "full"},
                    )
                    if m_resp.status_code == 200:
                        m_data = m_resp.json()
                        payload = m_data.get("payload", {})
                        hdrs = {h["name"]: h["value"] for h in payload.get("headers", [])}
                        snippet = self._clean_email_text(m_data.get("snippet", ""))
                        body_text = self._extract_plain_body(payload)
                        record: Dict[str, Any] = {
                            "id": m_data.get("threadId", msg_id),
                            "subject": self._clean_email_text(hdrs.get("Subject", "(No Subject)")),
                            "sender": hdrs.get("From", "Unknown"),
                            "date": hdrs.get("Date", ""),
                            "snippet": snippet,
                        }
                        if body_text and body_text != snippet:
                            record["body"] = body_text[:800]
                        results.append(record)
                return results
        except Exception:
            return []


    def send_email(self, to: str, subject: str, body: str) -> Dict[str, Any]:
        """Send an email through the company's authorized Gmail mailbox."""
        recipient = (to or "").strip()
        clean_subject = (subject or "").strip()
        clean_body = (body or "").strip()

        if not recipient or "@" not in recipient:
            return {"error": "VALIDATION_ERROR", "message": "A valid recipient email address is required."}
        if not clean_subject or not clean_body:
            return {"error": "VALIDATION_ERROR", "message": "Email subject and body are required."}

        if self.force_disconnected:
            return self._disconnected_error()

        if not self.is_live:
            return {
                "status": "simulated",
                "id": "sim-gmail-sent-001",
                "to": recipient,
                "subject": clean_subject,
                "from": self.mailbox_email or "company-sandbox@easymark.local",
                "message": "Simulated send in offline mode (connect live Gmail with gmail.send scope to deliver real email).",
            }

        token = self._get_access_token()
        if not token:
            return {
                "error": "OAUTH_TOKEN_ERROR",
                "message": "Unable to refresh Company Gmail access token. Reconnect Gmail in Integrations.",
            }

        msg = EmailMessage()
        msg["To"] = recipient
        if self.mailbox_email:
            msg["From"] = self.mailbox_email
        msg["Subject"] = clean_subject
        msg.set_content(clean_body)

        raw_encoded = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(
                    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                    headers={"Authorization": f"Bearer {token}"},
                    json={"raw": raw_encoded},
                )
                if resp.status_code in (200, 201):
                    data = resp.json()
                    return {
                        "status": "sent",
                        "id": data.get("id"),
                        "threadId": data.get("threadId"),
                        "to": recipient,
                        "subject": clean_subject,
                        "from": self.mailbox_email or "connected-company-gmail",
                    }
                if resp.status_code == 403 and "insufficient" in resp.text.lower():
                    return {
                        "error": "GMAIL_SEND_SCOPE_MISSING",
                        "message": "Company Gmail token only has read-only permission. Reconnect Gmail with https://www.googleapis.com/auth/gmail.send scope.",
                    }
                return {"error": f"Gmail API Error ({resp.status_code})", "message": resp.text}
        except Exception as exc:
            return {"error": "Gmail Send Request Failed", "message": str(exc)}


# Global client singleton (standalone mode fallback)
_gmail_client: Optional[GmailClient] = None


def get_gmail_client() -> GmailClient:
    """Resolve GmailClient scoped to active organization context if present."""
    ctx = get_org_runtime_context()
    if ctx is not None and ctx.get("strict_org_mode"):
        gmail_cfg = (ctx.get("credentials") or {}).get("gmail")
        if gmail_cfg and gmail_cfg.get("refresh_token") and gmail_cfg.get("client_id") and gmail_cfg.get("client_secret"):
            return GmailClient(
                client_id=gmail_cfg.get("client_id"),
                client_secret=gmail_cfg.get("client_secret"),
                refresh_token=gmail_cfg.get("refresh_token"),
                mailbox_email=gmail_cfg.get("mailbox_email"),
            )
        return GmailClient(force_disconnected=True)

    global _gmail_client
    if _gmail_client is None:
        _gmail_client = GmailClient()
    return _gmail_client


# ==============================================================================
# Model Context Protocol (MCP) Tool Registrations
# ==============================================================================

@mcp_tool(
    name="gmail_get_thread",
    description="Retrieve a complete email thread with all sender and recipient messages by thread ID (e.g. GMAIL-THREAD-001).",
)
def gmail_get_thread(thread_id: str) -> Dict[str, Any]:
    """
    Fetch complete email thread.

    Args:
        thread_id: Email thread ID (e.g. 'GMAIL-THREAD-001').
    """
    client = get_gmail_client()
    return client.get_thread(thread_id)


@mcp_tool(
    name="gmail_search_emails",
    description="Search company email inbox by keyword across subject lines, body text, and sender addresses.",
)
def gmail_search_emails(query: str, max_results: int = 5) -> List[Dict[str, Any]]:
    """
    Keyword search across email inbox.

    Args:
        query: Search term (e.g. 'payments', '504', 'audit', 'Acme Corp').
        max_results: Maximum results to return (default 5).
    """
    client = get_gmail_client()
    return client.search_emails(query=query, max_results=max_results)


@mcp_tool(
    name="gmail_get_customer_escalations",
    description="Identify active customer escalation email threads, optionally filtering by severity (SEV-1 or SEV-2).",
)
def gmail_get_customer_escalations(severity: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Filter customer escalations.

    Args:
        severity: Optional severity filter (e.g. 'SEV-1', 'SEV-2').
    """
    client = get_gmail_client()
    return client.get_customer_escalations(severity=severity)


@mcp_tool(
    name="gmail_check_pending_approvals",
    description="Check for security audit approvals, production change sign-offs, and architecture compliance notices in email.",
)
def gmail_check_pending_approvals() -> List[Dict[str, Any]]:
    """
    Review security and compliance approvals.
    """
    client = get_gmail_client()
    return client.check_pending_approvals()


def gmail_send_email(to: str, subject: str, body: str) -> Dict[str, Any]:
    """
    Send an email via the authorized company Gmail mailbox (invoked via confirmed actions API).

    Args:
        to: Recipient email address (e.g. 'engineering@company.com').
        subject: Email subject line.
        body: Plain-text email body containing work update details.
    """
    client = get_gmail_client()
    return client.send_email(to=to, subject=subject, body=body)
