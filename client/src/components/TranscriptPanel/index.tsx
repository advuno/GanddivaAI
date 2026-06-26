import React, { useEffect, useRef } from 'react';
import type { TranscriptEntry } from '../../types';

interface Props { entries: TranscriptEntry[]; }

const TYPE_LABELS: Record<string, string> = {
  behavioral: 'Behavioral', technical: 'Technical', coding: 'Coding',
  system_design: 'System Design', hr: 'HR', unknown: '',
};

export default function TranscriptPanel({ entries }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries.length]);

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Live Transcript</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{entries.length} entries</span>
      </div>
      <div className="panel-body">
        {entries.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🎙️</div>
            <p>Start a session to see live transcript</p>
            <p style={{ fontSize: 11 }}>Speak clearly — questions are detected automatically</p>
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="transcript-entry">
              <div className="transcript-meta">
                <span className="speaker-label">{entry.speaker}</span>
                {entry.isQuestion && (
                  <span className={`q-badge ${entry.questionType}`}>
                    {TYPE_LABELS[entry.questionType] || entry.questionType}
                  </span>
                )}
                <span style={{ marginLeft: 'auto' }}>
                  {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
              <div className={`transcript-text ${entry.isQuestion ? 'is-question' : ''}`}>
                {entry.text}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
