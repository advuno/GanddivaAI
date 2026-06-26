import React, { useState, useCallback, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useWebSocket } from './hooks/useWebSocket';
import type { TranscriptEntry, AnswerPayload, WSMessage } from './types';
import './styles/globals.css';

function Overlay() {
  const [latestAnswer, setLatestAnswer] = useState<AnswerPayload | null>(null);
  const [latestQuestion, setLatestQuestion] = useState<TranscriptEntry | null>(null);
  const [recentLines, setRecentLines] = useState<TranscriptEntry[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [visible, setVisible] = useState(true);
  const [opacity, setOpacity] = useState(0.92);

  const handleMsg = useCallback((msg: WSMessage) => {
    if (msg.type === 'transcript') {
      setRecentLines((prev) => [...prev.slice(-4), msg.payload]);
    }
    if (msg.type === 'question_detected') {
      setLatestQuestion(msg.payload);
      setIsGenerating(true);
      setLatestAnswer(null);
    }
    if (msg.type === 'answer') {
      setLatestAnswer(msg.payload);
      setIsGenerating(false);
    }
  }, []);

  const { connected } = useWebSocket(handleMsg);

  // Listen for Ctrl+Shift+G in overlay too
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'G') {
        setVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  if (!visible) {
    return (
      <div
        style={{
          position: 'fixed', top: 12, right: 12, zIndex: 9999,
          background: 'rgba(10,10,10,0.85)', border: '1px solid #333',
          borderRadius: 8, padding: '6px 10px', cursor: 'pointer',
          fontSize: 11, color: '#888',
        }}
        onClick={() => setVisible(true)}
      >
        Gandiva
      </div>
    );
  }

  return (
    <div style={{
      position: 'fixed', top: 0, right: 0, bottom: 0,
      width: 380, display: 'flex', flexDirection: 'column', gap: 0,
      opacity, pointerEvents: 'auto',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      {/* Header */}
      <div style={{
        background: 'rgba(10,10,10,0.92)', borderBottom: '1px solid #222',
        padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8,
        borderRadius: '0 0 0 10px',
        WebkitAppRegion: 'drag' as any,
      }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#e8e8e8' }}>
          Gandiva<span style={{ color: '#3b82f6' }}>AI</span>
        </span>
        <span style={{
          width: 6, height: 6, borderRadius: '50%',
          background: connected ? '#22c55e' : '#555',
          boxShadow: connected ? '0 0 6px #22c55e' : 'none',
          marginLeft: 2,
        }} />
        <div style={{ flex: 1 }} />
        {isGenerating && <span style={{ fontSize: 11, color: '#3b82f6' }}>⏳</span>}
        <button
          onClick={() => setOpacity((o) => o > 0.4 ? o - 0.2 : 0.2)}
          style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 12, WebkitAppRegion: 'no-drag' as any }}
        >◑</button>
        <button
          onClick={() => setVisible(false)}
          style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: 14, WebkitAppRegion: 'no-drag' as any }}
        >×</button>
      </div>

      {/* Recent transcript */}
      <div style={{
        background: 'rgba(13,13,13,0.88)', borderBottom: '1px solid #1e1e1e',
        padding: '8px 12px', maxHeight: 100, overflow: 'hidden',
      }}>
        {recentLines.length === 0 ? (
          <p style={{ fontSize: 11, color: '#444', margin: 0 }}>Listening…</p>
        ) : (
          recentLines.map((e) => (
            <p key={e.id} style={{
              margin: '2px 0', fontSize: 11, lineHeight: 1.5,
              color: e.isQuestion ? '#3b82f6' : '#666',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              <span style={{ color: '#444' }}>{e.speaker}: </span>{e.text}
            </p>
          ))
        )}
      </div>

      {/* Current question */}
      {latestQuestion && (
        <div style={{
          background: 'rgba(59,130,246,0.08)', borderBottom: '1px solid rgba(59,130,246,0.2)',
          padding: '8px 12px',
        }}>
          <p style={{ fontSize: 10, fontWeight: 600, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
            {latestQuestion.questionType} question
          </p>
          <p style={{ fontSize: 12, color: '#c0c0c0', lineHeight: 1.4, margin: 0 }}>{latestQuestion.text}</p>
        </div>
      )}

      {/* Answer */}
      <div style={{
        flex: 1, background: 'rgba(10,10,10,0.92)',
        overflowY: 'auto', padding: '10px 12px',
      }}>
        {isGenerating ? (
          <p style={{ fontSize: 12, color: '#555', textAlign: 'center', marginTop: 20 }}>Generating answer…</p>
        ) : latestAnswer ? (
          <div style={{ fontSize: 12, lineHeight: 1.7, color: '#d0d0d0' }}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code: ({ node, className, children, ...props }: any) => {
                  const isBlock = className?.startsWith('language-');
                  return isBlock
                    ? <pre style={{ background: '#0a0a0a', border: '1px solid #222', borderRadius: 4, padding: '8px 10px', overflowX: 'auto', fontSize: 11 }}><code style={{ fontFamily: 'JetBrains Mono, monospace', color: '#e8e8e8' }}>{children}</code></pre>
                    : <code style={{ fontFamily: 'JetBrains Mono, monospace', background: '#1a1a1a', padding: '1px 4px', borderRadius: 3, color: '#06b6d4', fontSize: 11 }}>{children}</code>;
                },
                h2: ({ children }: any) => <h2 style={{ fontSize: 12, fontWeight: 700, color: '#e8e8e8', margin: '10px 0 4px' }}>{children}</h2>,
                h3: ({ children }: any) => <h3 style={{ fontSize: 11, fontWeight: 600, color: '#888', margin: '8px 0 3px' }}>{children}</h3>,
                strong: ({ children }: any) => <strong style={{ fontWeight: 600, color: '#e8e8e8' }}>{children}</strong>,
              }}
            >
              {latestAnswer.answerText}
            </ReactMarkdown>
            <p style={{ fontSize: 10, color: '#333', marginTop: 10 }}>
              {latestAnswer.model} · {latestAnswer.latencyMs}ms
            </p>
          </div>
        ) : (
          <p style={{ fontSize: 12, color: '#333', textAlign: 'center', marginTop: 20 }}>
            Answer appears here when a question is detected
          </p>
        )}
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('overlay-root')!).render(<Overlay />);
