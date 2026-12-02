import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import supertest from 'supertest';
import {
  UserRole,
  ViolationReason,
  ViolationReportStatus,
  ViolationTargetType,
} from '@campusjob/contracts';
import { GlobalExceptionFilter } from '../../../../shared/filters/http-exception.filter';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { IStorageService, STORAGE_SERVICE_TOKEN } from '../../../../shared/storage/storage.interface';
import { ViolationReportEntity } from '../../domain/entities/violation-report.entity';
import {
  IViolationReportRepository,
  VIOLATION_REPORT_REPOSITORY_TOKEN,
} from '../../domain/repositories/violation-report.repository.interface';
import { CreateViolationReportUseCase } from '../../application/use-cases/create-violation-report.use-case';
import { GetReportUseCase } from '../../application/use-cases/get-report.use-case';
import { ListMyReportsUseCase } from '../../application/use-cases/list-my-reports.use-case';
import { ReportsController } from './reports.controller';

const REPORT_A_ID = '11111111-1111-4111-8111-111111111111';
const REPORT_B_ID = '22222222-2222-4222-8222-222222222222';
const EVIDENCE_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const EVIDENCE_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const REPORTER_A_ID = '10000000-0000-4000-8000-000000000001';
const REPORTER_B_ID = '20000000-0000-4000-8000-000000000002';
const OUTSIDER_ID = '30000000-0000-4000-8000-000000000003';
const MODERATOR_ID = '40000000-0000-4000-8000-000000000004';
const ADMIN_ID = '50000000-0000-4000-8000-000000000005';

const STORAGE_KEY_A = 'private/reports/report-a/evidence-a.png';
const STORAGE_KEY_B = 'private/reports/report-b/evidence-b.pdf';

const FILE_CONTENT_A = Buffer.from('PNG_EVIDENCE_A_BINARY_CONTENT');
const FILE_CONTENT_B = Buffer.from('%PDF-1.4 EVIDENCE_B_SECRET_CONTENT');

const TOKEN_USERS: Record<string, { id: string; role: UserRole }> = {
  'token-reporter-a': { id: REPORTER_A_ID, role: UserRole.STUDENT },
  'token-outsider': { id: OUTSIDER_ID, role: UserRole.STUDENT },
  'token-moderator': { id: MODERATOR_ID, role: UserRole.MODERATOR },
  'token-admin': { id: ADMIN_ID, role: UserRole.ADMIN },
};

class TestJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: { id: string; role: UserRole };
    }>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const identity = TOKEN_USERS[token];
    if (!identity) {
      throw new UnauthorizedException('Invalid test token');
    }
    req.user = identity;
    return true;
  }
}

function collectKeysAndValues(obj: unknown, keys: string[] = [], strings: string[] = []): { keys: string[]; strings: string[] } {
  if (Array.isArray(obj)) {
    for (const item of obj) {
      collectKeysAndValues(item, keys, strings);
    }
  } else if (obj !== null && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      keys.push(k);
      collectKeysAndValues(v, keys, strings);
    }
  } else if (typeof obj === 'string') {
    strings.push(obj);
  }
  return { keys, strings };
}

