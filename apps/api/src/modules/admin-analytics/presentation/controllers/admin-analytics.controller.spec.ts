import { CanActivate, ExecutionContext, INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole } from '@campusjob/contracts';
import supertest from 'supertest';
import { GlobalExceptionFilter } from '../../../../shared/filters/http-exception.filter';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { AdminAnalyticsService } from '../../application/services/admin-analytics.service';
import { normalizeReportFilters } from '../../application/services/report-period';
import { AdminAnalyticsController } from './admin-analytics.controller';

const identityByToken: Record<string, { id: string; role: UserRole }> = {
  admin: { id: 'admin-1', role: UserRole.ADMIN },
  student: { id: 'student-1', role: UserRole.STUDENT },
  employer: { id: 'employer-1', role: UserRole.EMPLOYER },
};

class TestJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: { id: string; role: UserRole } }>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedException('Missing test token');
    const user = identityByToken[authorization.slice('Bearer '.length)];
    if (!user) throw new UnauthorizedException('Invalid test token');
    request.user = user;
    return true;
  }
}

describe('AdminAnalyticsController HTTP security and validation', () => {
  let app: INestApplication;
  const reportService = {
    index: jest.fn(() => ({ reports: [] })),
    getReport: jest.fn((reportId: string, query: Record<string, unknown>) => {
      normalizeReportFilters(reportId as 'RPT-01', query);
      return { reportId, status: 'AVAILABLE', data: { total: 1, items: [] }, pendingDecisions: [] };
    }),
    exportReport: jest.fn(async (reportId: string, query: Record<string, unknown>, format: 'csv' | 'json') => {
      normalizeReportFilters(reportId as 'RPT-01', query);
      return { statusCode: 200, contentType: format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8', filename: `campusjob_${reportId}.${format}`, body: format === 'csv' ? 'status\r\nAVAILABLE\r\n' : JSON.stringify({ status: 'AVAILABLE' }) };
    }),
  };

  const routes = [
    '/api/v1/admin/analytics/reports',
    '/api/v1/admin/analytics/reports/RPT-01?from=2026-11-01&to=2026-11-30&timezone=UTC',
    '/api/v1/admin/analytics/reports/RPT-01/export?from=2026-11-01&to=2026-11-30&timezone=UTC&format=json',
  ];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminAnalyticsController],
      providers: [RolesGuard, { provide: AdminAnalyticsService, useValue: reportService }],
    }).overrideGuard(JwtAuthGuard).useClass(TestJwtGuard).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => { await app.close(); });

  it('allows Admin on summary, report, and export routes', async () => {
    for (const route of routes) await supertest(app.getHttpServer()).get(route).set('Authorization', 'Bearer admin').expect(200);
    expect(reportService.getReport).toHaveBeenCalled();
    expect(reportService.exportReport).toHaveBeenCalled();
  });

  it.each(['student', 'employer'])('rejects %s with 403 from every protected route', async (token) => {
    for (const route of routes) await supertest(app.getHttpServer()).get(route).set('Authorization', `Bearer ${token}`).expect(403);
  });

  it('rejects unauthenticated access with 401 from every protected route', async () => {
    for (const route of routes) await supertest(app.getHttpServer()).get(route).expect(401);
  });

  it.each([
    ['from after to', 'from=2026-12-01&to=2026-11-30&timezone=UTC'],
    ['malformed ISO date', 'from=2026-11-1&to=2026-11-30&timezone=UTC'],
    ['impossible ISO date', 'from=2026-02-30&to=2026-03-01&timezone=UTC'],
    ['unsupported timezone', 'from=2026-11-01&to=2026-11-30&timezone=GMT'],
    ['unsupported granularity', 'from=2026-11-01&to=2026-11-30&timezone=UTC&granularity=day'],
  ])('returns 400 for %s', async (_description, query) => {
    await supertest(app.getHttpServer())
      .get(`/api/v1/admin/analytics/reports/RPT-01?${query}`)
      .set('Authorization', 'Bearer admin')
      .expect(400);
  });
});
