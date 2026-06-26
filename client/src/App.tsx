import React, { useState, useCallback, useRef } from 'react';
import { useWebSocket } from './hooks/useWebSocket';
import { useAudio } from './hooks/useAudio';
import { sessionsApi } from './services/api';
import TranscriptPanel from './components/TranscriptPanel';
import AnswerPanel from './components/AnswerPanel';
import ResumeManager from './components/ResumeManager';
import SettingsPanel from './components/SettingsPanel';
import CodingAssistant from './components/CodingAssistant';
import type { TranscriptEntry, AnswerPayload, WSMessage } from './types';

type View = 'interview' | 'resume' | 'settings' | 'coding' | 'history';

export default function App() {
  const [view, setView] = useState<View>('interview');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [answers, setAnswers] = useState<AnswerPayload[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeResumeId, setActiveResumeId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const handleWSMessage = useCallback((msg: WSMessage) => {
    switch (msg.type) {
      case 'transcript':
        setTranscripts((prev) => [...prev, msg.payload]);
        break;
      case 'question_detected':
        setTranscripts((prev) => {
          const exists = prev.find((t) => t.id === msg.payload.id);
          return exists ? prev : [...prev, msg.payload];
        });
        setIsGenerating(true);
        break;
      case 'answer':
        setAnswers((prev) => [msg.payload, ...prev]);
        setIsGenerating(false);
        break;
      case 'error':
        showToast(msg.payload.message, 'error');
        setIsGenerating(false);
        break;
    }
  }, [showToast]);

  const { connected, send, sendBinary } = useWebSocket(handleWSMessage);

  const handleAudioChunk = useCallback((buf: ArrayBuffer) => {
    sendBinary(buf);
  }, [sendBinary]);

  const { isCapturing, error: audioError, start: startAudio, stop: stopAudio } = useAudio(handleAudioChunk);

  const handleStartSession = async () => {
    try {
      const { sessionId: id } = await sessionsApi.start({
        resume_id: activeResumeId ?? undefined,
      });
      setSessionId(id);
      setTranscripts([]);
      setAnswers([]);
      send({ type: 'session_start', payload: { sessionId: id, resumeId: activeResumeId } });
      await startAudio();
      showToast('Session started');
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleStopSession = async () => {
    stopAudio();
    if (sessionId) {
      await sessionsApi.end(sessionId).catch(() => {});
      send({ type: 'session_end', payload: {} });
    }
    setSessionId(null);
    showToast('Session ended');
  };

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <h1>Gandiva<span>AI</span></h1>
          <div className="version">Interview Assistant v1.0</div>
        </div>
        {(['interview', 'coding', 'resume', 'settings'] as const).map((v) => (
          <button
            key={v}
            className={`nav-item ${view === v ? 'active' : ''}`}
            onClick={() => setView(v)}
          >
            <span className="nav-icon">
              {v === 'interview' ? '🎙️' : v === 'coding' ? '💻' : v === 'resume' ? '📄' : '⚙️'}
            </span>
            {v.charAt(0).toUpperCase() + v.slice(1)}
          </button>
        ))}
        <div className="sidebar-spacer" />
        <div className="nav-item" style={{ cursor: 'default' }}>
          <span className={`status-dot ${connected ? 'connected' : ''}`} />
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {connected ? 'Connected' : 'Connecting…'}
          </span>
        </div>
      </aside>

      {/* Main */}
      <div className="main-content">
        {/* Top bar */}
        <div className="top-bar">
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {view === 'interview' ? 'Live Interview' : view === 'coding' ? 'Coding Assistant' : view === 'resume' ? 'Resume Manager' : 'Settings'}
          </span>
          <div className="top-bar-spacer" />
          {view === 'interview' && (
            <>
              {isGenerating && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--accent)' }}>
                  <span className="spinner" /> Generating…
                </span>
              )}
              <span className={`session-badge ${sessionId ? 'active' : ''}`}>
                {sessionId && <span className="pulse" />}
                {sessionId ? `Session active` : 'No session'}
              </span>
              {!sessionId ? (
                <button className="btn btn-primary btn-sm" onClick={handleStartSession}>
                  ▶ Start Session
                </button>
              ) : (
                <button className="btn btn-danger btn-sm" onClick={handleStopSession}>
                  ⏹ Stop
                </button>
              )}
            </>
          )}
        </div>

        {/* Views */}
        {view === 'interview' && (
          <div className="panel-grid">
            <TranscriptPanel entries={transcripts} />
            <AnswerPanel answers={answers} isGenerating={isGenerating} />
          </div>
        )}
        {view === 'coding' && <CodingAssistant sessionId={sessionId} resumeId={activeResumeId} />}
        {view === 'resume' && (
          <ResumeManager
            activeResumeId={activeResumeId}
            onActivate={setActiveResumeId}
            onToast={showToast}
          />
        )}
        {view === 'settings' && <SettingsPanel onToast={showToast} />}
      </div>

      {/* Toast */}
      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`}>{toast.msg}</div>
        </div>
      )}
    </div>
  );
}
