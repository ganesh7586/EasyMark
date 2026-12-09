"""
LangGraph State Machine Engine for Company Intelligence AI.
Defines graph nodes, conditional routing edges, and compiled workflow execution.
"""

from datetime import datetime
import json
import re
import time
from typing import Any, Callable, Dict, Optional, Tuple

from app.agent.state import AgentState
from app.core.config import settings
from app.agent.evaluator import evaluate_query_node
from app.agent.validator import evaluate_evidence_node
from app.rag.rag_service import StaticRAGService
from app.mcp_server.aggregator import UnifiedMCPAggregator


# Constants representing graph boundaries
START = "__start__"
END = "__end__"


class StateGraph:
    """
    StateGraph Builder compatible with LangGraph design patterns.
    Provides node registration, conditional edges, and execution compiling.
    """

    def __init__(self, state_schema=AgentState):
        self.state_schema = state_schema
        self.nodes: Dict[str, Callable[[AgentState], AgentState]] = {}
        self.edges: Dict[str, str] = {}
        self.conditional_edges: Dict[str, Tuple[Callable[[AgentState], str], Dict[str, str]]] = {}
        self.entry_point: Optional[str] = None

    def add_node(self, name: str, action: Callable[[AgentState], AgentState]) -> "StateGraph":
        """Registers a named action node in the graph."""
        self.nodes[name] = action
        return self

    def set_entry_point(self, name: str) -> "StateGraph":
        """Designates the first node to execute after START."""
        self.entry_point = name
        return self

    def add_edge(self, start_node: str, end_node: str) -> "StateGraph":
        """Adds a direct deterministic transition edge between two nodes."""
        self.edges[start_node] = end_node
        return self

    def add_conditional_edges(
        self,
        source_node: str,
        path: Callable[[AgentState], str],
        path_map: Dict[str, str],
    ) -> "StateGraph":
        """Adds a conditional branch routing to different target nodes based on state."""
        self.conditional_edges[source_node] = (path, path_map)
        return self

    def compile(self) -> "CompiledStateGraph":
        """Validates and compiles the graph into an executable state machine."""
        if not self.entry_point:
            raise ValueError("StateGraph requires an entry point. Call set_entry_point() before compiling.")
        return CompiledStateGraph(
            nodes=self.nodes,
            edges=self.edges,
            conditional_edges=self.conditional_edges,
            entry_point=self.entry_point,
        )


class CompiledStateGraph:
    """
    Executable compiled state graph machine.
    Drives state step-by-step through registered nodes until END is reached.
    """

    def __init__(
        self,
        nodes: Dict[str, Callable[[AgentState], AgentState]],
        edges: Dict[str, str],
        conditional_edges: Dict[str, Tuple[Callable[[AgentState], str], Dict[str, str]]],
        entry_point: str,
    ):
        self.nodes = nodes
        self.edges = edges
        self.conditional_edges = conditional_edges
        self.entry_point = entry_point

    def invoke(self, state: AgentState) -> AgentState:
        """
        Executes the state machine synchronously from entry point to END.
        """
        start_overall = time.time()
        current_node = self.entry_point
        max_steps = 25
        step_count = 0

        while current_node and current_node != END and step_count < max_steps:
            step_count += 1
            if current_node not in self.nodes:
                raise KeyError(f"Node '{current_node}' is not registered in the state graph.")

            # Execute current node action
            node_fn = self.nodes[current_node]
            state = node_fn(state)

            # Determine next node via conditional edges or standard edges
            if current_node in self.conditional_edges:
                condition_fn, path_map = self.conditional_edges[current_node]
                decision_key = condition_fn(state)
                next_node = path_map.get(decision_key, END)
            elif current_node in self.edges:
                next_node = self.edges[current_node]
            else:
                next_node = END

            current_node = next_node

        state.latency_ms = round((time.time() - start_overall) * 1000, 2)
        return state


# =========================================================================
# Graph Node Implementations
# =========================================================================

_rag_service_instance: Optional[StaticRAGService] = None
_mcp_aggregator_instance: Optional[UnifiedMCPAggregator] = None


