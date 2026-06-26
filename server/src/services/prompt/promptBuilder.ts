import { ragService } from '../rag/ragService';
import type { QuestionType } from '../questionDetector/questionDetectorService';
import type { LLMMessage, LLMContentPart } from '../llm/types';

interface QAPair {
  question: string;
  answer: string;
}

interface BuildPromptArgs {
  questionText: string;
  questionType: QuestionType;
  transcript: string;
  activeResumeId?: string;
  activeJdId?: string;
  conversationHistory?: QAPair[];
  screenCapture?: string | null;  // base64 PNG — included as vision context
}

export async function buildPrompt(args: BuildPromptArgs): Promise<LLMMessage[]> {
  const { questionText, questionType, transcript, activeResumeId, activeJdId, conversationHistory = [], screenCapture } = args;

  // Retrieve relevant context chunks
  const resumeChunks = activeResumeId
    ? await ragService.search(questionText, 3, { docType: 'resume', docId: activeResumeId })
    : await ragService.search(questionText, 3, { docType: 'resume' });

  const jdChunks = activeJdId
    ? await ragService.search(questionText, 2, { docType: 'jd', docId: activeJdId })
    : [];

  const resumeContext = resumeChunks.map((c) => c.text).join('\n---\n');
  const jdContext = jdChunks.map((c) => c.text).join('\n---\n');

  const formatInstructions = getFormatInstructions(questionType);

  const systemPrompt = `You are GandivaAI, a real-time interview coaching assistant.
Your job is to help the candidate answer interview questions clearly and confidently.
Be concise, practical, and specific. Do NOT use filler phrases.
Answer only in text — no voice, no audio.

${resumeContext ? `## Candidate Resume Context\n${resumeContext}` : ''}
${jdContext ? `## Job Description Context\n${jdContext}` : ''}

${formatInstructions}`;

  // Build conversation history section so the AI knows what was already discussed
  const historySection = conversationHistory.length > 0
    ? `## Previous Questions & Answers This Interview\n` +
      conversationHistory
        .map((qa, i) =>
          `### Q${i + 1}: ${qa.question}\n**Answer given:** ${qa.answer.slice(0, 400)}${qa.answer.length > 400 ? '...' : ''}`
        )
        .join('\n\n') +
      '\n\nUse the above history to avoid repeating yourself and to stay consistent with prior answers.'
    : '';

  // Build user message — with optional screen capture as vision context
  const userTextContent = `## Recent Interview Transcript
${transcript || '(No transcript yet)'}

${historySection}

## Current Question
${questionText}

Please provide the best possible answer for the candidate.`;

  const userMessage: LLMMessage = screenCapture
    ? {
        role: 'user',
        content: [
          {
            type: 'image_url',
            image_url: { url: `data:image/png;base64,${screenCapture}` },
          } as LLMContentPart,
          { type: 'text', text: userTextContent } as LLMContentPart,
        ],
      }
    : { role: 'user', content: userTextContent };

  return [
    { role: 'system', content: systemPrompt },
    userMessage,
  ];
}

function getFormatInstructions(type: QuestionType): string {
  switch (type) {
    case 'behavioral':
      return `## Answer Format
Use the STAR method:
**Situation**: (1-2 sentences)
**Task**: (1 sentence)
**Action**: (2-3 sentences, specific to candidate's experience)
**Result**: (1-2 sentences with measurable outcome)
Then provide a 60-second spoken version and 30-second spoken version.`;

    case 'coding':
      return `## Answer Format
1. **Approach**: Explain the algorithm in plain English first
2. **Code**: Provide clean, well-commented code
3. **Complexity**: State Time and Space complexity
4. **Edge Cases**: List important edge cases to mention`;

    case 'system_design':
      return `## Answer Format
1. **Requirements**: Functional + Non-functional
2. **High-Level Design**: Key components and data flow
3. **API Design**: Core endpoints/interfaces
4. **Database**: Schema and storage choices
5. **Scaling**: How to handle load
6. **Trade-offs**: Key decisions and why`;

    case 'technical':
      return `## Answer Format
Give a clear, structured technical answer. Start with the core concept, then add depth.
Include examples where helpful. Keep it under 3 minutes spoken.`;

    case 'hr':
      return `## Answer Format
Give an authentic, concise answer aligned with the candidate's background.
Be positive and forward-looking. Keep it under 90 seconds spoken.`;

    default:
      return `## Answer Format
Provide a clear, structured answer. Be specific and use examples from the resume if relevant.`;
  }
}
