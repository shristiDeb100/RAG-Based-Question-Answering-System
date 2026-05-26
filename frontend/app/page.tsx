"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import axios from "axios";

// ── Types ──────────────────────────────────────────────────────────────────────
interface Message {
  id: string;
  type: "user" | "assistant";
  content: string;
  timestamp: Date;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
  uploadedDoc: string | null;
}

interface UploadResponse { message: string; pages: number; filename: string; }
interface QueryResponse  { answer: string; sources?: Array<{ content: string }>; }

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// ── Tiny SVG icons ─────────────────────────────────────────────────────────────
const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);
const ChatBubbleIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
  </svg>
);
const DocIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
  </svg>
);
const PaperclipIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
  </svg>
);
const SendIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>
  </svg>
);
const TrashIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
  </svg>
);
const SidebarIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/>
  </svg>
);

// ── Main component ─────────────────────────────────────────────────────────────
export default function Home() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [documentCount, setDocumentCount] = useState(0);
  const [backendOnline, setBackendOnline] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inlineFileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // active session derived value
  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null;
  const messages = activeSession?.messages ?? [];

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);

  // ── Backend health ────────────────────────────────────────────────────────────
  const fetchDocumentCount = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/documents/count`);
      setDocumentCount(res.data.document_count);
      setBackendOnline(true);
    } catch { setBackendOnline(false); }
  }, []);

  useEffect(() => {
    fetchDocumentCount();
    const iv = setInterval(fetchDocumentCount, 5000);
    return () => clearInterval(iv);
  }, [fetchDocumentCount]);

  // ── Session helpers ───────────────────────────────────────────────────────────
  const createSession = useCallback((firstMsg?: string, doc?: string): ChatSession => {
    const id = Date.now().toString();
    const session: ChatSession = {
      id,
      title: firstMsg ? firstMsg.slice(0, 40) : "New Chat",
      messages: [],
      createdAt: new Date(),
      uploadedDoc: doc ?? null,
    };
    setSessions((prev) => [session, ...prev]);
    setActiveSessionId(id);
    return session;
  }, []);

  const updateSession = useCallback((id: string, updater: (s: ChatSession) => ChatSession) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? updater(s) : s)));
  }, []);

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeSessionId === id) setActiveSessionId(next[0]?.id ?? null);
      return next;
    });
  }, [activeSessionId]);

  const addMessage = useCallback((sessionId: string, msg: Message) => {
    updateSession(sessionId, (s) => ({
      ...s,
      messages: [...s.messages, msg],
      title: s.messages.length === 0 && msg.type === "user" ? msg.content.slice(0, 40) : s.title,
    }));
  }, [updateSession]);

  // ── File upload ───────────────────────────────────────────────────────────────
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith(".pdf")) {
      alert("Please upload a PDF file only.");
      return;
    }
    setUploading(true);
    // ensure there's an active session
    let sid = activeSessionId;
    if (!sid) { const s = createSession(undefined, file.name); sid = s.id; }
    else { updateSession(sid, (s) => ({ ...s, uploadedDoc: file.name })); }

    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await axios.post<UploadResponse>(`${API_BASE_URL}/upload`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      addMessage(sid, {
        id: Date.now().toString(), type: "assistant",
        content: `✅ **${file.name}** uploaded — ${res.data.pages} pages indexed and ready to search.`,
        timestamp: new Date(),
      });
      fetchDocumentCount();
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { detail?: string } }; message?: string };
      addMessage(sid, {
        id: Date.now().toString(), type: "assistant",
        content: `❌ Upload failed: ${ax.response?.data?.detail ?? ax.message ?? "Unknown error"}`,
        timestamp: new Date(),
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (inlineFileInputRef.current) inlineFileInputRef.current.value = "";
    }
  };

  // ── Send query ────────────────────────────────────────────────────────────────
  const handleSendQuery = async () => {
    if (!query.trim() || loading) return;
    const text = query.trim();
    setQuery("");

    let sid = activeSessionId;
    if (!sid) { const s = createSession(text); sid = s.id; }

    addMessage(sid, { id: Date.now().toString(), type: "user", content: text, timestamp: new Date() });
    setLoading(true);

    try {
      const res = await axios.post<QueryResponse>(`${API_BASE_URL}/query`, { question: text });
      addMessage(sid, {
        id: (Date.now() + 1).toString(), type: "assistant",
        content: res.data.answer, timestamp: new Date(),
      });
    } catch (err: unknown) {
      const ax = err as { response?: { data?: { detail?: string } }; message?: string };
      addMessage(sid, {
        id: (Date.now() + 1).toString(), type: "assistant",
        content: `❌ Error: ${ax.response?.data?.detail ?? ax.message ?? "Failed to get response"}`,
        timestamp: new Date(),
      });
    } finally { setLoading(false); }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSendQuery(); }
  };

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "#ececec" }}>

      {/* ── Sidebar ── */}
      <aside
        className="flex flex-col flex-shrink-0 transition-all duration-300 overflow-hidden"
        style={{
          width: sidebarOpen ? "260px" : "0px",
          background: "#e3e3e3",
          borderRight: "1px solid #d4d4d4",
        }}
      >
        <div className="flex flex-col h-full min-w-[260px]">
          {/* top actions */}
          <div className="flex items-center justify-between px-3 pt-4 pb-2">
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-1.5 rounded-lg hover:bg-black/10 text-[#555] transition-colors"
              title="Close sidebar"
            >
              <SidebarIcon />
            </button>
            <button
              onClick={() => { createSession(); }}
              className="p-1.5 rounded-lg hover:bg-black/10 text-[#555] transition-colors"
              title="New chat"
            >
              <PlusIcon />
            </button>
          </div>

          {/* status pill */}
          <div className="px-3 pb-2">
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-full text-xs"
              style={{ background: backendOnline ? "rgba(34,197,94,0.12)" : "rgba(239,68,68,0.12)",
                       color: backendOnline ? "#16a34a" : "#dc2626" }}>
              <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ background: backendOnline ? "#22c55e" : "#ef4444" }} />
              {backendOnline ? `${documentCount} chunks indexed` : "Backend offline"}
            </div>
          </div>

          {/* history label */}
          <p className="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#999]">
            History
          </p>

          {/* session list */}
          <div className="flex-1 overflow-y-auto px-2 space-y-0.5">
            {sessions.length === 0 && (
              <p className="px-3 py-2 text-xs text-[#aaa]">No chats yet</p>
            )}
            {sessions.map((s) => (
              <div
                key={s.id}
                onClick={() => setActiveSessionId(s.id)}
                className="group flex items-start gap-2 px-3 py-2 rounded-xl cursor-pointer transition-colors"
                style={{
                  background: s.id === activeSessionId ? "rgba(0,0,0,0.09)" : "transparent",
                }}
                onMouseEnter={(e) => { if (s.id !== activeSessionId) (e.currentTarget as HTMLDivElement).style.background = "rgba(0,0,0,0.05)"; }}
                onMouseLeave={(e) => { if (s.id !== activeSessionId) (e.currentTarget as HTMLDivElement).style.background = "transparent"; }}
              >
                <span className="mt-0.5 text-[#777] flex-shrink-0"><ChatBubbleIcon /></span>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] text-[#333] truncate font-medium">{s.title}</p>
                  {s.uploadedDoc && (
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[#888]"><DocIcon /></span>
                      <span className="text-[11px] text-[#888] truncate">{s.uploadedDoc}</span>
                    </div>
                  )}
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteSession(s.id); }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/10 text-[#999] transition-all flex-shrink-0"
                >
                  <TrashIcon />
                </button>
              </div>
            ))}
          </div>

          {/* footer */}
          <div className="px-4 py-3 border-t border-black/10">
            <p className="text-[11px] text-[#aaa] text-center">Powered by Mistral AI + LangChain</p>
          </div>
        </div>
      </aside>

      {/* ── Main area ── */}
      <main className="flex-1 flex flex-col min-w-0 relative">

        {/* top bar */}
        <div className="flex items-center gap-2 px-4 py-3 flex-shrink-0">
          {!sidebarOpen && (
            <>
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg hover:bg-black/10 text-[#555] transition-colors"
                title="Open sidebar"
              >
                <SidebarIcon />
              </button>
              <button
                onClick={() => createSession()}
                className="p-1.5 rounded-lg hover:bg-black/10 text-[#555] transition-colors"
                title="New chat"
              >
                <PlusIcon />
              </button>
            </>
          )}
        </div>

        {/* messages or welcome */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {messages.length === 0 ? (
            /* ── Welcome screen ── */
            <div className="flex flex-col items-center justify-center h-full pb-32">
              <h1 className="text-[28px] font-bold text-[#1a1a1a] mb-8 tracking-tight">
                What can I help with?
              </h1>
              {/* input box shown in center when empty */}
              <div className="w-full max-w-[680px]">
                <div className="rounded-2xl shadow-sm overflow-hidden"
                  style={{ background: "#fff", border: "1px solid #e0e0e0" }}>
                  <textarea
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask anything"
                    rows={2}
                    className="w-full px-5 pt-4 pb-2 text-[15px] text-[#1a1a1a] placeholder-[#aaa] resize-none focus:outline-none"
                    style={{ background: "transparent", minHeight: "60px", maxHeight: "160px" }}
                    onInput={(e) => {
                      const t = e.target as HTMLTextAreaElement;
                      t.style.height = "60px";
                      t.style.height = Math.min(t.scrollHeight, 160) + "px";
                    }}
                  />
                  {/* toolbar row */}
                  <div className="flex items-center justify-between px-4 pb-3 pt-1">
                    <div className="flex items-center gap-1">
                      {/* attach */}
                      <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[13px] text-[#555] hover:bg-black/06 cursor-pointer transition-colors"
                        style={{ background: "rgba(0,0,0,0.04)" }}>
                        <PaperclipIcon />
                        <input ref={inlineFileInputRef} type="file" accept=".pdf"
                          onChange={handleFileUpload} disabled={uploading} className="hidden" />
                      </label>
                      {/* doc search pill */}
                      <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[13px] text-[#555]"
                        style={{ background: "rgba(0,0,0,0.04)" }}>
                        <DocIcon />
                        <span>Doc Search</span>
                      </span>
                      {uploading && (
                        <span className="text-[12px] text-[#888] ml-1 animate-pulse">Uploading…</span>
                      )}
                    </div>
                    {/* send */}
                    <button
                      onClick={handleSendQuery}
                      disabled={loading || !query.trim()}
                      className="w-9 h-9 rounded-xl flex items-center justify-center transition-all"
                      style={{
                        background: query.trim() ? "#1a1a1a" : "#d4d4d4",
                        color: "#fff",
                        cursor: query.trim() ? "pointer" : "default",
                      }}
                    >
                      {loading
                        ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        : <SendIcon />}
                    </button>
                  </div>
                </div>
                {!backendOnline && (
                  <p className="text-center text-[12px] mt-3" style={{ color: "#e67e22" }}>
                    ⚠️ Backend offline — start with <code className="bg-black/08 px-1 rounded">python app.py</code>
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* ── Chat messages ── */
            <div className="max-w-[720px] mx-auto pt-6 space-y-5">
              {/* show uploaded doc badge if any */}
              {activeSession?.uploadedDoc && (
                <div className="flex justify-center">
                  <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px]"
                    style={{ background: "rgba(0,0,0,0.07)", color: "#555" }}>
                    <DocIcon /> {activeSession.uploadedDoc}
                  </span>
                </div>
              )}

              {messages.map((msg) => (
                <div key={msg.id}
                  className={`flex message-enter ${msg.type === "user" ? "justify-end" : "justify-start"}`}>
                  {msg.type === "assistant" && (
                    <div className="w-7 h-7 rounded-full flex-shrink-0 mr-2 mt-0.5 flex items-center justify-center text-white text-[11px] font-bold"
                      style={{ background: "#1a1a1a" }}>
                      AI
                    </div>
                  )}
                  <div
                    className="max-w-[85%] px-4 py-3 rounded-2xl text-[14px] leading-relaxed whitespace-pre-wrap break-words"
                    style={msg.type === "user"
                      ? { background: "#1a1a1a", color: "#fff", borderBottomRightRadius: "4px" }
                      : { background: "#fff", color: "#1a1a1a", border: "1px solid #e8e8e8", borderBottomLeftRadius: "4px" }}
                  >
                    {msg.content}
                    <div className="text-[10px] mt-1.5 opacity-40">
                      {msg.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start message-enter">
                  <div className="w-7 h-7 rounded-full flex-shrink-0 mr-2 flex items-center justify-center text-white text-[11px] font-bold"
                    style={{ background: "#1a1a1a" }}>AI</div>
                  <div className="px-4 py-3 rounded-2xl" style={{ background: "#fff", border: "1px solid #e8e8e8" }}>
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-[#999] typing-dot" />
                      <div className="w-2 h-2 rounded-full bg-[#999] typing-dot" />
                      <div className="w-2 h-2 rounded-full bg-[#999] typing-dot" />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* ── Bottom input bar (shown when chat has messages) ── */}
        {messages.length > 0 && (
          <div className="flex-shrink-0 px-4 pb-5 pt-2">
            <div className="max-w-[720px] mx-auto">
              <div className="rounded-2xl shadow-sm overflow-hidden"
                style={{ background: "#fff", border: "1px solid #e0e0e0" }}>
                <textarea
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    !backendOnline ? "Backend is offline…"
                    : documentCount === 0 ? "Upload a document first…"
                    : "Ask anything"
                  }
                  disabled={loading || !backendOnline}
                  rows={1}
                  className="w-full px-5 pt-4 pb-2 text-[15px] text-[#1a1a1a] placeholder-[#aaa] resize-none focus:outline-none disabled:opacity-50"
                  style={{ background: "transparent", minHeight: "52px", maxHeight: "160px" }}
                  onInput={(e) => {
                    const t = e.target as HTMLTextAreaElement;
                    t.style.height = "52px";
                    t.style.height = Math.min(t.scrollHeight, 160) + "px";
                  }}
                />
                <div className="flex items-center justify-between px-4 pb-3 pt-1">
                  <div className="flex items-center gap-1">
                    <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[13px] text-[#555] cursor-pointer transition-colors"
                      style={{ background: "rgba(0,0,0,0.04)" }}>
                      <PaperclipIcon />
                      <input ref={fileInputRef} type="file" accept=".pdf"
                        onChange={handleFileUpload} disabled={uploading} className="hidden" />
                    </label>
                    <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[13px] text-[#555]"
                      style={{ background: "rgba(0,0,0,0.04)" }}>
                      <DocIcon /><span>Doc Search</span>
                    </span>
                    {uploading && (
                      <span className="text-[12px] text-[#888] ml-1 animate-pulse">Uploading…</span>
                    )}
                  </div>
                  <button
                    onClick={handleSendQuery}
                    disabled={loading || !query.trim() || !backendOnline}
                    className="w-9 h-9 rounded-xl flex items-center justify-center transition-all"
                    style={{
                      background: query.trim() && backendOnline ? "#1a1a1a" : "#d4d4d4",
                      color: "#fff",
                      cursor: query.trim() && backendOnline ? "pointer" : "default",
                    }}
                  >
                    {loading
                      ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      : <SendIcon />}
                  </button>
                </div>
              </div>
              {!backendOnline && (
                <p className="text-center text-[12px] mt-2" style={{ color: "#e67e22" }}>
                  ⚠️ Cannot connect to backend at {API_BASE_URL}
                </p>
              )}
              <p className="text-center text-[11px] mt-2" style={{ color: "#bbb" }}>
                AI can make mistakes. Please double-check responses.
              </p>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