def get_rag_service() -> StaticRAGService:
    global _rag_service_instance
    if _rag_service_instance is None:
        _rag_service_instance = StaticRAGService()
    return _rag_service_instance


def get_mcp_aggregator() -> UnifiedMCPAggregator:
    global _mcp_aggregator_instance
    if _mcp_aggregator_instance is None:
        _mcp_aggregator_instance = UnifiedMCPAggregator()
    return _mcp_aggregator_instance


_POLICY_CLAUSE_KEYWORDS = (
    "sla",
    "sev-1",
    "sev-2",
    "sev-3",
    "policy",
    "rule",
    "hr",
    "leave",
    "expense",
    "per diem",
    "remote",
    "charter",
    "milestone",
    "sponsor",
    "deliverable",
    "post-incident",
    "working hours",
    "collaboration",
)

_MCP_CLAUSE_KEYWORDS = (
    "jira",
    "ticket",
    "blocker",
    "issue",
    "sprint",
    "notion",
    "page",
    "spec",
    "gmail",
    "email",
    "inbox",
    "thread",
    "assignee",
)


_JIRA_KEY_RE = re.compile(r"\b(?!SEV-|P-)[A-Z]{2,10}-\d+\b")


def _extract_policy_subquery(query: str) -> str:
    """Isolate policy/SLA clauses in hybrid queries so Static RAG focuses on PDF facts."""
    clauses = re.split(r"\s+(?:and|also|plus)\s+|;\s*", query.strip(), flags=re.IGNORECASE)
    if len(clauses) > 1:
        policy_clauses = [
            c for c in clauses
            if any(k in c.lower() for k in _POLICY_CLAUSE_KEYWORDS)
            or not (
                _JIRA_KEY_RE.search(c)
                or any(k in c.lower() for k in _MCP_CLAUSE_KEYWORDS)
            )
        ]
        if policy_clauses:
            candidate = " and ".join(c.strip(" ?.,") for c in policy_clauses if c.strip(" ?.,"))
            cleaned = _JIRA_KEY_RE.sub("", candidate).strip()
            if cleaned:
                return f"{cleaned}?"

    scrubbed = _JIRA_KEY_RE.sub("", query).strip()
    return scrubbed or query


def static_rag_node(state: AgentState) -> AgentState:
    """
    Node: Queries Static PDF RAG Service for authoritative company policies.
    """
    start_time = time.time()
    rag = get_rag_service()
    query_text = _extract_policy_subquery(state.query) if state.route == "hybrid" else state.query
    result = rag.query(
        query_text=query_text,
        top_k=6 if state.route == "hybrid" else 4,
        doc_filter=state.doc_filter,
    )

    state.rag_result = {
        "answer": result.answer,
        "citations": result.citations,
        "sources_used": result.sources_used,
        "retrieved_chunks_count": result.retrieved_chunks_count,
        "latency_ms": result.latency_ms,
        "model": result.model,
    }
    state.citations.extend(result.citations)
    for src in result.sources_used:
        if src not in state.sources_used:
            state.sources_used.append(src)

    duration = (time.time() - start_time) * 1000
    state.log_node_execution(
        node_name="execute_static_rag",
        duration_ms=duration,
        details={
            "retrieved_chunks": result.retrieved_chunks_count,
            "citations_found": len(result.citations),
            "sources": result.sources_used,
        },
    )
    return state


_GMAIL_STOP_WORDS = {
    "a", "about", "all", "an", "and", "any", "are", "can", "check", "did", "do",
    "does", "email", "emails", "find", "for", "from", "get", "gmail", "got", "have",
    "how", "i", "if", "in", "inbox", "is", "last", "latest", "list", "look", "mail",
    "mails", "me", "message", "messages", "my", "new", "of", "on", "or", "please",
    "read", "recent", "search", "show", "tell", "the", "there", "today", "todays",
    "tomorrow", "tommorow", "up", "was", "what", "whats", "what's", "whether", "which",
    "with", "yesterday", "you",
}


