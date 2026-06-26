import React, { useState, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { answersApi } from '../../services/api';

interface Props {
  sessionId: string | null;
  resumeId: string | null;
}

export default function CodingAssistant({ sessionId, resumeId }: Props) {
  const [problem, setProblem] = useState('');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [captureLoading, setCaptureLoading] = useState(false);

  const solve = async () => {
    if (!problem.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await answersApi.coding({
        problemText: problem,
        sessionId: sessionId ?? undefined,
        resumeId: resumeId ?? undefined,
      });
      setAnswer(res.answerText);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const captureScreen = async () => {
    setCaptureLoading(true);
    try {
      // Request screenshot via Electron IPC
      const electronAPI = (window as any).electronAPI;
      if (!electronAPI) {
        setError('Screen capture only available in desktop app');
        return;
      }
      const dataUrl: string = await electronAPI.captureScreen();
      if (!dataUrl) { setError('No screen captured'); return; }

      // Send to server for OCR
      const res = await fetch('http://127.0.0.1:3737/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      if (res.ok) {
        const { text } = await res.json();
        setProblem((prev) => prev ? `${prev}\n\n${text}` : text);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setCaptureLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', height: '100%', gap: 0 }}>
      {/* Input side */}
      <div className="panel" style={{ flex: 1, borderRight: '1px solid var(--border)' }}>
        <div className="panel-header">
          <span className="panel-title">Problem Input</span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={captureScreen}
            disabled={captureLoading}
          >
            {captureLoading ? '⏳' : '📸'} Capture Screen
          </button>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Paste a coding problem, LeetCode question, or capture from screen
          </p>
          <textarea
            className="code-input"
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            placeholder="Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target..."
            style={{ flex: 1, minHeight: 200 }}
          />
          {error && <p style={{ fontSize: 12, color: 'var(--red)' }}>{error}</p>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" onClick={solve} disabled={loading || !problem.trim()}>
              {loading ? <><span className="spinner" style={{width:12,height:12}} /> Solving…</> : '⚡ Solve'}
            </button>
            <button className="btn btn-ghost" onClick={() => { setProblem(''); setAnswer(''); }}>
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Output side */}
      <div className="panel" style={{ flex: 1 }}>
        <div className="panel-header">
          <span className="panel-title">Solution</span>
          <span className={`q-badge coding`}>Coding</span>
        </div>
        <div className="panel-body">
          {!answer && !loading ? (
            <div className="empty-state">
              <div className="empty-state-icon">💻</div>
              <p>Solution appears here</p>
              <p style={{ fontSize: 11 }}>Includes algorithm, code, and complexity</p>
            </div>
          ) : loading ? (
            <div className="empty-state">
              <span className="spinner" />
              <p>Solving…</p>
            </div>
          ) : (
            <div className="answer-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
