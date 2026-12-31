import { setAccessToken } from './api-client';
import {
  createReview,
  listEmployerReviews,
  listMyReviews,
  replyToReview,
} from './reviews-api';

describe('reviews-api client (UI-M05-02)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setAccessToken('test-auth-token');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAccessToken(null);
    jest.restoreAllMocks();
  });

  it('lists candidate reviews via GET /reviews/mine', async () => {
    const mockResponse = {
      data: [
        {
          id: 'rev-1',
          rating: 5,
          comment: 'Môi trường tốt',
          visibility: 'VISIBLE',
          createdAt: '2026-12-01T10:00:00.000Z',
          reply: null,
        },
      ],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    };

    const fetchMock = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    } as Response);

    globalThis.fetch = fetchMock;

    const result = await listMyReviews(1, 10);
    expect(result).toEqual(mockResponse);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/reviews/mine?page=1&limit=10');
    expect(init.headers['Authorization']).toBe('Bearer test-auth-token');
  });

  it('lists employer reviews via GET /reviews/employer', async () => {
    const mockResponse = {
      summary: {
        averageRating: 4.5,
        totalReviews: 2,
        distribution: { '5': 1, '4': 1, '3': 0, '2': 0, '1': 0 },
      },
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
    };

    const fetchMock = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    } as Response);

    globalThis.fetch = fetchMock;

    const result = await listEmployerReviews(1, 10);
    expect(result).toEqual(mockResponse);
    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain('/reviews/employer?page=1&limit=10');
  });

  it('submits a review via POST /reviews', async () => {
    const mockReview = { id: 'rev-2', rating: 4, comment: 'Ổn' };
    const fetchMock = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => mockReview,
    } as Response);

    globalThis.fetch = fetchMock;

    const result = await createReview({
      applicationId: 'app-1',
      rating: 4,
      jobClarityRating: 4,
      communicationRating: 5,
      termsTransparencyRating: 4,
      comment: 'Ổn',
    });

    expect(result).toEqual(mockReview);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/reviews');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      applicationId: 'app-1',
      rating: 4,
      jobClarityRating: 4,
      communicationRating: 5,
      termsTransparencyRating: 4,
      comment: 'Ổn',
    });
  });

  it('submits a one-time reply via POST /reviews/:id/reply', async () => {
    const mockReply = {
      id: 'rev-1',
      reply: {
        id: 'rep-1',
        content: 'Cảm ơn bạn!',
        createdAt: '2026-12-02T10:00:00.000Z',
      },
    };
    const fetchMock = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => mockReply,
    } as Response);

    globalThis.fetch = fetchMock;

    const result = await replyToReview('rev-1', 'Cảm ơn bạn!');
    expect(result).toEqual(mockReply);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/reviews/rev-1/reply');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ content: 'Cảm ơn bạn!' });
  });
});
