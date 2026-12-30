"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Bot,
  Cpu,
  FilePlus2,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { formatRelativeTime } from "@/lib/utils";

interface RetrievedSource {
  chunkId: string;
  title: string;
  category: string;
  sourceType: string;
  excerpt: string;
  score: number;
}

interface AgentTrace {
  agent: string;
  status: string;
  durationMs: number;
  summary: string;
}

interface ChatMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  agentsUsed?: string[];
  agentTraces?: AgentTrace[];
  sources?: RetrievedSource[];
  metadata?: {
    intent?: string;
    latencyMs?: number;
    embeddingModel?: string;
    embeddingProvider?: string;
    llmProvider?: string;
    vectorBackend?: string;
  };
}

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

interface KnowledgeDocSummary {
  id: string;
  slug: string;
  title: string;
  category: string;
  sourceType: string;
  visibility: string;
  _count: { chunks: number };
}

export default function AIAssistantPage() {
  const { user, loading: authLoading } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [docs, setDocs] = useState<KnowledgeDocSummary[]>([]);

  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Admin ingest modal state
  const [showIngest, setShowIngest] = useState(false);
  const [ingestSlug, setIngestSlug] = useState("");
  const [ingestTitle, setIngestTitle] = useState("");
  const [ingestCategory, setIngestCategory] = useState("POTHOLE");
  const [ingestVisibility, setIngestVisibility] = useState("PUBLIC");
  const [ingestContent, setIngestContent] = useState("");
  const [ingesting, setIngesting] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadSidebar = useCallback(async () => {
    if (!user) return;
    const [cRes, kRes] = await Promise.all([
      fetch("/api/ai/conversations", { cache: "no-store" }),
      fetch("/api/ai/knowledge", { cache: "no-store" }),
    ]);
    if (cRes.ok) setConversations((await cRes.json()).conversations ?? []);
    if (kRes.ok) setDocs((await kRes.json()).documents ?? []);
  }, [user]);

  useEffect(() => {
    loadSidebar();
  }, [loadSidebar]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function selectConversation(id: string) {
    setError(null);
    setActiveConvId(id);
    const res = await fetch(`/api/ai/conversations/${id}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const loaded: ChatMessage[] = (data.conversation?.messages ?? []).map(
      (m: {
        id: string;
        role: "USER" | "ASSISTANT";
        content: string;
        agentsUsed?: string | null;
        sourcesJson?: string | null;
        metadataJson?: string | null;
      }) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        agentsUsed: m.agentsUsed ? JSON.parse(m.agentsUsed) : undefined,
        sources: m.sourcesJson ? JSON.parse(m.sourcesJson) : undefined,
        metadata: m.metadataJson ? JSON.parse(m.metadataJson) : undefined,
      })
    );
    setMessages(loaded);
  }

  function startNewChat() {
    setActiveConvId(undefined);
    setMessages([]);
    setError(null);
  }

  async function sendQuestion(promptText?: string) {
    const q = (promptText ?? question).trim();
    if (!q || sending) return;
    setError(null);
    setSending(true);
    if (!promptText) setQuestion("");

    const tempUserMsg: ChatMessage = {
      id: `tmp-u-${Date.now()}`,
      role: "USER",
      content: q,
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, conversationId: activeConvId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Assistant request failed.");
        return;
      }

      setActiveConvId(data.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          id: `tmp-a-${Date.now()}`,
          role: "ASSISTANT",
          content: data.answer,
          agentsUsed: data.agentsUsed,
          agentTraces: data.agentTraces,
          sources: data.sources,
          metadata: { intent: data.intent, ...data.metadata },
        },
      ]);
      loadSidebar();
    } catch {
      setError("Network error contacting Multi-Agent RAG assistant.");
    } finally {
      setSending(false);
    }
  }

  async function handleIngestSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIngesting(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/knowledge/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: ingestSlug,
          title: ingestTitle,
          category: ingestCategory,
          sourceType: "GUIDELINE",
          visibility: ingestVisibility,
          content: ingestContent,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Ingestion failed.");
        return;
      }
      setShowIngest(false);
      setIngestSlug("");
      setIngestTitle("");
      setIngestContent("");
      loadSidebar();
    } finally {
      setIngesting(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500">
        Loading AI Assistant...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="cp-card p-8">
          <Bot className="h-10 w-10 text-brand-600 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-slate-950">
            Sign in to use the Multi-Agent AI Assistant
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Ask questions about your reports, maintenance procedures, or municipal analytics with role-enforced RAG.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/login" className="cp-btn-primary">Sign in</Link>
            <Link href="/register" className="cp-btn-secondary">Register</Link>
          </div>
        </div>
      </div>
    );
  }

  const samplePrompts =
    user.role === "ADMIN"
      ? [
          "Why are infrastructure reports concentrated in hotspots right now?",
          "Summarize citywide pothole and water leak statistics.",
          "What is the standard procedure for repairing a water main leak?",
        ]
      : user.role === "STAFF"
      ? [
          "What is the status of my assigned tasks?",
          "What is the SOP for repairing a pothole?",
          "What are the internal field escalation rules?",
        ]
      : [
          "What is the status of my submitted reports?",
          "How are potholes repaired and what is the target SLA?",
          "What should I know about storm drainage maintenance?",
        ];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
      <div className="grid lg:grid-cols-4 gap-6 items-start">
        {/* Sidebar */}
        <aside className="cp-card p-4 space-y-5 lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Sparkles className="h-4 w-4 text-brand-600" />
              Multi-Agent RAG
            </div>
            <button onClick={startNewChat} className="cp-btn-secondary py-1.5 px-2.5 text-xs">
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Conversations
            </div>
            {conversations.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">No saved conversations yet.</div>
            ) : (
              <div className="space-y-1 max-h-56 overflow-y-auto">
                {conversations.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => selectConversation(c.id)}
                    className={`w-full text-left rounded-xl px-3 py-2 text-xs transition ${
                      activeConvId === c.id
                        ? "bg-brand-50 text-brand-700 font-semibold"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="line-clamp-1">{c.title}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {formatRelativeTime(c.updatedAt)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <BookOpen className="h-3 w-3" />
                Knowledge Base ({docs.length})
              </span>
              {user.role === "ADMIN" && (
                <button
                  onClick={() => setShowIngest((v) => !v)}
                  className="text-[11px] font-semibold text-brand-600 hover:underline flex items-center gap-1"
                >
                  <FilePlus2 className="h-3 w-3" />
                  Ingest
                </button>
              )}
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {docs.map((d) => (
                <div
                  key={d.id}
                  className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700"
                >
                  <div className="font-medium line-clamp-1">{d.title}</div>
                  <div className="text-[10px] text-slate-400">
                    {d.category} · {d._count.chunks} chunks · {d.visibility}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Chat Area */}
        <section className="lg:col-span-3 cp-card flex flex-col min-h-[640px]">
          {/* Header */}
          <div className="border-b border-slate-100 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-slate-950 flex items-center gap-2">
                <Bot className="h-5 w-5 text-brand-600" />
                CivicPulse Multi-Agent Assistant
              </h1>
              <p className="text-xs text-slate-500">
                Coordinator · Report Analysis · Knowledge RAG · Maintenance · Citizen Support · Analytics
              </p>
            </div>
            <span className="rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-700">
              Role Scope: {user.role}
            </span>
          </div>

          {/* Admin Knowledge Ingest Form */}
          {showIngest && user.role === "ADMIN" && (
            <form
              onSubmit={handleIngestSubmit}
              className="border-b border-slate-200 bg-slate-50/70 p-5 space-y-3"
            >
              <div className="text-xs font-bold text-slate-900">
                Ingest New Knowledge Document (Admin Only)
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="slug-name (lowercase-hyphens)"
                  value={ingestSlug}
                  onChange={(e) => setIngestSlug(e.target.value)}
                  className="cp-input py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Document Title"
                  value={ingestTitle}
                  onChange={(e) => setIngestTitle(e.target.value)}
                  className="cp-input py-2 text-xs"
                />
                <select
                  value={ingestCategory}
                  onChange={(e) => setIngestCategory(e.target.value)}
                  className="cp-input py-2 text-xs"
                >
                  <option value="POTHOLE">POTHOLE</option>
                  <option value="WATER_LEAK">WATER_LEAK</option>
                  <option value="DRAINAGE">DRAINAGE</option>
                  <option value="STREETLIGHT">STREETLIGHT</option>
                  <option value="SANITATION">SANITATION</option>
                  <option value="GENERAL">GENERAL</option>
                </select>
                <select
                  value={ingestVisibility}
                  onChange={(e) => setIngestVisibility(e.target.value)}
                  className="cp-input py-2 text-xs"
                >
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="STAFF_ONLY">STAFF_ONLY</option>
                  <option value="ADMIN_ONLY">ADMIN_ONLY</option>
                </select>
              </div>
              <textarea
                required
                minLength={20}
                rows={3}
                placeholder="Paste guideline or SOP text to chunk and embed..."
                value={ingestContent}
                onChange={(e) => setIngestContent(e.target.value)}
                className="cp-input text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowIngest(false)}
                  className="cp-btn-secondary py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={ingesting} className="cp-btn-primary py-1.5 text-xs">
                  {ingesting ? "Chunking & Embedding..." : "Ingest Document"}
                </button>
              </div>
            </form>
          )}

          {/* Error Banner */}
          {error && (
            <div className="mx-6 mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[540px]">
            {messages.length === 0 ? (
              <div className="py-10 text-center space-y-5">
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 mx-auto">
                  <Cpu className="h-6 w-6" />
                </div>
                <div className="max-w-md mx-auto">
                  <h2 className="text-base font-bold text-slate-900">
                    Ask CivicPulse AI
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Your question is routed by the Coordinator Agent to specialized agents and grounded in real database records and vector-retrieved guidelines.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
                  {samplePrompts.map((p) => (
                    <button
                      key={p}
                      onClick={() => sendQuestion(p)}
                      className="rounded-xl border border-slate-200 bg-slate-50 hover:border-brand-300 hover:bg-brand-50/40 px-3.5 py-2 text-xs text-slate-700 transition text-left"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-3 ${m.role === "USER" ? "justify-end" : "justify-start"}`}
                >
                  {m.role === "ASSISTANT" && (
                    <div className="h-8 w-8 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] space-y-3 ${
                      m.role === "USER"
                        ? "rounded-2xl bg-brand-600 text-white px-4 py-3 text-sm"
                        : "rounded-2xl border border-slate-200 bg-slate-50/60 px-5 py-4 text-sm text-slate-800"
                    }`}
                  >
                    <div className="whitespace-pre-line leading-relaxed">{m.content}</div>

                    {/* Agent Activity Pills */}
                    {m.role === "ASSISTANT" && m.agentsUsed && m.agentsUsed.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                            Agents:
                          </span>
                          {m.agentsUsed.map((ag) => (
                            <span
                              key={ag}
                              className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-brand-700"
                            >
                              {ag}
                            </span>
                          ))}
                        </div>

                        {/* Retrieved Knowledge Sources */}
                        {m.sources && m.sources.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Retrieved Sources ({m.sources.length}):
                            </div>
                            <div className="grid gap-1.5">
                              {m.sources.map((s, idx) => (
                                <div
                                  key={s.chunkId}
                                  className="rounded-lg bg-white border border-slate-200 p-2.5 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                                    <span>
                                      [S{idx + 1}] {s.title}
                                    </span>
                                    <span className="text-[10px] text-emerald-700 font-bold">
                                      {Math.round(s.score * 100)}% match
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-600 line-clamp-2">
                                    {s.excerpt}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {m.metadata && (
                          <div className="text-[10px] text-slate-400 flex flex-wrap gap-x-3">
                            <span>Intent: {m.metadata.intent}</span>
                            <span>Vector: {m.metadata.vectorBackend}</span>
                            <span>Emb: {m.metadata.embeddingProvider}</span>
                            <span>LLM: {m.metadata.llmProvider}</span>
                            <span>{m.metadata.latencyMs}ms</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {m.role === "USER" && (
                    <div className="h-8 w-8 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <div className="h-8 w-8 rounded-xl bg-brand-100 text-brand-600 flex items-center justify-center">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <span>Coordinator Agent is orchestrating specialists & vector retrieval...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            className="border-t border-slate-100 p-4 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about report status, repair SOPs, duplicates, or citywide hotspots..."
              className="cp-input flex-1"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={sending || !question.trim()}
              className="cp-btn-primary px-5"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
