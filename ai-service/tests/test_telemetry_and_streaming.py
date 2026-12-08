"""
Tests for live runtime telemetry aggregation, dynamic doc citations (.md/.txt),
insufficient-evidence citation guard, streaming RAG events, and Gmail live client paths.
"""

import mongomock
import pytest

from app.agent.orchestrator import AgentOrchestrator
from app.core.database import DatabaseManager
from app.core.llm import GroqClient
from app.ingestion.embedder import EmbeddedChunk, LocalEmbeddingService
from app.mcp_server.tools.gmail_tool import GmailClient
from app.memory.manager import MemoryManager
from app.rag.rag_service import StaticRAGService


class TestTelemetryAnalytics:
    """Tests DatabaseManager runtime telemetry recording and aggregation."""

    def setup_method(self):
        mock_client = mongomock.MongoClient()
        self.db = DatabaseManager(uri=None, db_name="test_telemetry_db", client=mock_client)
        self.db.init_indexes()

    def test_empty_telemetry_summary(self):
        summary = self.db.get_analytics_summary()
        assert summary["total_queries"] == 0
        assert summary["average_latency_ms"] == 0.0
        assert summary["p50_latency_ms"] == 0.0
        assert summary["route_counts"]["static_rag"] == 0

    def test_recorded_telemetry_aggregation(self):
        self.db.record_query_telemetry("static_rag", "static_policy_inquiry", 20.0, 0.95, True)
        self.db.record_query_telemetry("mcp_tools", "live_ops_inquiry", 40.0, 0.90, True)
        self.db.record_query_telemetry("hybrid", "cross_domain_hybrid", 60.0, 0.98, True)

        summary = self.db.get_analytics_summary()
        assert summary["total_queries"] == 3
        assert summary["average_latency_ms"] == 40.0
        assert summary["p50_latency_ms"] == 40.0
        assert summary["validated_responses_pct"] == 100.0
        assert summary["route_counts"]["static_rag"] == 1
        assert summary["route_counts"]["mcp_tools"] == 1
        assert summary["route_counts"]["hybrid"] == 1


class TestDynamicCitationsAndStreaming:
    """Tests .md/.txt citation parsing, refusal citation guard, and streaming orchestrator."""

    def test_extract_citations_markdown_and_text(self):
        mock_client = mongomock.MongoClient()
        db = DatabaseManager(uri=None, db_name="test_cit_db", client=mock_client)
        rag = StaticRAGService(db_manager=db, llm_client=GroqClient(api_key=None))

        text = (
            "Hardware MFA is required [security_sop.md, Page 1]. "
            "See also [onboarding_guide.txt, Page 2]."
        )
        cits = rag._extract_citations_from_text(text)
        assert cits == [
            {"doc_name": "security_sop.md", "page_number": 1},
            {"doc_name": "onboarding_guide.txt", "page_number": 2},
        ]

    def test_refusal_does_not_attach_fallback_citation(self):
        mock_client = mongomock.MongoClient()
        db = DatabaseManager(uri=None, db_name="test_refusal_db", client=mock_client)
        db.init_indexes()
        embedder = LocalEmbeddingService.get_instance()
        txt = "Core collaboration hours are 10:00 to 16:00 IST Monday through Friday."
        emb = embedder.embed_text(txt)
        db.insert_chunks([
            EmbeddedChunk(
                chunk_id="hr::p1::c000",
                doc_name="Company_HR_and_Work_Rules.pdf",
                page_number=1,
                chunk_index=0,
                text=txt,
                char_count=len(txt),
                doc_sha256="h1",
                chunk_sha256="c1",
                embedding=emb,
                embedding_dim=len(emb),
                embedding_model="all-MiniLM-L6-v2",
                metadata={},
            )
        ])

        rag = StaticRAGService(db_manager=db, llm_client=GroqClient(api_key=None))
        result = rag._build_rag_result(
            clean_query="What is the office pet policy?",
            answer_text="The available company policy documents do not contain sufficient information to answer this question.",
            retrieved_chunks=[{"doc_name": "Company_HR_and_Work_Rules.pdf", "page_number": 1}],
            sources_set={"Company_HR_and_Work_Rules.pdf"},
            start_time=0.0,
        )
        assert result.citations == []

    def test_orchestrator_stream_query_emits_all_events_and_records_telemetry(self):
        mock_client = mongomock.MongoClient()
        db = DatabaseManager(uri=None, db_name="test_stream_db", client=mock_client)
        db.init_indexes()
        memory = MemoryManager(db_manager=db)
        orchestrator = AgentOrchestrator(memory_manager=memory)

        events = list(orchestrator.stream_query("What are the core collaboration hours?", thread_id="t_stream"))
        joined = "".join(events)
        assert "event: metadata" in joined
        assert "event: chunk" in joined
        assert "event: citations" in joined
        assert "event: trace" in joined
        assert "event: done" in joined

        summary = db.get_analytics_summary()
        assert summary["total_queries"] == 1
        assert summary["route_counts"]["static_rag"] == 1


class TestGmailLiveClientFallback:
    """Tests GmailClient live credential detection and safe error paths."""

    def test_gmail_live_mode_handles_failed_token_exchange(self, monkeypatch):
        client = GmailClient(
            client_id="fake_id",
            client_secret="fake_secret",
            refresh_token="fake_refresh",
        )
        assert client.is_live is True
        monkeypatch.setattr(client, "_get_access_token", lambda: None)
        res = client.get_thread("GMAIL-THREAD-001")
        assert "error" in res
        assert client.search_emails("timeout") == []
