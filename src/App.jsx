import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, Check, Pencil, Plus, SendHorizonal, Sparkles, Trash2, X } from 'lucide-react'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000'
const ASSISTANT_NAME = 'Sherlock Holmes'
const STORAGE_KEY = 'sherlock_holmes_chat_sessions_v1'

const starters = [
  'Government publishes official policy update with source links',
  'Breaking: secret planet found inside Earth core by unknown channel',
  'Medical journal reports trial results with peer-reviewed evidence',
]

const makeAssistantIntro = () => ({
  role: 'assistant',
  text: 'Drop a headline or article text. I will classify it as REAL or FAKE with confidence scores.',
  meta: null,
})

const makeSession = (label = 'New analysis') => ({
  id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
  title: label,
  customTitle: false,
  updatedAt: Date.now(),
  messages: [makeAssistantIntro()],
})

const shortTitle = (text) => {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'New analysis'
  return cleaned.length > 46 ? `${cleaned.slice(0, 46)}...` : cleaned
}

const readStoredSessions = () => {
  if (typeof window === 'undefined') {
    const fallback = makeSession()
    return { sessions: [fallback], activeSessionId: fallback.id }
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const fallback = makeSession()
      return { sessions: [fallback], activeSessionId: fallback.id }
    }

    const parsed = JSON.parse(raw)
    const loadedSessions = Array.isArray(parsed?.sessions) ? parsed.sessions : []

    const validSessions = loadedSessions
      .map((session) => {
        if (!session?.id || !Array.isArray(session?.messages)) return null
        return {
          id: String(session.id),
          title: String(session.title || 'New analysis'),
          customTitle: Boolean(session.customTitle),
          updatedAt: Number(session.updatedAt || Date.now()),
          messages: session.messages.map((msg) => ({
            role: msg.role === 'user' ? 'user' : 'assistant',
            text: String(msg.text || ''),
            meta: msg.meta ?? null,
          })),
        }
      })
      .filter(Boolean)

    if (validSessions.length === 0) {
      const fallback = makeSession()
      return { sessions: [fallback], activeSessionId: fallback.id }
    }

    const activeId = String(parsed?.activeSessionId || validSessions[0].id)
    const hasActive = validSessions.some((session) => session.id === activeId)

    return {
      sessions: validSessions.sort((a, b) => b.updatedAt - a.updatedAt),
      activeSessionId: hasActive ? activeId : validSessions[0].id,
    }
  } catch {
    const fallback = makeSession()
    return { sessions: [fallback], activeSessionId: fallback.id }
  }
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1">
      <span className="h-2 w-2 animate-pulseDot rounded-full bg-muted [animation-delay:-0.25s]" />
      <span className="h-2 w-2 animate-pulseDot rounded-full bg-muted [animation-delay:-0.1s]" />
      <span className="h-2 w-2 animate-pulseDot rounded-full bg-muted" />
    </div>
  )
}

