import { RequestHandler } from 'express';
import { getLLMProvider } from '../services/llm/llmService';

/** Receives a base64 image from client screen capture and extracts text using LLM vision (fast) */
export const ocrImage: RequestHandler = async (req, res) => {
  const { imageDataUrl } = req.body;
  if (!imageDataUrl) { res.status(400).json({ error: 'imageDataUrl required' }); return; }

  try {
    const llm = getLLMProvider();
    // Use LLM with vision to extract coding problem text
    const messages: any[] = [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Extract the coding problem text from this screenshot. Return ONLY the problem statement, constraints, and examples as plain text. Do not include any explanation.',
          },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
      },
    ];

    const response = await llm.complete(messages as any, { maxTokens: 600 });
    res.json({ text: response.text });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};
