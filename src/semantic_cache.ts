export interface CacheEntry {
  key: string;
  prompt: string;
  vec: Map<string, number>;
  norm: number;
  response: unknown;
  model: string;
  createdAt: number;
  savedCostUsd: number;
}

export interface CacheLookupResult {
  hit: boolean;
  similarity: number;
  entry?: CacheEntry;
}

/**
 * Local zero-dependency semantic cache using normalized character-trigram
 * cosine similarity with an exact-match fast path.
 */
export class SemanticCache {
  private readonly entries: CacheEntry[] = [];
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly similarityThreshold: number;
  public hits = 0;
  public misses = 0;

  public constructor(options: { maxEntries?: number; ttlMs?: number; similarityThreshold?: number } = {}) {
    this.maxEntries = options.maxEntries ?? 1000;
    this.ttlMs = options.ttlMs ?? 3600_000;
    this.similarityThreshold = options.similarityThreshold ?? 0.85;
  }

  public lookup(prompt: string): CacheLookupResult {
    const now = Date.now();
    const normPrompt = this.normalize(prompt);

    for (let i = this.entries.length - 1; i >= 0; i--) {
      if (now - this.entries[i].createdAt > this.ttlMs) {
        this.entries.splice(i, 1);
      }
    }

    for (const e of this.entries) {
      if (e.key === normPrompt) {
        this.hits++;
        return { hit: true, similarity: 1.0, entry: e };
      }
    }

    const { vec, norm } = this.vectorize(normPrompt);
    let bestScore = 0;
    let bestEntry: CacheEntry | undefined;

    for (const e of this.entries) {
      const sim = this.cosine(vec, norm, e.vec, e.norm);
      if (sim > bestScore) {
        bestScore = sim;
        bestEntry = e;
      }
    }

    if (bestEntry && bestScore >= this.similarityThreshold) {
      this.hits++;
      return { hit: true, similarity: parseFloat(bestScore.toFixed(4)), entry: bestEntry };
    }

    this.misses++;
    return { hit: false, similarity: parseFloat(bestScore.toFixed(4)) };
  }

  public set(prompt: string, response: unknown, model: string, savedCostUsd = 0.004): void {
    const normPrompt = this.normalize(prompt);
    const { vec, norm } = this.vectorize(normPrompt);
    if (this.entries.length >= this.maxEntries) {
      this.entries.shift();
    }
    this.entries.push({
      key: normPrompt,
      prompt,
      vec,
      norm,
      response,
      model,
      createdAt: Date.now(),
      savedCostUsd,
    });
  }

  public size(): number {
    return this.entries.length;
  }

  private normalize(text: string): string {
    return text.toLowerCase().replace(/\s+/g, ' ').trim();
  }

  private vectorize(text: string): { vec: Map<string, number>; norm: number } {
    const vec = new Map<string, number>();
    const padded = ` ${text} `;
    for (let i = 0; i <= padded.length - 3; i++) {
      const gram = padded.slice(i, i + 3);
      vec.set(gram, (vec.get(gram) ?? 0) + 1);
    }
    let sumSq = 0;
    for (const v of vec.values()) sumSq += v * v;
    return { vec, norm: Math.sqrt(sumSq) || 1 };
  }

  private cosine(a: Map<string, number>, normA: number, b: Map<string, number>, normB: number): number {
    let dot = 0;
    for (const [k, v] of a) {
      const bv = b.get(k);
      if (bv !== undefined) dot += v * bv;
    }
    return dot / (normA * normB);
  }
}
