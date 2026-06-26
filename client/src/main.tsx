import React, { useState, useCallback, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useWebSocket } from './hooks/useWebSocket';
import { useAudio } from './hooks/useAudio';
import { sessionsApi, answersApi, resumesApi, settingsApi } from './services/api';
import type { TranscriptEntry, AnswerPayload, WSMessage, Resume } from './types';
import './styles/overlay.css';

const api = (window as any).electronAPI;

// ── Types ─────────────────────────────────────────────────────────────────────
type View = 'live' | 'coding' | 'resume' | 'settings';

function App() {
  // ── Core state ─────────────────────────────────────────────────────────────
  const [view, setView] = useState<View>('live');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [latestAnswer, setLatestAnswer] = useState<AnswerPayload | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [opacity, setOpacity] = useState(0.95);
  const [autoAnswer, setAutoAnswer] = useState(true);
  const [screenShareEnabled, setScreenShareEnabled] = useState(false);
  const [screenAnalyzing, setScreenAnalyzing] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [screenSources, setScreenSources] = useState<{ id: string; name: string; thumbnail: string }[]>([]);
  const [showScreenPicker, setShowScreenPicker] = useState(false);

  // ── Resume / settings ──────────────────────────────────────────────────────
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [activeResumeId, setActiveResumeId] = useState<string | null>(null);
  const [settingsData, setSettingsData] = useState<any>({});
  const [modelsData, setModelsData] = useState<any>({});

  // ── Coding ─────────────────────────────────────────────────────────────────
  const [codingInput, setCodingInput] = useState('');
  const [codingAnswer, setCodingAnswer] = useState('');
  const [codingLoading, setCodingLoading] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  // ── WebSocket ──────────────────────────────────────────────────────────────
  const handleWSMessage = useCallback((msg: WSMessage) => {
    switch (msg.type) {
      case 'connected':
        setConnected(true);
        break;
      case 'transcript':
        setTranscripts(prev => [...prev, msg.payload]);
        break;
      case 'question_detected':
        setTranscripts(prev => {
          if (prev.find(t => t.id === msg.payload.id)) return prev;
          return [...prev, msg.payload];
        });
        // Auto-answer mode: capture screen (if enabled) then generate
        if (autoAnswer) {
          setIsGenerating(true);
          const capturePromise: Promise<string | null> = screenShareEnabled
            ? (api?.captureScreen?.(selectedSourceId ?? undefined) ?? Promise.resolve(null))
            : Promise.resolve(null);

          capturePromise
            .then((rawDataUrl) => {
              // Strip the "data:image/png;base64," prefix — server expects raw base64
              const screenCapture = rawDataUrl
                ? rawDataUrl.replace(/^data:image\/[a-z]+;base64,/, '')
                : undefined;
              return answersApi.generate({
                questionText: msg.payload.text,
                questionType: msg.payload.questionType,
                sessionId: sessionId ?? undefined,
                resumeId: activeResumeId ?? undefined,
                screenCapture,
              });
            })
            .then(res => { setLatestAnswer(res); })
            .catch(() => {})
            .finally(() => setIsGenerating(false));
        }
        break;
      case 'answer':
        setLatestAnswer(msg.payload);
        setIsGenerating(false);
        break;
      case 'error':
        setIsGenerating(false);
        break;
    }
  }, [autoAnswer, sessionId, activeResumeId, screenShareEnabled, selectedSourceId]);


  const { connected: wsConnected, send, sendBinary } = useWebSocket(handleWSMessage);

  useEffect(() => { setConnected(wsConnected); }, [wsConnected]);

  // Auto-scroll transcript
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [transcripts.length]);

  // ── Audio ──────────────────────────────────────────────────────────────────
  const handleAudioChunk = useCallback((buf: ArrayBuffer) => sendBinary(buf), [sendBinary]);
  const { isCapturing, start: startAudio, stop: stopAudio } = useAudio(handleAudioChunk);

  // ── Session ────────────────────────────────────────────────────────────────
  const startSession = async () => {
    try {
      const { sessionId: id } = await sessionsApi.start({ resume_id: activeResumeId ?? undefined });
      setSessionId(id);
      setSessionActive(true);
      setTranscripts([]);
      setLatestAnswer(null);
      send({ type: 'session_start', payload: { sessionId: id, resumeId: activeResumeId } });
      await startAudio();
    } catch {}
  };

  const stopSession = () => {
    stopAudio();
    if (sessionId) {
      sessionsApi.end(sessionId).catch(() => {});
      send({ type: 'session_end', payload: {} });
    }
    setSessionActive(false);
    setSessionId(null);
  };

  // ── Manual generate ────────────────────────────────────────────────────────
  const generateAnswer = async (screenCapture?: string) => {
    const questions = transcripts.filter(t => t.isQuestion);
    const latest = questions[questions.length - 1];
    if (!latest) return;
    setIsGenerating(true);
    setLatestAnswer(null);
    try {
      // Capture screen if screen-share mode is ON and no capture passed in
      let capture = screenCapture ?? null;
      if (!capture && screenShareEnabled) {
        capture = await api?.captureScreen?.(selectedSourceId ?? undefined) ?? null;
      }
      const res = await answersApi.generate({
        questionText: latest.text,
        questionType: latest.questionType,
        sessionId: sessionId ?? undefined,
        resumeId: activeResumeId ?? undefined,
        screenCapture: capture ?? undefined,
      });
      setLatestAnswer(res);
    } catch (err: any) {
      setLatestAnswer({ answerText: `❌ ${err.message}`, questionText: latest.text, questionType: 'unknown', model: '', latencyMs: 0 });
    }
    setIsGenerating(false);
  };

  // ── Screen share toggle — open picker or turn off ───────────────────────
  const toggleScreenShare = async () => {
    if (screenShareEnabled) {
      // Turn off
      setScreenShareEnabled(false);
      setSelectedSourceId(null);
      setScreenSources([]);
      return;
    }
    // Fetch available screens and show picker
    const sources = await api?.listScreens?.() ?? [];
    setScreenSources(sources);
    setShowScreenPicker(true);
  };

  const selectSource = (id: string) => {
    setSelectedSourceId(id);
    setScreenShareEnabled(true);
    setShowScreenPicker(false);
  };
  const analyzeScreen = async () => {
    setScreenAnalyzing(true);
    setLatestAnswer(null);
    try {
      const imageBase64 = await api?.captureScreen?.(selectedSourceId ?? undefined);
      if (!imageBase64) throw new Error('Screen capture not available');
      // Strip data URL prefix if present
      const raw = imageBase64.replace(/^data:image\/[a-z]+;base64,/, '');
      const res = await fetch(`http://127.0.0.1:3737/api/answers/analyze-screen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: raw, sessionId: sessionId ?? undefined, resumeId: activeResumeId ?? undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Analysis failed');
      setLatestAnswer(data);
    } catch (err: any) {
      setLatestAnswer({ answerText: `❌ ${err.message}`, questionText: '(screen capture)', questionType: 'technical', model: '', latencyMs: 0 });
    }
    setScreenAnalyzing(false);
  };

  // ── Coding ─────────────────────────────────────────────────────────────────
  const solveCoding = async () => {
    if (!codingInput.trim()) return;
    setCodingLoading(true);
    setCodingAnswer('');
    try {
      const res = await answersApi.coding({ problemText: codingInput });
      setCodingAnswer(res.answerText ?? res.answer_text ?? JSON.stringify(res));
    } catch (err: any) {
      setCodingAnswer(`❌ Error: ${err.message ?? 'Request failed — check server logs'}`);
    }
    setCodingLoading(false);
  };

  // ── Load data ──────────────────────────────────────────────────────────────
  useEffect(() => {
    resumesApi.list().then(setResumes).catch(() => {});
    Promise.all([settingsApi.get(), settingsApi.getModels()])
      .then(([s, m]) => { setSettingsData(s); setModelsData(m); })
      .catch(() => {});
  }, []);

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await resumesApi.upload(file);
      const list = await resumesApi.list();
      setResumes(list);
    } catch {}
  };

  // ── Window dragging via IPC (works on all platforms including Linux) ────────
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const handleDragStart = (e: React.MouseEvent) => {
    // Only drag from the title bar area, not from buttons
    const target = e.target as HTMLElement;
    if (target.closest('.title-bar-right')) return;
    if (target.closest('button') || target.closest('input')) return;
    e.preventDefault();
    dragRef.current = { x: e.screenX, y: e.screenY };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.screenX - dragRef.current.x;
      const dy = ev.screenY - dragRef.current.y;
      if (api?.moveWindow) api.moveWindow(dx, dy);
      dragRef.current = { x: ev.screenX, y: ev.screenY };
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const hasQuestions = transcripts.filter(t => t.isQuestion).length > 0;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    // Root is pointer-events:none so transparent areas pass clicks to desktop
    <div className="overlay-root" style={{ opacity }}>
      {/* Panel is pointer-events:auto — everything inside is clickable */}
      <div className="panel">

        {/* ── Title bar (draggable) ──────────────────────────────────────── */}
        <div className="title-bar" onMouseDown={handleDragStart}>
          <div className="title-bar-left">
            <span className="brand">Gandiva<span className="accent">AI</span></span>
            <span className={`conn-dot ${connected ? 'on' : ''}`} title={connected ? 'Connected' : 'Disconnected'} />
            {sessionActive && <span className="rec-dot" title="Recording" />}
          </div>
          <div className="title-bar-right">
            <button
              className={`icon-btn auto-btn ${autoAnswer ? 'active' : ''}`}
              onClick={() => setAutoAnswer(a => !a)}
              title={autoAnswer ? 'Auto-answer ON (click to disable)' : 'Auto-answer OFF (click to enable)'}
            >
              {autoAnswer ? '⚡' : '⚡'}
              <span className="icon-btn-label">{autoAnswer ? 'Auto' : 'Manual'}</span>
            </button>
            <button className="icon-btn" onClick={() => setOpacity(o => Math.max(0.2, o - 0.15))} title="Decrease opacity">◑</button>
            <button className="icon-btn" onClick={() => setOpacity(o => Math.min(1, o + 0.15))} title="Increase opacity">◐</button>
            <button className="icon-btn close-btn" onClick={() => api?.toggleOverlay()} title="Hide (Ctrl+Shift+G)">✕</button>
          </div>
        </div>

        {/* ── Nav tabs ──────────────────────────────────────────────────── */}
        <div className="nav-tabs">
          {(['live', 'coding', 'resume', 'settings'] as const).map(v => (
            <button
              key={v}
              className={`nav-tab ${view === v ? 'active' : ''}`}
              onClick={() => setView(v)}
            >
              <span className="tab-icon">
                {v === 'live' ? '🎙' : v === 'coding' ? '💻' : v === 'resume' ? '📄' : '⚙'}
              </span>
              <span className="tab-label">{v.charAt(0).toUpperCase() + v.slice(1)}</span>
            </button>
          ))}
        </div>

        {/* ── LIVE VIEW ─────────────────────────────────────────────────── */}
        {view === 'live' && (
          <div className="view-content">
            {/* Session control + screen buttons */}
            <div className="session-bar">
              {!sessionActive ? (
                <button className="btn btn-start" onClick={startSession}>
                  <span>▶</span> Start Listening
                </button>
              ) : (
                <button className="btn btn-stop" onClick={stopSession}>
                  <span className="stop-pulse" /> Stop
                </button>
              )}
              <div className="session-info">
                {sessionActive && (
                  <span className="live-badge">
                    <span className="live-dot" />LIVE
                  </span>
                )}
              </div>
            </div>

            {/* Screen action buttons */}
            <div className="screen-bar">
              <button
                id="btn-screen-share"
                className={`btn btn-screen ${screenShareEnabled ? 'active' : ''}`}
                onClick={toggleScreenShare}
                title={screenShareEnabled ? 'Screen context ON — click to stop' : 'Pick a screen to share with AI'}
              >
                <span>🖥</span>
                {screenShareEnabled ? 'Screen ON ✓' : 'Screen Share'}
              </button>
              <button
                id="btn-analyze-screen"
                className="btn btn-analyze"
                onClick={analyzeScreen}
                disabled={screenAnalyzing || isGenerating}
                title="Capture screen now and get instant AI answer — no voice needed"
              >
                {screenAnalyzing
                  ? <><span className="spinner-sm" /> Analyzing…</>
                  : <><span>🔍</span> Analyze Screen</>
                }
              </button>
            </div>

            {/* Screen picker modal */}
            {showScreenPicker && (
              <div className="screen-picker">
                <div className="screen-picker-header">
                  <span>Choose screen to share</span>
                  <button className="icon-btn close-btn" onClick={() => setShowScreenPicker(false)}>✕</button>
                </div>
                <div className="screen-picker-grid">
                  {screenSources.map(src => (
                    <button
                      key={src.id}
                      className="screen-source-btn"
                      onClick={() => selectSource(src.id)}
                      title={src.name}
                    >
                      <img src={src.thumbnail} alt={src.name} className="screen-thumb" />
                      <span className="screen-source-name">{src.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Transcript scroll */}
            <div className="transcript-area" ref={scrollRef}>
              {transcripts.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">🎙</div>
                  <p>{sessionActive ? 'Listening… speak to see transcript' : 'Press Start to begin listening'}</p>
                  <p className="empty-hint">Questions are auto-detected and highlighted</p>
                </div>
              ) : (
                transcripts.map(entry => (
                  <div key={entry.id} className={`t-entry ${entry.isQuestion ? 'is-question' : ''}`}>
                    <div className="t-meta">
                      <span className="t-speaker">{entry.speaker}</span>
                      {entry.isQuestion && (
                        <span className={`q-badge q-${entry.questionType}`}>
                          {entry.questionType?.replace('_', ' ')}
                        </span>
                      )}
                      <span className="t-time">
                        {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="t-text">{entry.text}</div>
                  </div>
                ))
              )}
            </div>

            {/* Action bar — manual generate always available */}
            <div className="action-bar">
              <button
                className="btn btn-generate"
                onClick={generateAnswer}
                disabled={isGenerating || !hasQuestions}
                title="Generate answer for latest detected question"
              >
                {isGenerating
                  ? <><span className="spinner-sm" /> Generating…</>
                  : <><span>⚡</span> Generate Answer</>
                }
              </button>
              {autoAnswer && (
                <span className="auto-label" title="Auto-answer is enabled — answers appear automatically">
                  auto
                </span>
              )}
            </div>

            {/* Answer pane */}
            {(latestAnswer || isGenerating) && (
              <div className="answer-pane">
                {isGenerating && !latestAnswer ? (
                  <div className="generating-state">
                    <div className="spinner" />
                    <span>Generating answer…</span>
                  </div>
                ) : latestAnswer ? (
                  <>
                    <div className="answer-header">
                      <span className={`q-badge q-${latestAnswer.questionType}`}>
                        {latestAnswer.questionType?.replace('_', ' ')}
                      </span>
                      <span className="answer-question" title={latestAnswer.questionText}>
                        {latestAnswer.questionText}
                      </span>
                      <span className="latency">{latestAnswer.latencyMs}ms</span>
                    </div>
                    <div className="answer-body">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          code: ({ className, children, ...props }: any) => {
                            const isBlock = className?.startsWith('language-');
                            return isBlock
                              ? <pre className="code-block"><code>{children}</code></pre>
                              : <code className="inline-code">{children}</code>;
                          },
                          h2: ({ children }: any) => <h2 className="md-h2">{children}</h2>,
                          h3: ({ children }: any) => <h3 className="md-h3">{children}</h3>,
                          strong: ({ children }: any) => <strong className="md-strong">{children}</strong>,
                        }}
                      >
                        {latestAnswer.answerText}
                      </ReactMarkdown>
                    </div>
                  </>
                ) : null}
              </div>
            )}
          </div>
        )}

        {/* ── CODING VIEW ───────────────────────────────────────────────── */}
        {view === 'coding' && (
          <div className="view-content">
            <div className="coding-header">
              <span className="section-label">💻 Coding Assistant</span>
              <span className="section-hint">Paste a problem from LeetCode, HackerRank, etc.</span>
            </div>
            <textarea
              className="code-textarea"
              value={codingInput}
              onChange={e => setCodingInput(e.target.value)}
              placeholder="Paste your coding problem here…&#10;&#10;Example:&#10;Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target."
            />
            <div className="action-bar">
              <button
                className="btn btn-generate"
                onClick={solveCoding}
                disabled={codingLoading || !codingInput.trim()}
              >
                {codingLoading ? <><span className="spinner-sm" /> Solving…</> : <><span>⚡</span> Solve</>}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => { setCodingInput(''); setCodingAnswer(''); }}
              >
                Clear
              </button>
            </div>
            {codingAnswer && (
              <div className="answer-pane">
                <div className="answer-body">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}
                    components={{
                      code: ({ className, children }: any) => {
                        const isBlock = className?.startsWith('language-');
                        return isBlock
                          ? <pre className="code-block"><code>{children}</code></pre>
                          : <code className="inline-code">{children}</code>;
                      },
                    }}
                  >
                    {codingAnswer}
                  </ReactMarkdown>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── RESUME VIEW ───────────────────────────────────────────────── */}
        {view === 'resume' && (
          <div className="view-content resume-view">
            <div className="upload-zone">
              <label className="upload-label">
                <div className="upload-icon">📎</div>
                <div className="upload-text">Upload Resume</div>
                <div className="upload-hint">PDF, DOCX, DOC, TXT</div>
                <input
                  type="file"
                  accept=".pdf,.docx,.doc,.txt"
                  onChange={handleResumeUpload}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
            <div className="resume-list">
              {resumes.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">📄</div>
                  <p>No resumes uploaded</p>
                  <p className="empty-hint">Upload a resume to get personalized answers</p>
                </div>
              ) : (
                resumes.map(r => (
                  <div key={r.id} className={`resume-row ${r.is_active ? 'active' : ''}`}>
                    <span className="resume-icon">📄</span>
                    <span className="resume-name" title={r.filename}>{r.filename}</span>
                    <div className="resume-actions">
                      {r.is_active
                        ? <span className="active-chip">Active</span>
                        : (
                          <button className="btn btn-sm btn-ghost" onClick={async () => {
                            await resumesApi.activate(r.id);
                            setActiveResumeId(r.id);
                            setResumes(rs => rs.map(x => ({ ...x, is_active: x.id === r.id ? 1 : 0 })));
                          }}>Use</button>
                        )
                      }
                      <button className="btn btn-sm btn-danger" onClick={async () => {
                        await resumesApi.delete(r.id);
                        setResumes(rs => rs.filter(x => x.id !== r.id));
                      }}>✕</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ── SETTINGS VIEW ─────────────────────────────────────────────── */}
        {view === 'settings' && (
          <div className="view-content settings-view">
            <div className="settings-section">
              <div className="settings-section-title">AI Model</div>
              <div className="field-group">
                <label>LLM Provider</label>
                <select
                  value={settingsData.llmProvider ?? ''}
                  onChange={e => setSettingsData((s: any) => ({ ...s, llmProvider: e.target.value }))}
                >
                  {(modelsData.llmProviders ?? []).map((p: string) => <option key={p}>{p}</option>)}
                </select>
              </div>
              {settingsData.llmProvider === 'openrouter' && (
                <div className="field-group">
                  <label>Model</label>
                  <select
                    value={settingsData.openRouterModel ?? ''}
                    onChange={e => setSettingsData((s: any) => ({ ...s, openRouterModel: e.target.value }))}
                  >
                    {(modelsData.openRouterModels ?? []).map((m: string) => <option key={m}>{m}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="settings-section">
              <div className="settings-section-title">Audio</div>
              <div className="field-group">
                <label>ASR Provider</label>
                <select
                  value={settingsData.asrProvider ?? ''}
                  onChange={e => setSettingsData((s: any) => ({ ...s, asrProvider: e.target.value }))}
                >
                  {(modelsData.asrProviders ?? []).map((p: string) => <option key={p}>{p}</option>)}
                </select>
              </div>
            </div>
            <button
              className="btn btn-generate"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={async () => {
                await settingsApi.update({
                  llm_provider: settingsData.llmProvider,
                  openrouter_model: settingsData.openRouterModel,
                  asr_provider: settingsData.asrProvider,
                });
              }}
            >
              Save Settings
            </button>
            <div className="stealth-card">
              <div className="stealth-title">🛡 Stealth Mode</div>
              <div className="stealth-body">
                <p>Invisible on screen share (Windows + macOS)</p>
                <p>Works with Zoom, Google Meet, Teams, HackerRank, LeetCode</p>
                <p>Toggle: <kbd>Ctrl+Shift+G</kbd></p>
              </div>
            </div>
          </div>
        )}

        {/* ── Footer ────────────────────────────────────────────────────── */}
        <div className="footer">
          <span className="footer-platform">{process.env.NODE_ENV === 'development' ? 'dev' : 'v1'}</span>
          <span className="footer-shortcut">Ctrl+Shift+G to hide</span>
        </div>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
