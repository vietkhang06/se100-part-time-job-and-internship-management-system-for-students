import { ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { PrismaAuthSessionRepository } from './prisma-auth-session.repository';

describe('Auth session creation', () => {
  const input = {
    userId: 'user', accessTokenVersion: 1, tokenHash: 'hash', tokenFamily: 'family', expiresAt: new Date(),
  };

  it.each([
    ['Unable to start a transaction in the given time.', true],
    ['Transaction already closed', false],
  ] as const)('handles only transaction start timeouts: %s', async (message, timedOut) => {
    const error = new Prisma.PrismaClientKnownRequestError(message, { code: 'P2028', clientVersion: 'test' });
    const $transaction = jest.fn().mockRejectedValue(error);
    const repository = new PrismaAuthSessionRepository({ $transaction } as unknown as PrismaService);
    const result = repository.create(input);
    if (timedOut) await expect(result).rejects.toBeInstanceOf(ServiceUnavailableException);
    else await expect(result).rejects.toBe(error);
    expect($transaction).toHaveBeenCalledTimes(1);
  });
});
