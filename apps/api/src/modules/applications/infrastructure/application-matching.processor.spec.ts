import { PrismaService } from '../../../shared/database/prisma.service';
import { ApplicationMatchingProcessor } from './application-matching.processor';

describe('Matching retry worker configuration', () => {
  it.each(['', 'http://localhost:11434'])('reports worker configuration for %j', async endpoint => {
    const previous = process.env.MATCHING_EMBEDDING_URL;
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = { applicationMatch: { updateMany } } as unknown as PrismaService;
    try {
      process.env.MATCHING_EMBEDDING_URL = endpoint;
      const processor = new ApplicationMatchingProcessor(prisma);
      expect(await processor.retry('application')).toEqual({ queued: true, workerEnabled: !!endpoint });
      updateMany.mockResolvedValueOnce({ count: 0 });
      expect(await processor.retry('application')).toEqual({ queued: false, workerEnabled: !!endpoint });
    } finally {
      if (previous === undefined) delete process.env.MATCHING_EMBEDDING_URL;
      else process.env.MATCHING_EMBEDDING_URL = previous;
    }
  });
});
