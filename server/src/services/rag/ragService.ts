import fs from 'fs';
import path from 'path';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

interface VectorEntry {
  id: string;
  docId: string;
  docType: 'resume' | 'jd' | 'note';
  text: string;
  embedding: number[];
}

// Lazy-loaded transformer pipeline
let embedder: ((texts: string[]) => Promise<number[][]>) | null = null;

async function getEmbedder() {
  if (embedder) return embedder;

  // Dynamic import to avoid loading heavy model at startup
  const { pipeline } = await import('@xenova/transformers');
  const pipe = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
    quantized: true,
  });

  embedder = async (texts: string[]) => {
    const results: number[][] = [];
    for (const t of texts) {
      const out = await pipe(t, { pooling: 'mean', normalize: true });
      results.push(Array.from(out.data as Float32Array));
    }
    return results;
  };

  logger.info('Embedding model loaded (all-MiniLM-L6-v2)');
  return embedder;
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-8);
}

class RAGService {
  private dbPath: string;
  private entries: VectorEntry[] = [];

  constructor() {
    this.dbPath = path.resolve(env.vectorDbPath, 'vectors.json');
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.load();
  }

  private load() {
    if (fs.existsSync(this.dbPath)) {
      try {
        this.entries = JSON.parse(fs.readFileSync(this.dbPath, 'utf-8'));
        logger.info(`RAG: loaded ${this.entries.length} vectors`);
      } catch {
        this.entries = [];
      }
    }
  }

  private save() {
    fs.writeFileSync(this.dbPath, JSON.stringify(this.entries), 'utf-8');
  }

  async addChunks(
    docId: string,
    docType: VectorEntry['docType'],
    chunks: string[]
  ): Promise<void> {
    // Remove old entries for this doc
    this.entries = this.entries.filter((e) => e.docId !== docId);

    const embed = await getEmbedder();
    const embeddings = await embed(chunks);

    const newEntries: VectorEntry[] = chunks.map((text, i) => ({
      id: `${docId}_${i}`,
      docId,
      docType,
      text,
      embedding: embeddings[i],
    }));

    this.entries.push(...newEntries);
    this.save();
    logger.info(`RAG: indexed ${newEntries.length} chunks for ${docId}`);
  }

  async search(
    query: string,
    topK = 5,
    filter?: { docType?: VectorEntry['docType']; docId?: string }
  ): Promise<{ text: string; score: number; docId: string }[]> {
    if (this.entries.length === 0) return [];

    const embed = await getEmbedder();
    const [qEmb] = await embed([query]);

    let pool = this.entries;
    if (filter?.docType) pool = pool.filter((e) => e.docType === filter.docType);
    if (filter?.docId) pool = pool.filter((e) => e.docId === filter.docId);

    const scored = pool
      .map((e) => ({ text: e.text, score: cosineSim(qEmb, e.embedding), docId: e.docId }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return scored;
  }

  removeDoc(docId: string): void {
    this.entries = this.entries.filter((e) => e.docId !== docId);
    this.save();
  }
}

export const ragService = new RAGService();
