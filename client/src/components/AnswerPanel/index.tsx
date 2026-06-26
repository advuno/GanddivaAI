import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { AnswerPayload } from '../../types';

interface Props {
  answers: AnswerPayload[];
  isGenerating: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  behavioral: 'Behavioral', technical: 'Technical', coding: 'Coding',
  system_design: 'System Design', hr: 'HR', unknown: 'General',
};

export default function AnswerPanel({ answers, isGenerating }: Props) {
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">AI Suggestions</span>
        {isGenerating && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--accent)' }}>
            <span className="spinner" style={{ width: 12, height: 12 }} /> Generating…
          </span>
        )}
      </div>
      <div className="panel-body">
        {answers.length === 0 && !isGenerating ? (
          <div className="empty-state">
            <div className="empty-state-icon">💡</div>
            <p>Answers appear here automatically</p>
            <p style={{ fontSize: 11 }}>Questions are detected from the transcript</p>
          </div>
        ) : (
          answers.map((ans, i) => (
            <div key={`${ans.questionId ?? i}`} className="answer-card">
              <div className="answer-card-header">
                <span className={`q-badge ${ans.questionType}`}>
                  {TYPE_LABELS[ans.questionType]}
                </span>
                <span className="answer-question-text" title={ans.questionText}>
                  {ans.questionText}
                </span>
                <span className="latency-label">{ans.latencyMs}ms</span>
              </div>
              <div className="answer-body">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {ans.answerText}
                </ReactMarkdown>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
