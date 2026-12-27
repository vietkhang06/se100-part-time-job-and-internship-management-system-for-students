import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import type { JobRecommendationsResponseDto } from '@campusjob/contracts';

/** Optional semantic reranking of the existing eligible UC15 shortlist (at most 20).
 * Skill scores retain their existing meaning. No application snapshot vectors are reused.
 */
@Injectable()
export class SemanticRecommendationRanker {
  private readonly cache = new Map<string, number[]>();
  private active = false;

  async rank(result: JobRecommendationsResponseDto, skills: string[]): Promise<JobRecommendationsResponseDto> {
    const fallback = (): JobRecommendationsResponseDto => ({ ...result, ranking: { mode: 'RULE_BASED' } });
    if (process.env.ENABLE_SEMANTIC_RECOMMENDATIONS !== 'true' || !skills.length || !result.items.length || this.active) return fallback();
    const base = process.env.MATCHING_EMBEDDING_URL?.replace(/\/$/, '');
    if (!base) return fallback();
    this.active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const model = process.env.MATCHING_EMBEDDING_MODEL || 'bge-m3:latest';
      const read = async (path: string, body?: unknown) => {
        const response = await fetch(base + path, { method: body ? 'POST' : 'GET',
          headers: body ? { 'Content-Type': 'application/json' } : undefined,
          body: body ? JSON.stringify(body) : undefined, signal: controller.signal, redirect: 'error' });
        if (!response.ok) throw new Error('Provider unavailable');
        return response.json();
      };
      const digestOf = async (): Promise<string> => {
        const data = await read('/api/tags');
        const digest = data.models?.find((m: { name: string }) => m.name === model)?.digest;
        if (typeof digest !== 'string' || !digest) throw new Error('Unknown model revision');
        return digest;
      };
      const digest = await digestOf();
      const texts = [JSON.stringify({ representation: 'uc15-skills-v1', skills: [...skills].sort() }),
        ...result.items.map(({ job }) => JSON.stringify({ representation: 'uc15-job-v1', title: job.title,
          description: job.description, skills: job.skills, preferredSkills: job.preferredSkills }))];
      const keys = texts.map(text => createHash('sha256').update(JSON.stringify([base, model, digest, text])).digest('hex'));
      const missing = [...new Set(keys.filter(key => !this.cache.has(key)))];
      if (missing.length) {
        const data = await read('/api/embed', { model, input: missing.map(key => texts[keys.indexOf(key)]), truncate: false });
        const vectors: number[][] = data.embeddings;
        if (!Array.isArray(vectors) || vectors.length !== missing.length || vectors.some(v => !Array.isArray(v) ||
          v.length !== 1024 || v.some(x => typeof x !== 'number' || !Number.isFinite(x)) || !v.some(x => x !== 0))) throw new Error('Invalid vectors');
        if (await digestOf() !== digest) throw new Error('Model changed');
        if (this.cache.size + missing.length > 500) this.cache.clear();
        missing.forEach((key, i) => this.cache.set(key, vectors[i]));
      }
      const query = this.cache.get(keys[0])!;
      const cosine = (v: number[]) => {
        const dot = query.reduce((s, x, i) => s + x * v[i], 0);
        return Math.max(-1, Math.min(1, dot / Math.hypot(...query) / Math.hypot(...v)));
      };
      const items = result.items.map((item, i) => ({ ...item, semanticScore: cosine(this.cache.get(keys[i + 1])!) }));
      // Lexicographic ranking avoids an unevaluated weighted blend. Stable skill order breaks semantic ties.
      items.sort((a, b) => b.semanticScore - a.semanticScore);
      return { ...result, items, ranking: { mode: 'SEMANTIC_RERANK', model, modelDigest: digest,
        dimension: 1024, candidateCount: items.length, representation: 'uc15-v1' } };
    } catch { return fallback(); }
    finally { clearTimeout(timer); this.active = false; }
  }
}