def _extract_gmail_query(user_query: str) -> str:
    """Convert natural email questions into clean Gmail search keywords or recent-inbox lookup."""
    tokens = re.findall(r"[A-Za-z0-9._+-]+", user_query.strip())
    keywords = [t for t in tokens if t.lower() not in _GMAIL_STOP_WORDS]
    if not keywords:
        return "in:inbox"
    return " ".join(keywords)


def _synthesize_mcp_answer(query: str, mcp_results: Any, rag_answer: str = "") -> Optional[str]:
    """Use configured Groq LLM to turn raw MCP JSON records into a direct human answer."""
    llm = get_rag_service().llm
    if not llm.api_key or llm.api_key.strip().lower() in ("mock", "test", "none", ""):
        return None

    context_chunks = []
    if rag_answer:
        context_chunks.append(f"Policy Document Summary:\n{rag_answer}")

    for res in mcp_results or []:
        t_name = res.get("tool_name", "tool")
        content = res.get("content", [])
        text_body = content[0].get("text", "") if content else ""
        context_chunks.append(f"[{t_name} output]\n{text_body[:3500]}")

    combined_context = "\n\n".join(context_chunks)[:6500]
    today_str = datetime.now().strftime("%A, %B %d, %Y")

    messages = [
        {
            "role": "system",
            "content": (
                f"You are EasyMark, a concise workplace assistant. Today is {today_str}.\n"
                "Answer the user's question directly using ONLY the retrieved workspace records provided.\n"
                "- Do not invent emails, tickets, dates, or policies not present in the records.\n"
                "- For yes/no questions (e.g. whether tomorrow is a holiday), answer clearly first, then cite the exact email subject, sender, and date (or state clearly if no such email/notice was found in the retrieved messages).\n"
                "- Format answers cleanly in short readable Markdown bullets or prose; avoid dumping raw JSON unless helpful."
            ),
        },
        {
            "role": "user",
            "content": f"Question: {query}\n\nRetrieved Workspace Data:\n{combined_context}",
        },
    ]

    try:
        answer = (llm.generate_chat_completion(messages=messages, temperature=0.1, max_tokens=700) or "").strip()
        return answer or None
    except Exception:
        return None


