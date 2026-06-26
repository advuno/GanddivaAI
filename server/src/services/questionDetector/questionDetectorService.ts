export type QuestionType =
  | 'behavioral'
  | 'technical'
  | 'coding'
  | 'system_design'
  | 'hr'
  | 'unknown';

const BEHAVIORAL_PATTERNS = [
  /tell me about (a time|when)/i,
  /describe (a situation|an experience|a time)/i,
  /give me an example/i,
  /how did you handle/i,
  /what did you do when/i,
  /have you ever/i,
  /share (an example|a story)/i,
];

const TECHNICAL_PATTERNS = [
  /what is\b/i,
  /explain\b/i,
  /how does\b/i,
  /difference between/i,
  /what('s| is) the difference/i,
  /when (would|should) you use/i,
  /what are the (advantages|disadvantages|pros|cons)/i,
  /how (would|do) you (implement|design|build)/i,
];

const CODING_PATTERNS = [
  /write (a|the) (function|code|program|algorithm)/i,
  /implement\b/i,
  /solve\b/i,
  /find\b.*(array|string|list)/i,
  /return\b.*(array|value|sum|max|min)/i,
  /code (up|out|a solution)/i,
  /leetcode/i,
  /complexity/i,
  /given (an array|a string|a list)/i,
];

const SYSTEM_DESIGN_PATTERNS = [
  /design (a|the|an)\s+\w+ system/i,
  /design (youtube|uber|twitter|instagram|whatsapp|netflix|slack)/i,
  /how (would|do) you scale/i,
  /system design/i,
  /architecture/i,
  /distributed system/i,
  /microservice/i,
];

const HR_PATTERNS = [
  /why (do you|are you|did you)/i,
  /where do you see yourself/i,
  /what are your (strengths|weaknesses)/i,
  /salary|compensation|expect/i,
  /available to start/i,
  /relocation/i,
  /tell me about yourself/i,
];

export function detectQuestionType(text: string): {
  isQuestion: boolean;
  type: QuestionType;
  confidence: number;
} {
  const trimmed = text.trim();
  if (!trimmed) return { isQuestion: false, type: 'unknown', confidence: 0 };

  // Must end with '?' OR match a strong pattern to be classified
  const hasQuestionMark = trimmed.endsWith('?');
  const startsWithQWord = /^(what|why|how|when|where|who|which|can|could|would|do|does|did|tell|describe|explain|give|walk|design|implement|write|solve)/i.test(trimmed);

  if (!hasQuestionMark && !startsWithQWord) {
    return { isQuestion: false, type: 'unknown', confidence: 0 };
  }

  // Pattern matching cascade
  for (const p of CODING_PATTERNS) {
    if (p.test(trimmed)) return { isQuestion: true, type: 'coding', confidence: 0.9 };
  }
  for (const p of SYSTEM_DESIGN_PATTERNS) {
    if (p.test(trimmed)) return { isQuestion: true, type: 'system_design', confidence: 0.9 };
  }
  for (const p of BEHAVIORAL_PATTERNS) {
    if (p.test(trimmed)) return { isQuestion: true, type: 'behavioral', confidence: 0.85 };
  }
  for (const p of TECHNICAL_PATTERNS) {
    if (p.test(trimmed)) return { isQuestion: true, type: 'technical', confidence: 0.8 };
  }
  for (const p of HR_PATTERNS) {
    if (p.test(trimmed)) return { isQuestion: true, type: 'hr', confidence: 0.8 };
  }

  if (hasQuestionMark || startsWithQWord) {
    return { isQuestion: true, type: 'technical', confidence: 0.5 };
  }

  return { isQuestion: false, type: 'unknown', confidence: 0 };
}