describe('ReportsController HTTP Endpoint Security Tests (S6-M05-01)', () => {
  let app: INestApplication;
  let storageService: jest.Mocked<IStorageService>;

  const reportA = new ViolationReportEntity({
    id: REPORT_A_ID,
    reporterId: REPORTER_A_ID,
    targetType: ViolationTargetType.COMPANY,
    targetId: '66666666-6666-4666-8666-666666666666',
    targetLabel: 'Công ty A',
    reason: ViolationReason.FRAUD,
    description: 'Báo cáo A có đính kèm tệp minh chứng riêng tư.',
    status: ViolationReportStatus.UNDER_REVIEW,
    evidence: [
      {
        id: EVIDENCE_A_ID,
        kind: 'FILE',
        url: null,
        storageKey: STORAGE_KEY_A,
        fileName: 'evidence-a.png',
        note: 'Ảnh chụp minh chứng A',
      },
    ],
    moderatedAt: null,
    resolvedAt: null,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
  });

  const reportB = new ViolationReportEntity({
    id: REPORT_B_ID,
    reporterId: REPORTER_B_ID,
    targetType: ViolationTargetType.JOB,
    targetId: '77777777-7777-4777-8777-777777777777',
    targetLabel: 'Tin tuyển dụng B',
    reason: ViolationReason.SPAM,
    description: 'Báo cáo B thuộc một người dùng khác với tệp B.',
    status: ViolationReportStatus.UNDER_REVIEW,
    evidence: [
      {
        id: EVIDENCE_B_ID,
        kind: 'FILE',
        url: null,
        storageKey: STORAGE_KEY_B,
        fileName: 'evidence-b.pdf',
        note: 'Tài liệu minh chứng B',
      },
    ],
    moderatedAt: null,
    resolvedAt: null,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
  });

  const reportsById = new Map<string, ViolationReportEntity>([
    [REPORT_A_ID, reportA],
    [REPORT_B_ID, reportB],
  ]);

  beforeAll(async () => {
    const mockReportRepo: jest.Mocked<IViolationReportRepository> = {
      create: jest.fn(),
      findById: jest.fn(async (id: string) => reportsById.get(id) ?? null),
      listByReporter: jest.fn(),
      listByStatus: jest.fn(),
      markUnderReview: jest.fn(),
      markResolved: jest.fn(),
      applyModerationOutcome: jest.fn(),
      listViolationReportIds: jest.fn(),
    };

    storageService = {
      store: jest.fn(),
      read: jest.fn(async (key: string) => {
        if (key === STORAGE_KEY_A) return FILE_CONTENT_A;
        if (key === STORAGE_KEY_B) return FILE_CONTENT_B;
        throw new Error(`Unexpected storage key: ${key}`);
      }),
      delete: jest.fn(),
      exists: jest.fn(),
      getStorageRoot: jest.fn().mockReturnValue('/storage/root'),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ReportsController],
      providers: [
        GetReportUseCase,
        RolesGuard,
        { provide: CreateViolationReportUseCase, useValue: { execute: jest.fn() } },
        { provide: ListMyReportsUseCase, useValue: { execute: jest.fn() } },
        { provide: VIOLATION_REPORT_REPOSITORY_TOKEN, useValue: mockReportRepo },
        { provide: STORAGE_SERVICE_TOKEN, useValue: storageService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(TestJwtAuthGuard)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    storageService.read.mockClear();
  });

  it('rejects unauthenticated requests with 401', async () => {
    await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_A_ID}/file`)
      .expect(401);

    expect(storageService.read).not.toHaveBeenCalled();
  });

  it('EPT-01: Reporter chính chủ tải được tệp minh chứng của mình (200)', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_A_ID}/file`)
      .set('Authorization', 'Bearer token-reporter-a')
      .expect(200);

    expect(res.headers['content-type']).toContain('image/png');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(res.body)).toEqual(FILE_CONTENT_A);
    expect(storageService.read).toHaveBeenCalledTimes(1);
    expect(storageService.read).toHaveBeenCalledWith(STORAGE_KEY_A);
    expect(JSON.stringify(res.headers)).not.toContain(STORAGE_KEY_A);
  });

  it('EPT-02: Người ngoài không tải được tệp minh chứng của báo cáo người khác (404)', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_A_ID}/file`)
      .set('Authorization', 'Bearer token-outsider')
      .expect(404);

    expect(storageService.read).not.toHaveBeenCalled();
    expect(res.text).not.toContain(FILE_CONTENT_A.toString('utf8'));
    expect(res.text).not.toContain(STORAGE_KEY_A);
  });

  it('EPT-03: MODERATOR tải được tệp minh chứng theo quyền (200)', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_A_ID}/file`)
      .set('Authorization', 'Bearer token-moderator')
      .expect(200);

    expect(res.headers['content-type']).toContain('image/png');
    expect(Buffer.from(res.body)).toEqual(FILE_CONTENT_A);
    expect(storageService.read).toHaveBeenCalledTimes(1);
    expect(storageService.read).toHaveBeenCalledWith(STORAGE_KEY_A);
    expect(JSON.stringify(res.headers)).not.toContain(STORAGE_KEY_A);
  });

  it('EPT-04: ADMIN tải được tệp minh chứng theo quyền (200)', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_A_ID}/file`)
      .set('Authorization', 'Bearer token-admin')
      .expect(200);

    expect(res.headers['content-type']).toContain('image/png');
    expect(Buffer.from(res.body)).toEqual(FILE_CONTENT_A);
    expect(storageService.read).toHaveBeenCalledTimes(1);
    expect(storageService.read).toHaveBeenCalledWith(STORAGE_KEY_A);
    expect(JSON.stringify(res.headers)).not.toContain(STORAGE_KEY_A);
  });

  it('EPT-05: Cross-report Anti-IDOR — Reporter A ghép reportAId với evidenceBId của Report B trả 404', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_B_ID}/file`)
      .set('Authorization', 'Bearer token-reporter-a')
      .expect(404);

    expect(storageService.read).not.toHaveBeenCalled();
    expect(res.text).not.toContain(FILE_CONTENT_B.toString('utf8'));
    expect(res.text).not.toContain(STORAGE_KEY_B);
  });

  it('EPT-06: Cross-report Anti-IDOR — MODERATOR ghép reportAId với evidenceBId của Report B trả 404', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_B_ID}/file`)
      .set('Authorization', 'Bearer token-moderator')
      .expect(404);

    expect(storageService.read).not.toHaveBeenCalled();
    expect(res.text).not.toContain(FILE_CONTENT_B.toString('utf8'));
    expect(res.text).not.toContain(STORAGE_KEY_B);
  });

  it('EPT-07: Cross-report Anti-IDOR — ADMIN ghép reportAId với evidenceBId của Report B trả 404', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}/evidence/${EVIDENCE_B_ID}/file`)
      .set('Authorization', 'Bearer token-admin')
      .expect(404);

    expect(storageService.read).not.toHaveBeenCalled();
    expect(res.text).not.toContain(FILE_CONTENT_B.toString('utf8'));
    expect(res.text).not.toContain(STORAGE_KEY_B);
  });

  it('EPT-08: GET /api/v1/reports/:id trả về metadata hợp lệ và không lộ storageKey hoặc đường dẫn nội bộ', async () => {
    const res = await supertest(app.getHttpServer())
      .get(`/api/v1/reports/${REPORT_A_ID}`)
      .set('Authorization', 'Bearer token-reporter-a')
      .expect(200);

    expect(res.body.id).toBe(REPORT_A_ID);
    expect(res.body.evidenceCount).toBe(1);
    expect(res.body.evidence).toEqual([
      {
        id: EVIDENCE_A_ID,
        kind: 'FILE',
        url: null,
        note: 'Ảnh chụp minh chứng A',
      },
    ]);

    const { keys, strings } = collectKeysAndValues(res.body);
    expect(keys).not.toContain('storageKey');
    expect(keys).not.toContain('fileName');
    expect(strings.some((val) => val.includes(STORAGE_KEY_A) || val.includes('private/reports'))).toBe(false);
  });
});