def mcp_tools_node(state: AgentState) -> AgentState:
    """
    Node: Executes target Live MCP Tools across Jira, Notion, and Gmail.
    """
    start_time = time.time()
    aggregator = get_mcp_aggregator()
    tools_to_run = state.target_tools or ["jira_get_blockers"]

    for tool_name in tools_to_run:
        # Prepare arguments based on extracted entities
        args: Dict[str, Any] = {}
        from app.mcp_server.tools.org_context import get_org_runtime_context
        org_ctx = get_org_runtime_context()
        org_jira_project = (
            ((org_ctx or {}).get("credentials") or {}).get("jira") or {}
        ).get("project_key")
        active_jira_project = org_jira_project or settings.JIRA_PROJECT_KEY or "ALPHA"
        if tool_name == "jira_get_blockers":
            args = {"project_key": active_jira_project}
        elif tool_name == "jira_get_sprint_issues":
            args = {"project_key": active_jira_project}
        elif tool_name == "jira_get_issue_details":
            issue_key = state.extracted_entities.get("jira_issues", [f"{active_jira_project}-101"])[0]
            args = {"issue_key": issue_key}
        elif tool_name == "jira_search_issues":
            cleaned = re.sub(
                r"^(?:search|find|check|look up|get)\s+(?:in\s+|my\s+)?jira\s*(?:issues?|tickets?)?\s*(?:for|about|matching|regarding)?\s*",
                "",
                state.query,
                flags=re.IGNORECASE,
            ).strip()
            args = {"query": cleaned or state.query, "project_key": active_jira_project}
        elif tool_name == "notion_get_page":
            notion_id = state.extracted_entities.get("notion_ids", [state.query])[0]
            args = {"page_id_or_title": notion_id}
        elif tool_name == "notion_search_pages":
            cleaned = re.sub(r"^(?:search|find|check|look up|get)\s+(?:my\s+|in\s+)?notion\s*(?:for|about|regarding)?\s*", "", state.query, flags=re.IGNORECASE).strip()
            args = {"query": cleaned or state.query}
        elif tool_name == "notion_get_meeting_notes":
            args = {"limit": 3}
        elif tool_name == "notion_get_action_items":
            args = {"status": "all"}
        elif tool_name == "gmail_get_customer_escalations":
            sev = state.extracted_entities.get("severities", ["SEV-1"])[0]
            args = {"severity": sev}
        elif tool_name == "gmail_search_emails":
            gmail_q = _extract_gmail_query(state.query)
            args = {"query": gmail_q, "max_results": 8}
        elif tool_name == "gmail_check_pending_approvals":
            args = {}
        else:
            args = {}

        tool_exec = aggregator.execute_tool_sync(tool_name, args)
        state.mcp_results.append(tool_exec)

        # In live Gmail mode, also inspect recent inbox messages when keyword search ran
        # so differently-worded notices (e.g. closure/off-day) are still checked accurately.
        if tool_name == "gmail_search_emails" and args.get("query") != "in:inbox":
            from app.mcp_server.tools.gmail_tool import get_gmail_client
            if get_gmail_client().is_live:
                recent_exec = aggregator.execute_tool_sync(
                    "gmail_search_emails", {"query": "in:inbox", "max_results": 8}
                )
                state.mcp_results.append(recent_exec)

        # Record application sources
        app_name = f"MCP:{tool_exec.get('category', 'tool').upper()}"
        if app_name not in state.sources_used:
            state.sources_used.append(app_name)

    duration = (time.time() - start_time) * 1000
    state.log_node_execution(
        node_name="execute_mcp_tools",
        duration_ms=duration,
        details={
            "tools_executed": tools_to_run,
            "results_count": len(state.mcp_results),
        },
    )
    return state


def hybrid_node(state: AgentState) -> AgentState:
    """
    Node: Executes both Static RAG and MCP Tools for cross-domain synthesis.
    """
    start_time = time.time()
    # 1. Execute Static Policy Retrieval
    state = static_rag_node(state)
    # 2. Execute Live Application Data Retrieval
    state = mcp_tools_node(state)

    duration = (time.time() - start_time) * 1000
    state.log_node_execution(
        node_name="execute_hybrid_orchestrator",
        duration_ms=duration,
        details={"hybrid": True},
    )
    return state