function App() {
  const initialData = useRef(readStoredSessions())
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [useGeminiVerification, setUseGeminiVerification] = useState(true)
  const [renameDraft, setRenameDraft] = useState({ id: null, value: '' })
  const [sessions, setSessions] = useState(() => initialData.current.sessions)
  const [activeSessionId, setActiveSessionId] = useState(() => initialData.current.activeSessionId)

  const messagesEndRef = useRef(null)

  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId],
  )

  const activeMessages = activeSession?.messages ?? []

  useEffect(() => {
    if (!activeSession && sessions.length > 0) {
      setActiveSessionId(sessions[0].id)
    }
  }, [activeSession, sessions])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [activeMessages, loading])

  useEffect(() => {
    if (typeof window === 'undefined') return
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        sessions,
        activeSessionId,
      }),
    )
  }, [sessions, activeSessionId])

  const canSend = useMemo(() => input.trim().length > 0 && !loading, [input, loading])

  const updateSession = (sessionId, updater) => {
    setSessions((prev) =>
      prev
        .map((session) => {
          if (session.id !== sessionId) return session
          return updater(session)
        })
        .sort((a, b) => b.updatedAt - a.updatedAt),
    )
  }

  const createNewSession = () => {
    const newSession = makeSession('New analysis')
    setSessions((prev) => [newSession, ...prev])
    setActiveSessionId(newSession.id)
    setInput('')
    setRenameDraft({ id: null, value: '' })
  }

  const startRenameSession = (session) => {
    setRenameDraft({ id: session.id, value: session.title })
  }

  const cancelRenameSession = () => {
    setRenameDraft({ id: null, value: '' })
  }

  const saveRenameSession = () => {
    const title = shortTitle(renameDraft.value)
    if (!renameDraft.id) return

    updateSession(renameDraft.id, (session) => ({
      ...session,
      title,
      customTitle: true,
      updatedAt: Date.now(),
    }))

    setRenameDraft({ id: null, value: '' })
  }

  const deleteSession = (sessionId) => {
    setRenameDraft((prev) => (prev.id === sessionId ? { id: null, value: '' } : prev))

    setSessions((prev) => {
      const target = prev.find((session) => session.id === sessionId)
      const filtered = prev.filter((session) => session.id !== sessionId)

      if (filtered.length === 0) {
        const fallback = makeSession()
        setActiveSessionId(fallback.id)
        return [fallback]
      }

      setActiveSessionId((currentActive) => {
        if (currentActive !== sessionId) return currentActive
        const next = filtered.find((session) => session.id !== target?.id) ?? filtered[0]
        return next.id
      })

      return filtered.sort((a, b) => b.updatedAt - a.updatedAt)
    })
  }

  const submitPrompt = async (textFromChip) => {
    const text = (textFromChip ?? input).trim()
    if (!text || loading || !activeSession) return

    const sessionId = activeSession.id
    const userMessage = { role: 'user', text, meta: null }

    setLoading(true)
    setInput('')

    updateSession(sessionId, (session) => {
      const isFirstUserPrompt = !session.messages.some((msg) => msg.role === 'user')
      return {
        ...session,
        title: isFirstUserPrompt && !session.customTitle ? shortTitle(text) : session.title,
        updatedAt: Date.now(),
        messages: [...session.messages, userMessage],
      }
    })

    try {
      const response = await fetch(`${API_BASE_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          verify_with_gemini: useGeminiVerification,
        }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Prediction request failed')

      const confidence = (data.confidence * 100).toFixed(2)
      const fakeProb = ((data.probabilities?.FAKE || 0) * 100).toFixed(2)
      const realProb = ((data.probabilities?.REAL || 0) * 100).toFixed(2)

      const assistantMessage = {
        role: 'assistant',
        text: `Prediction: ${data.prediction} (${confidence}% confidence).\nREAL: ${realProb}% | FAKE: ${fakeProb}%`,
        meta: {
          prediction: data.prediction,
          confidence,
          realProb,
          fakeProb,
          gemini: data.gemini_verification || null,
        },
      }

      updateSession(sessionId, (session) => ({
        ...session,
        updatedAt: Date.now(),
        messages: [...session.messages, assistantMessage],
      }))
    } catch (error) {
      updateSession(sessionId, (session) => ({
        ...session,
        updatedAt: Date.now(),
        messages: [
          ...session.messages,
          {
            role: 'assistant',
            text: `Request error: ${error.message}. Verify Flask API at ${API_BASE_URL}.`,
            meta: null,
          },
        ],
      }))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-grid h-screen overflow-hidden">
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col gap-3 p-3 md:flex-row md:gap-4 md:p-5">
        <aside className="flex w-full flex-col rounded-2xl border border-line bg-panel/85 md:w-80 md:min-w-80">
          <div className="border-b border-line px-4 py-4">
            <div className="mb-3 flex items-center gap-2">
              <div className="rounded-lg border border-cyanGlow/30 bg-cyanGlow/12 p-2">
                <Bot size={16} className="text-cyanGlow" />
              </div>
              <div>
                <p className="font-display text-sm text-ink">{ASSISTANT_NAME}</p>
                <p className="text-xs text-muted">Chat history</p>
              </div>
            </div>
            <button
              type="button"
              onClick={createNewSession}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyanGlow/35 bg-cyanGlow/12 px-3 py-2 text-sm text-cyanGlow transition hover:bg-cyanGlow/20"
            >
              <Plus size={15} />
              New Analysis
            </button>
          </div>

          <div className="scrollbar-clean flex-1 space-y-2 overflow-y-auto p-3">
            {sessions.map((session) => {
              const active = session.id === activeSession?.id
              const isRenaming = renameDraft.id === session.id

              return (
                <div
                  key={session.id}
                  className={`w-full rounded-xl border px-3 py-2 transition ${
                    active ? 'border-cyanGlow/45 bg-panelSoft text-ink' : 'border-line bg-panel/80 text-muted hover:text-ink'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSessionId(session.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      {isRenaming ? (
                        <input
                          value={renameDraft.value}
                          onChange={(e) => setRenameDraft((prev) => ({ ...prev, value: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              saveRenameSession()
                            }
                            if (e.key === 'Escape') {
                              e.preventDefault()
                              cancelRenameSession()
                            }
                          }}
                          autoFocus
                          className="w-full rounded border border-line bg-panel px-2 py-1 text-sm text-ink outline-none ring-cyanGlow/35 focus:ring"
                        />
                      ) : (
                        <p className="truncate text-sm">{session.title}</p>
                      )}

                      <p className="mt-1 text-[11px] uppercase tracking-wide text-muted">
                        {new Date(session.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </button>

                    <div className="flex items-center gap-1">
                      {isRenaming ? (
                        <>
                          <button
                            type="button"
                            onClick={saveRenameSession}
                            className="rounded-md border border-line p-1 text-muted transition hover:text-cyanGlow"
                            aria-label="Save title"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={cancelRenameSession}
                            className="rounded-md border border-line p-1 text-muted transition hover:text-ink"
                            aria-label="Cancel rename"
                          >
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startRenameSession(session)}
                            className="rounded-md border border-line p-1 text-muted transition hover:text-cyanGlow"
                            aria-label="Rename chat"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSession(session.id)}
                            className="rounded-md border border-line p-1 text-muted transition hover:text-red-400"
                            aria-label="Delete chat"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </aside>

        <main className="flex min-h-0 flex-1 flex-col rounded-2xl border border-line bg-panel/75">
          <header className="border-b border-line px-4 py-3">
            <h1 className="font-display text-sm tracking-wide text-ink md:text-base">{ASSISTANT_NAME}</h1>
          </header>

          <section className="scrollbar-clean flex-1 space-y-6 overflow-y-auto px-3 py-4 md:px-5">
            {activeMessages.map((msg, index) => (
              <article key={`${msg.role}-${index}`} className="animate-rise">
                <div className="mx-auto max-w-3xl">
                  <div className="mb-1 text-xs uppercase tracking-wider text-muted">
                    {msg.role === 'user' ? 'You' : ASSISTANT_NAME}
                  </div>
                  <div
                    className={`rounded-2xl border px-4 py-3 text-sm leading-relaxed md:text-[15px] ${
                      msg.role === 'user' ? 'border-cyanGlow/35 bg-[#1b2a26] text-ink' : 'border-line bg-panelSoft text-ink'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {msg.meta && (
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full border border-line bg-panelSoft px-2.5 py-1 text-muted">
                          Label: <span className="text-ink">{msg.meta.prediction}</span>
                        </span>
                        <span className="rounded-full border border-line bg-panelSoft px-2.5 py-1 text-muted">
                          Confidence: <span className="text-ink">{msg.meta.confidence}%</span>
                        </span>
                        <span className="rounded-full border border-line bg-panelSoft px-2.5 py-1 text-muted">
                          REAL/FAKE: <span className="text-ink">{msg.meta.realProb}% / {msg.meta.fakeProb}%</span>
                        </span>
                        {msg.meta.gemini && (
                          <span className="rounded-full border border-cyanGlow/35 bg-[#1b2a26] px-2.5 py-1 text-cyanGlow">
                            Gemini: {msg.meta.gemini.verdict || 'N/A'} ({msg.meta.gemini.status})
                          </span>
                        )}
                      </div>
                    )}

                    {msg.meta?.gemini && (
                      <div className="mt-3 rounded-xl border border-line bg-panel px-3 py-2 text-xs text-muted">
                        {msg.meta.gemini.status === 'ok' ? (
                          <>
                            <p>
                              Agreement: <span className="text-ink">{msg.meta.gemini.agreement_with_model}</span> | Confidence:{' '}
                              <span className="text-ink">{msg.meta.gemini.confidence}%</span>
                            </p>
                            <p className="mt-1 text-ink">{msg.meta.gemini.explanation}</p>
                          </>
                        ) : (
                          <p>
                            Gemini unavailable: <span className="text-ink">{msg.meta.gemini.error || 'Unknown error'}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}

            {loading && (
              <article className="animate-rise">
                <div className="mx-auto max-w-3xl">
                  <div className="mb-1 text-xs uppercase tracking-wider text-muted">{ASSISTANT_NAME}</div>
                  <div className="rounded-2xl border border-line bg-panelSoft px-4 py-3">
                    <TypingDots />
                  </div>
                </div>
              </article>
            )}

            <div ref={messagesEndRef} />
          </section>

          <footer className="border-t border-line p-3 md:p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {starters.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => submitPrompt(item)}
                    disabled={loading}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-panelSoft px-3 py-1 text-xs text-muted transition hover:border-cyanGlow/45 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Sparkles size={12} />
                    {item}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 rounded-full border border-line bg-panelSoft px-3 py-1.5 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={useGeminiVerification}
                  onChange={(e) => setUseGeminiVerification(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#10A37F]"
                />
                Gemini verify
              </label>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                submitPrompt()
              }}
              className="mx-auto flex max-w-3xl items-end gap-2"
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Message ${ASSISTANT_NAME}...`}
                rows={1}
                className="max-h-40 min-h-[52px] flex-1 resize-y rounded-2xl border border-line bg-panelSoft px-4 py-3 text-sm text-ink outline-none ring-cyanGlow/35 transition focus:ring"
              />
              <button
                type="submit"
                disabled={!canSend}
                className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-cyanGlow text-obsidian transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Send"
              >
                <SendHorizonal size={18} />
              </button>
            </form>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default App
