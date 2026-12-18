import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/database/prisma.service';
import { calculateMatching, CapturedMatchingInput } from '../domain/cv-jd-matching';
import type { MatchingRetryResponseDto } from '@campusjob/contracts';

const json = (value: unknown) => value as Prisma.InputJsonValue;
const pending = ['PENDING_VECTOR', 'FALLBACK_USED'];
const validVector = (value: number[]) => value.length === 1024 && value.every(x => Number.isFinite(x)) && value.some(x => x !== 0);

/** DB leases allow multiple API processes and recovery after a process exits. */
@Injectable()
export class ApplicationMatchingProcessor implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.MATCHING_EMBEDDING_URL?.trim()) {
      this.timer = setInterval(() => { void this.tick().catch(() => undefined); }, 5000);
      this.timer.unref();
    }
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async retry(applicationId: string): Promise<MatchingRetryResponseDto> {
    const changed = await this.prisma.applicationMatch.updateMany({
      where: { applicationId, state: { in: pending }, application: { status: { not: 'WITHDRAWN' } },
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }] },
      data: { attempts: 0, nextAttemptAt: new Date(), leaseOwner: null, leaseUntil: null },
    });
    return { queued: changed.count === 1, workerEnabled: !!process.env.MATCHING_EMBEDDING_URL?.trim() };
  }

  // shortcut: One item per poll; move to dedicated workers if measured backlog exceeds the review SLA.
  async tick(): Promise<void> {
    if (this.running || !process.env.MATCHING_EMBEDDING_URL?.trim()) return;
    this.running = true;
    try {
      const now = new Date();
      const row = await this.prisma.applicationMatch.findFirst({
        where: { state: { in: pending }, attempts: { lt: 5 }, nextAttemptAt: { lte: now },
          OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }], application: { status: { not: 'WITHDRAWN' } } },
        orderBy: [{ nextAttemptAt: 'asc' }, { applicationId: 'asc' }],
      });
      if (!row) return;
      const owner = randomUUID(), leaseUntil = new Date(now.getTime() + 180000);
      const claimed = await this.prisma.applicationMatch.updateMany({
        where: { applicationId: row.applicationId, attempts: row.attempts, input: { equals: row.input as Prisma.InputJsonValue }, state: { in: pending },
          OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
        data: { leaseOwner: owner, leaseUntil, attempts: { increment: 1 } },
      });
      if (!claimed.count) return;
      const input = row.input as unknown as CapturedMatchingInput;
      let cv = row.cvEmbedding, jd = row.jdEmbedding, model = row.embeddingModel, digest = row.modelDigest;
      let errorCode = 'EMBEDDING_UNAVAILABLE';
      try {
        if (!model || !digest || !cv.length || !jd.length) {
          const evidence = await this.embed(input);
          ({ cv, jd, model, digest } = evidence);
          // Pin generated vectors before SQL so retries retain the same model revision.
          const saved = await this.prisma.applicationMatch.updateMany({
            where: { applicationId: row.applicationId, leaseOwner: owner, leaseUntil: { gt: new Date() } },
            data: { cvEmbedding: cv, jdEmbedding: jd, embeddingModel: model, modelDigest: digest },
          });
          if (!saved.count) return;
        }
        errorCode = 'PGVECTOR_UNAVAILABLE';
        if (!validVector(cv) || !validVector(jd)) throw new Error('Invalid cached vectors');
        const vectors = [cv, jd].map(value => `[${value.join(',')}]`);
        const scores = await this.prisma.$queryRaw<{ score: number | null }[]>`
          SELECT ((1 - (${vectors[0]}::vector <=> ${vectors[1]}::vector)) * 100)::float8 AS score`;
        if (scores.length !== 1 || typeof scores[0].score !== 'number' || !Number.isFinite(scores[0].score)) throw new Error('Invalid native score');
        const result = calculateMatching(input, { score: Math.max(0, Math.min(100, scores[0].score!)), model, digest, dimension: 1024 });
        result.evaluatedAt = new Date().toISOString();
        await this.prisma.applicationMatch.updateMany({
          where: { applicationId: row.applicationId, leaseOwner: owner, leaseUntil: { gt: new Date() },
            application: { status: { not: 'WITHDRAWN' } } },
          data: { state: result.calculationStatus, result: json(result), leaseOwner: null, leaseUntil: null, lastErrorCode: null },
        });
      } catch {
        const result = calculateMatching(input, undefined, errorCode === 'PGVECTOR_UNAVAILABLE');
        result.reason = row.attempts >= 4 ? 'RETRY_EXHAUSTED' : errorCode;
        await this.prisma.applicationMatch.updateMany({
          where: { applicationId: row.applicationId, leaseOwner: owner, leaseUntil: { gt: new Date() } },
          data: { state: result.calculationStatus, result: json(result), lastErrorCode: errorCode,
            nextAttemptAt: new Date(Date.now() + Math.min(3600000, 30000 * 2 ** row.attempts)), leaseOwner: null, leaseUntil: null },
        });
      }
    } finally { this.running = false; }
  }

  private async embed(input: CapturedMatchingInput) {
    const base = process.env.MATCHING_EMBEDDING_URL!.replace(/\/$/, '');
    const model = process.env.MATCHING_EMBEDDING_MODEL || 'bge-m3:latest';
    const read = async (path: string, body?: unknown): Promise<Record<string, unknown>> => {
      const response = await fetch(`${base}${path}`, {
        method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(45000), redirect: 'error',
      });
      if (!response.ok) throw new Error('Embedding provider failed');
      return response.json() as Promise<Record<string, unknown>>;
    };
    const getDigest = async () => {
      const data = await read('/api/tags');
      const models = data.models as { name: string; digest: string }[];
      const found = models?.find(x => x.name === model);
      if (!found?.digest) throw new Error('Model revision is unknown');
      return found.digest;
    };
    const digest = await getDigest();
    const data = await read('/api/embed', { model, input: [input.cvText, input.jdText], truncate: false });
    const vectors = data.embeddings as number[][];
    if (!Array.isArray(vectors) || vectors.length !== 2 || vectors.some(vector =>
      !Array.isArray(vector) || vector.length !== 1024 || vector.some(x => typeof x !== 'number' || !Number.isFinite(x)) ||
      !vector.some(x => x !== 0))) throw new Error('Invalid embedding');
    if (await getDigest() !== digest) throw new Error('Model changed during embedding');
    return { cv: vectors[0], jd: vectors[1], model, digest };
  }
}
