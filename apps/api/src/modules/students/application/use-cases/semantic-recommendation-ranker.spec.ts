import { SemanticRecommendationRanker } from './semantic-recommendation-ranker';
import type { JobRecommendationsResponseDto } from '@campusjob/contracts';

describe('SemanticRecommendationRanker safety and cache', () => {
  const originalEnv = { ...process.env };
  const input = () => ({ items: [{ job: { title: 'Java developer', description: 'Java API', skills: ['Java'] }, score: 1 }] }) as JobRecommendationsResponseDto;
  beforeEach(() => { process.env.ENABLE_SEMANTIC_RECOMMENDATIONS = 'true'; process.env.MATCHING_EMBEDDING_URL = 'http://127.0.0.1:11434'; });
  afterEach(() => { process.env = { ...originalEnv }; jest.restoreAllMocks(); });
  const vector = () => Array.from({ length: 1024 }, (_, i) => i === 0 ? 1 : 0);
  const provider = () => {
    let digest = 'digest-1';
    const embed = jest.fn((body: { input: string[] }) => ({ embeddings: body.input.map(vector) }));
    jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => ({ ok: true,
      json: async () => String(url).endsWith('/api/tags') ? { models: [{ name: 'bge-m3:latest', digest }] } : embed(JSON.parse(init?.body as string)),
    }) as Response);
    return { embed, revision: () => { digest = 'digest-2'; } };
  };
  it('caches unchanged content, invalidates modified content and model digest, preserves skill score', async () => {
    const api = provider(), ranker = new SemanticRecommendationRanker(), source = input();
    expect((await ranker.rank(source, ['Java'])).items[0].score).toBe(1);
    await ranker.rank(source, ['Java']); expect(api.embed).toHaveBeenCalledTimes(1);
    source.items[0].job.description = 'Changed description';
    await ranker.rank(source, ['Java']); expect(api.embed.mock.calls[1][0].input).toHaveLength(1);
    api.revision(); await ranker.rank(source, ['Java']); expect(api.embed.mock.calls[2][0].input).toHaveLength(2);
  });
  it('rejects malformed and zero vectors instead of returning false semantic success', async () => {
    const api = provider(); api.embed.mockReturnValue({ embeddings: [Array(1024).fill(0), vector()] });
    const result = await new SemanticRecommendationRanker().rank(input(), ['Java']);
    expect(result.ranking?.mode).toBe('RULE_BASED'); expect(result.items[0].semanticScore).toBeUndefined();
  });
  it('does not call inference for disabled mode or empty profiles', async () => {
    const api = provider(), ranker = new SemanticRecommendationRanker();
    await ranker.rank(input(), []); process.env.ENABLE_SEMANTIC_RECOMMENDATIONS = 'false';
    await ranker.rank(input(), ['Java']); expect(api.embed).not.toHaveBeenCalled();
  });
});
