import { EventEmitter } from 'events';
import { detectQuestionType, QuestionType } from '../questionDetector/questionDetectorService';

export interface TranscriptEntry {
  id: string;
  speaker: 'interviewer' | 'candidate' | 'unknown';
  text: string;
  timestamp: string;
  isQuestion: boolean;
  questionType: QuestionType;
}

class TranscriptManager extends EventEmitter {
  private sessionId: string | null = null;
  private entries: TranscriptEntry[] = [];

  startSession(sessionId: string) {
    this.sessionId = sessionId;
    this.entries = [];
  }

  endSession() {
    this.sessionId = null;
  }

  addEntry(
    text: string,
    speaker: TranscriptEntry['speaker'] = 'unknown'
  ): TranscriptEntry {
    const { isQuestion, type } = detectQuestionType(text);

    const entry: TranscriptEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      speaker,
      text: text.trim(),
      timestamp: new Date().toISOString(),
      isQuestion,
      questionType: type,
    };

    this.entries.push(entry);
    this.emit('entry', entry);

    if (isQuestion) {
      this.emit('question', entry);
    }

    return entry;
  }

  getAll(): TranscriptEntry[] {
    return [...this.entries];
  }

  getLast(n = 10): TranscriptEntry[] {
    return this.entries.slice(-n);
  }

  /** Returns last N entries as a readable string for LLM context */
  getRecentText(n = 8): string {
    return this.getLast(n)
      .map((e) => `[${e.speaker}]: ${e.text}`)
      .join('\n');
  }

  clear() {
    this.entries = [];
  }
}

export const transcriptManager = new TranscriptManager();
