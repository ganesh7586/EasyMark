"""
Agent Orchestrator Service.
High-level service interface for driving the LangGraph Question Evaluator,
Query Router, Multi-Agent workflow execution, and conversation memory persistence.
"""

from typing import Any, Dict, List, Optional
from app.agent.state import AgentState
from app.agent.evaluator import QuestionEvaluator, RoutingDecision
from app.agent.graph import build_company_intelligence_graph, CompiledStateGraph
from app.mcp_server.tools.org_context import org_runtime_scope
from app.memory.manager import MemoryManager, get_memory_manager


class AgentOrchestrator:
    """
    Main orchestration entrypoint for the Company Intelligence Agent.
    Coordinates query intake, graph initialization, execution, memory retrieval,
    and state persistence.
    """

    def __init__(
        self,
        graph: Optional[CompiledStateGraph] = None,
        memory_manager: Optional[MemoryManager] = None,
    ):
        self.graph = graph or build_company_intelligence_graph()
        self.evaluator = QuestionEvaluator()
        self.memory = memory_manager or get_memory_manager()

    def evaluate_query(self, query: str) -> RoutingDecision:
        """
        Fast evaluation and classification without full multi-node graph execution.
        Used for diagnostics, routing preview, and API intent introspection.
        """
        return self.evaluator.evaluate(query)

    def process_query(
        self,
        query: str,
        thread_id: Optional[str] = None,
        user_id: Optional[str] = "employee_default",
        org_id: str = "default_org",
        company_email: Optional[str] = None,
        permitted_actions: Optional[List[str]] = None,
    ) -> AgentState:
        """
        Executes the full LangGraph state machine for a user query with multi-turn
        memory retrieval, coreference resolution, and MongoDB checkpointing.

        Args:
            query: Employee's natural language question.
            thread_id: Optional session/thread identifier.
            user_id: Identifier for audit and personalization.

        Returns:
            Final AgentState containing answer, citations, evidence, and execution trace.
        """
        clean_query = query.strip()
        uid = user_id or "employee_default"

        # 1. Load prior conversation context and accumulated entities from MongoDB
        turn_index, history, accumulated_entities = self.memory.load_thread_context(thread_id)

        # 2. Contextual Coreference Resolution (resolving "it", "that blocker", etc.)
        resolved_query = self.memory.resolve_coreferences(clean_query, accumulated_entities, history)
        has_resolution = resolved_query != clean_query

        # 3. Construct Initial AgentState with conversation memory
        initial_state = AgentState(
            query=clean_query,
            resolved_query=resolved_query if has_resolution else None,
            thread_id=thread_id,
            user_id=uid,
            org_id=org_id,
            company_email=company_email,
            permitted_actions=(
                permitted_actions
                if permitted_actions is not None
                else ["actions.send_email", "actions.write_jira", "actions.write_notion"]
            ),
            turn_index=turn_index,
            conversation_history=history,
            accumulated_entities=accumulated_entities,
        )

        # 4. Invoke LangGraph multi-agent workflow
        final_state = self.graph.invoke(initial_state)

        # 5. Persist State Checkpoint into MongoDB & Record Runtime Telemetry
        if thread_id:
            self.memory.record_turn(thread_id, uid, final_state)

        self.memory.db.record_query_telemetry(
            route=final_state.route or "unknown",
            intent=final_state.intent or "unknown",
            latency_ms=final_state.latency_ms,
            grounding_score=final_state.grounding_score,
            evidence_valid=final_state.evidence_valid,
        )

        return final_state

    def stream_query(
        self,
        query: str,
        thread_id: Optional[str] = None,
        user_id: Optional[str] = "employee_default",
        org_id: str = "default_org",
        company_email: Optional[str] = None,
        permitted_actions: Optional[List[str]] = None,
        org_credentials: Optional[Dict[str, Any]] = None,
        strict_org_mode: bool = False,
    ):
        """
        Yields Server-Sent Events (SSE) in real-time:
        - event: metadata
        - event: chunk (true live token stream for RAG routes when LLM streams)
        - event: citations
        - event: trace
        - event: done
        """
        import json
        import time
        from app.agent.evaluator import evaluate_query_node
        from app.agent.validator import evaluate_evidence_node
        from app.agent.graph import get_rag_service

        start_time = time.time()
        clean_query = query.strip()
        uid = user_id or "employee_default"

        # 1. Load context & resolve coreferences
        turn_index, history, accumulated_entities = self.memory.load_thread_context(thread_id)
        resolved_query = self.memory.resolve_coreferences(clean_query, accumulated_entities, history)
        has_resolution = resolved_query != clean_query

        initial_state = AgentState(
            query=clean_query,
            resolved_query=resolved_query if has_resolution else None,
            thread_id=thread_id,
            user_id=uid,
            org_id=org_id,
            company_email=company_email,
            permitted_actions=(
                permitted_actions
                if permitted_actions is not None
                else ["actions.send_email", "actions.write_jira", "actions.write_notion"]
            ),
            turn_index=turn_index,
            conversation_history=history,
            accumulated_entities=accumulated_entities,
        )

        # 2. Evaluate routing intent first so metadata emits immediately
        routed_state = evaluate_query_node(initial_state)

        if routed_state.route == "static_rag":
            meta = {
                "query": clean_query,
                "resolved_query": routed_state.resolved_query,
                "route": routed_state.route,
                "intent": routed_state.intent,
                "confidence": routed_state.confidence,
                "turn_index": routed_state.turn_index,
                "thread_id": thread_id,
            }
            yield f"event: metadata\ndata: {json.dumps(meta)}\n\n"

            # True streaming for Static RAG via vector search + Groq SSE tokens
            rag_start = time.time()
            rag_service = get_rag_service()
            ctx = rag_service.prepare_streaming_context(
                query_text=routed_state.query,
                top_k=4,
                doc_filter=routed_state.doc_filter,
            )

            answer_parts: List[str] = []
            if ctx.get("early_answer"):
                token = ctx["early_answer"]
                answer_parts.append(token)
                yield f"event: chunk\ndata: {json.dumps({'token': token})}\n\n"
            else:
                for token in rag_service.llm.stream_chat_completion(
                    messages=ctx["messages"],
                    temperature=0.1,
                    max_tokens=800,
                ):
                    answer_parts.append(token)
                    yield f"event: chunk\ndata: {json.dumps({'token': token})}\n\n"

            full_answer = "".join(answer_parts)
            rag_result = rag_service._build_rag_result(
                clean_query=routed_state.query,
                answer_text=full_answer,
                retrieved_chunks=ctx.get("retrieved_chunks", []),
                sources_set=ctx.get("sources_set", set()),
                start_time=rag_start,
            )
            routed_state.rag_result = {
                "answer": rag_result.answer,
                "citations": rag_result.citations,
                "sources_used": rag_result.sources_used,
                "retrieved_chunks_count": rag_result.retrieved_chunks_count,
                "latency_ms": rag_result.latency_ms,
                "model": rag_result.model,
            }
            routed_state.citations.extend(rag_result.citations)
            for src in rag_result.sources_used:
                if src not in routed_state.sources_used:
                    routed_state.sources_used.append(src)
            routed_state.log_node_execution(
                node_name="execute_static_rag",
                duration_ms=(time.time() - rag_start) * 1000,
                details={
                    "retrieved_chunks": rag_result.retrieved_chunks_count,
                    "citations_found": len(rag_result.citations),
                    "sources": rag_result.sources_used,
                    "streamed": True,
                },
            )
            routed_state.final_answer = full_answer
            final_state = evaluate_evidence_node(routed_state)
            final_state.log_node_execution(
                node_name="format_response",
                duration_ms=0.1,
                details={"sources_used": final_state.sources_used},
            )
            final_state.latency_ms = round((time.time() - start_time) * 1000, 2)
        else:
            # MCP tools / hybrid / action_proposal / direct_response via compiled state graph
            with org_runtime_scope(
                org_id=org_id,
                credentials=org_credentials,
                company_email=company_email,
                strict_org_mode=strict_org_mode,
            ):
                final_state = self.graph.invoke(initial_state)

            meta = {
                "query": clean_query,
                "resolved_query": final_state.resolved_query,
                "route": final_state.route or "direct_synthesis",
                "intent": final_state.intent,
                "confidence": final_state.confidence,
                "turn_index": final_state.turn_index,
                "thread_id": thread_id,
            }
            yield f"event: metadata\ndata: {json.dumps(meta)}\n\n"

            full_answer = final_state.final_answer or ""
            words = full_answer.split(" ")
            for i, word in enumerate(words):
                token = word + (" " if i < len(words) - 1 else "")
                yield f"event: chunk\ndata: {json.dumps({'token': token})}\n\n"

        # Emit Citations Event
        cite_payload = {
            "citations": final_state.citations,
            "structured_citations": final_state.structured_citations,
            "grounding_score": final_state.grounding_score,
            "evidence_valid": final_state.evidence_valid,
        }
        yield f"event: citations\ndata: {json.dumps(cite_payload)}\n\n"

        # Emit Proposed Action Event (if a confirmed write action draft was created)
        if final_state.proposed_action:
            yield f"event: action\ndata: {json.dumps(final_state.proposed_action)}\n\n"

        # Emit Execution Trace Event
        yield f"event: trace\ndata: {json.dumps({'execution_trace': final_state.execution_trace})}\n\n"

        # Record checkpoint & telemetry in MongoDB
        if thread_id:
            self.memory.record_turn(thread_id, uid, final_state)

        latency = round((time.time() - start_time) * 1000, 2)
        self.memory.db.record_query_telemetry(
            route=final_state.route or "unknown",
            intent=final_state.intent or "unknown",
            latency_ms=latency,
            grounding_score=final_state.grounding_score,
            evidence_valid=final_state.evidence_valid,
        )

        # Emit Done Event
        yield f"event: done\ndata: {json.dumps({'latency_ms': latency, 'thread_id': thread_id})}\n\n"

    def get_thread_history(self, thread_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        """Retrieve full conversation turn history for a thread."""
        return self.memory.get_thread_history(thread_id, limit=limit)

    def clear_thread(self, thread_id: str) -> int:
        """Clear all conversation checkpoints and memory for a thread."""
        return self.memory.delete_thread(thread_id)


_agent_orchestrator_instance: Optional[AgentOrchestrator] = None


def get_agent_orchestrator() -> AgentOrchestrator:
    """Singleton factory for AgentOrchestrator."""
    global _agent_orchestrator_instance
    if _agent_orchestrator_instance is None:
        _agent_orchestrator_instance = AgentOrchestrator()
    return _agent_orchestrator_instance