def action_proposal_node(state: AgentState) -> AgentState:
    """
    Node: Drafts a confirmed work-update email (`gmail_send_email`) grounded in
    company policies or live Jira/Notion context without sending automatically.
    """
    start_time = time.time()

    if "actions.send_email" not in (state.permitted_actions or []):
        state.final_answer = (
            "You do not have permission (`actions.send_email`) to send emails through the "
            "company workspace. Contact your Company Admin if you need send access."
        )
        state.log_node_execution("action_proposal", (time.time() - start_time) * 1000, {"denied": True})
        return state

    from app.mcp_server.tools.org_context import get_org_runtime_context
    org_ctx = get_org_runtime_context()
    if org_ctx and org_ctx.get("strict_org_mode"):
        gmail_cfg = (org_ctx.get("credentials") or {}).get("gmail")
        if not gmail_cfg or not gmail_cfg.get("refresh_token"):
            state.final_answer = (
                "Your company has not connected a Gmail account yet. Ask a Company Admin to "
                "connect Company Gmail under **Integrations** before sending email updates."
            )
            state.log_node_execution("action_proposal", (time.time() - start_time) * 1000, {"not_connected": True})
            return state

    # Gather supporting facts if policy docs or live tools were also referenced
    if state.doc_filter or any(k in state.query.lower() for k in _POLICY_CLAUSE_KEYWORDS):
        state = static_rag_node(state)
    if state.target_tools:
        state = mcp_tools_node(state)

    recipients = state.extracted_entities.get("recipient_emails") or []
    org_gmail_addr = (
        (((org_ctx or {}).get("credentials") or {}).get("gmail") or {}).get("mailbox_email")
    )
    default_recipient = (
        recipients[0]
        if recipients
        else (state.company_email or org_gmail_addr or "company@easymark.local")
    )

    context_parts = []
    if state.rag_result and state.rag_result.get("answer"):
        context_parts.append(f"Policy Context:\n{state.rag_result['answer']}")
    for res in state.mcp_results or []:
        t_name = res.get("tool_name", "tool")
        content = res.get("content", [])
        text_body = content[0].get("text", "") if content else ""
        context_parts.append(f"[{t_name}]:\n{text_body[:2500]}")

    context_blob = "\n\n".join(context_parts)[:5000]
    subject = "Work Update"
    body = f"Hello Team,\n\n{state.resolved_query or state.query}\n"
    if context_parts:
        body += f"\nDetails:\n{context_blob[:1500]}\n"
    body += "\nBest regards,\nEasyMark Workspace"

    llm = get_rag_service().llm
    if llm.api_key and llm.api_key.strip().lower() not in ("mock", "test", "none", ""):
        prompt_msgs = [
            {
                "role": "system",
                "content": (
                    "Draft a concise, professional workplace update email in STRICT JSON format:\n"
                    '{"subject": "...", "body": "..."}\n'
                    "Rules:\n"
                    "- Include ONLY facts from the user's instruction and retrieved company context.\n"
                    "- Do not invent dates, numbers, or names.\n"
                    "- Output raw JSON only with keys 'subject' and 'body'."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"User Request: {state.resolved_query or state.query}\n"
                    f"Recipient: {default_recipient}\n\n"
                    f"Retrieved Context:\n{context_blob or 'None'}"
                ),
            },
        ]
        try:
            raw_draft = llm.generate_chat_completion(messages=prompt_msgs, temperature=0.1, max_tokens=500)
            match = re.search(r"\{[\s\S]*\}", raw_draft or "")
            if match:
                parsed = json.loads(match.group(0))
                if parsed.get("subject"):
                    subject = str(parsed["subject"]).strip()
                if parsed.get("body"):
                    body = str(parsed["body"]).strip()
        except Exception:
            pass

    state.proposed_action = {
        "tool_name": "gmail_send_email",
        "required_permission": "actions.send_email",
        "title": "Send work update email",
        "arguments": {
            "to": default_recipient,
            "subject": subject,
            "body": body,
        },
    }

    duration = (time.time() - start_time) * 1000
    state.log_node_execution(
        node_name="action_proposal",
        duration_ms=duration,
        details={"tool_name": "gmail_send_email", "to": default_recipient},
    )
    return state


def format_response_node(state: AgentState) -> AgentState:
    """
    Node: Synthesizes final grounded response and harmonizes citations.
    """
    start_time = time.time()

    # Fallback if evidence evaluation determined insufficient grounding
    if not state.evidence_valid and state.route != "direct_response":
        state.final_answer = (
            "The available company policy documents and workplace systems do not contain "
            "sufficient verified evidence to answer this question."
        )
    elif state.route == "direct_response":
        if state.intent == "greeting_or_general":
            state.final_answer = (
                "Hello! I am Company Intelligence AI, your enterprise knowledge assistant. "
                "I can answer questions regarding official company policies (HR rules, SLAs, Charter) "
                "and retrieve real-time operational data from Jira sprints, Notion specs, and Gmail customer escalations."
            )
        elif state.intent == "adversarial_trap" or state.intent == "out_of_domain":
            state.final_answer = (
                "The available company policy documents and workplace systems do not contain "
                "sufficient information to answer this question."
            )
        else:
            state.final_answer = (
                "The available company policy documents do not contain sufficient information to answer this question."
            )

    elif state.route == "action_proposal":
        if state.final_answer:
            pass
        elif state.proposed_action:
            args = state.proposed_action.get("arguments", {})
            state.final_answer = (
                f"I prepared an email draft to **{args.get('to')}** with subject "
                f"**\"{args.get('subject')}\"** using your company workspace data.\n\n"
                "Review or edit the draft below and click **Confirm & Send Email** to deliver it through your company Gmail."
            )

    elif state.route == "static_rag" and state.rag_result:
        state.final_answer = state.rag_result.get("answer", "")

    elif state.route == "mcp_tools" and state.mcp_results:
        synthesized = _synthesize_mcp_answer(state.resolved_query or state.query, state.mcp_results)
        if synthesized:
            state.final_answer = synthesized
        else:
            formatted_blocks = []
            for res in state.mcp_results:
                t_name = res.get("tool_name", "tool")
                content = res.get("content", [])
                text_body = content[0].get("text", "") if content else ""
                formatted_blocks.append(f"### Live Data from `{t_name}`:\n```json\n{text_body}\n```")

            state.final_answer = (
                "Here is the real-time operational data retrieved from our live workplace systems:\n\n"
                + "\n\n".join(formatted_blocks)
            )

    elif state.route == "hybrid":
        rag_answer = state.rag_result.get("answer", "") if state.rag_result else ""
        mcp_blocks = []
        for res in state.mcp_results:
            t_name = res.get("tool_name", "tool")
            content = res.get("content", [])
            text_body = content[0].get("text", "") if content else ""
            mcp_blocks.append(f"**Live System (`{t_name}`):**\n```json\n{text_body}\n```")

        state.final_answer = (
            f"**Policy Specification:**\n{rag_answer}\n\n"
            f"**Operational Cross-Correlation:**\n"
            + "\n\n".join(mcp_blocks)
        )

    duration = (time.time() - start_time) * 1000
    state.log_node_execution(
        node_name="format_response",
        duration_ms=duration,
        details={"sources_used": state.sources_used},
    )
    return state


def route_decision_edge(state: AgentState) -> str:
    """
    Conditional Routing Edge: Maps evaluated state route to the next graph node.
    """
    if state.route == "static_rag":
        return "static_rag"
    elif state.route == "mcp_tools":
        return "mcp_tools"
    elif state.route == "hybrid":
        return "hybrid"
    elif state.route == "action_proposal":
        return "action_proposal"
    else:
        return "direct_response"


def build_company_intelligence_graph() -> CompiledStateGraph:
    """
    Builds and compiles the complete multi-agent LangGraph workflow.
    Topology:
      evaluate_query -> [static_rag | mcp_tools | hybrid | action_proposal | direct_response]
                     -> evaluate_evidence -> format_response -> END
    """
    graph = StateGraph(state_schema=AgentState)

    # 1. Register Graph Nodes
    graph.add_node("evaluate_query", evaluate_query_node)
    graph.add_node("static_rag", static_rag_node)
    graph.add_node("mcp_tools", mcp_tools_node)
    graph.add_node("hybrid", hybrid_node)
    graph.add_node("action_proposal", action_proposal_node)
    graph.add_node("evaluate_evidence", evaluate_evidence_node)
    graph.add_node("format_response", format_response_node)

    # 2. Set Entry Point
    graph.set_entry_point("evaluate_query")

    # 3. Add Conditional Routing Edges
    graph.add_conditional_edges(
        source_node="evaluate_query",
        path=route_decision_edge,
        path_map={
            "static_rag": "static_rag",
            "mcp_tools": "mcp_tools",
            "hybrid": "hybrid",
            "action_proposal": "action_proposal",
            "direct_response": "evaluate_evidence",
        },
    )

    # 4. Connect Domain Retrieval Nodes to Evidence Evaluator
    graph.add_edge("static_rag", "evaluate_evidence")
    graph.add_edge("mcp_tools", "evaluate_evidence")
    graph.add_edge("hybrid", "evaluate_evidence")
    graph.add_edge("action_proposal", "evaluate_evidence")

    # 5. Connect Evidence Evaluator to Response Formatter
    graph.add_edge("evaluate_evidence", "format_response")

    # 6. Connect Final Node to END
    graph.add_edge("format_response", END)

    return graph.compile()
