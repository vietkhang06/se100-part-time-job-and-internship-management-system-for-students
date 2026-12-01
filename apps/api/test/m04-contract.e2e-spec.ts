import { CanActivate, ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { M04Workflow } from '../src/modules/applications/application/m04-workflow';
import { M04WorkflowError } from '../src/modules/applications/application/m04-ports';
import { M04Controller } from '../src/modules/applications/presentation/m04.controller';
import { JwtAuthGuard } from '../src/shared/guards/jwt-auth.guard';
import { RolesGuard } from '../src/shared/guards/roles.guard';

class FixtureJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const id = req.headers['x-test-user'];
    const vaiTro = req.headers['x-test-role'];
    if (!id || !vaiTro) return false;
    req.user = { maTaiKhoan: id, vaiTro };
    return true;
  }
}

describe('M04 API contract with fixture adapters', () => {
  let app: INestApplication;
  const workflow = {
    submit: jest.fn(), getMineDetail: jest.fn(), markViewed: jest.fn(), listCandidates: jest.fn(),
    getCandidateDetail: jest.fn(), invite: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [M04Controller],
      providers: [
        { provide: M04Workflow, useValue: workflow },
        RolesGuard,
      ],
    }).overrideGuard(JwtAuthGuard).useClass(FixtureJwtGuard).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => { await app.close(); });
  beforeEach(() => jest.clearAllMocks());

  it('accepts a student application request and passes only authenticated identity to the workflow', async () => {
    workflow.submit.mockResolvedValue({ maPhieu: 'app-1' });
    await request(app.getHttpServer()).post('/api/v1/jobs/job-a/apply')
      .set('x-test-user', 'student-a').set('x-test-role', 'STUDENT')
      .send({ maCV: 'cv-1', thuGioiThieu: 'Hello' })
      .expect(201, { maPhieu: 'app-1' });
    expect(workflow.submit).toHaveBeenCalledWith('student-a', 'job-a', 'cv-1', 'Hello');
  });

  it('blocks the wrong role and rejects an invalid application request', async () => {
    await request(app.getHttpServer()).post('/api/v1/jobs/job-a/apply')
      .set('x-test-user', 'employer-a').set('x-test-role', 'EMPLOYER')
      .send({ maCV: 'cv-1' }).expect(403);
    await request(app.getHttpServer()).post('/api/v1/jobs/job-a/apply')
      .set('x-test-user', 'student-a').set('x-test-role', 'STUDENT')
      .send({ maCV: '' }).expect(400);
    expect(workflow.submit).not.toHaveBeenCalled();
  });

  it('maps resource ownership errors to 404/403 without leaking application data', async () => {
    workflow.getMineDetail.mockRejectedValue(new M04WorkflowError('NOT_FOUND'));
    await request(app.getHttpServer()).get('/api/v1/applications/me/app-foreign')
      .set('x-test-user', 'student-a').set('x-test-role', 'STUDENT')
      .expect(404);
    workflow.getCandidateDetail.mockRejectedValue(new M04WorkflowError('FORBIDDEN'));
    await request(app.getHttpServer()).get('/api/v1/employer/applications/app-foreign')
      .set('x-test-user', 'employer-a').set('x-test-role', 'EMPLOYER')
      .expect(403);
  });

  it('validates invitation input before calling the workflow', async () => {
    await request(app.getHttpServer()).post('/api/v1/employer/applications/app-1/interviews')
      .set('x-test-user', 'employer-a').set('x-test-role', 'EMPLOYER')
      .send({ thoiGian: 'not-a-date', hinhThuc: 'ONLINE', diaDiemHoacLienKet: 'https://example.org' })
      .expect(400);
    expect(workflow.invite).not.toHaveBeenCalled();
    await request(app.getHttpServer()).post('/api/v1/employer/applications/app-1/interviews')
      .set('x-test-user', 'employer-a').set('x-test-role', 'EMPLOYER')
      .send({ thoiGian: '2026-12-01T10:00:00', hinhThuc: 'ONLINE', diaDiemHoacLienKet: 'https://example.org' })
      .expect(400);
  });

  it('transforms and validates candidate pagination and sort query', async () => {
    workflow.listCandidates.mockResolvedValue({ data: [], meta: { page: 2, pageSize: 10, total: 0, totalPages: 0 } });
    await request(app.getHttpServer()).get('/api/v1/employer/jobs/job-a/applications?sort=desc&page=2&pageSize=10')
      .set('x-test-user', 'employer-a').set('x-test-role', 'EMPLOYER')
      .expect(200);
    expect(workflow.listCandidates).toHaveBeenCalledWith('employer-a', 'job-a', {
      sort: 'desc', page: 2, pageSize: 10,
    });
  });

  it('maps QUOTA_EXCEEDED to HTTP 409 with explicit error code (S3-M04-03)', async () => {
    workflow.submit.mockRejectedValue(new M04WorkflowError('QUOTA_EXCEEDED'));
    const res = await request(app.getHttpServer()).post('/api/v1/jobs/job-a/apply')
      .set('x-test-user', 'student-a').set('x-test-role', 'STUDENT')
      .send({ maCV: 'cv-1' })
      .expect(409);
    expect(res.body.code).toBe('QUOTA_EXCEEDED');
  });

  it('returns the application lock expiry without internal sanction information', async () => {
    const until = new Date('2035-01-01T00:00:00.000Z');
    workflow.submit.mockRejectedValue(new M04WorkflowError('APPLICATION_LOCKED', until));
    const response = await request(app.getHttpServer()).post('/api/v1/jobs/job-a/apply')
      .set('x-test-user', 'student-a').set('x-test-role', 'STUDENT')
      .send({ maCV: 'cv-1' }).expect(403);
    expect(response.body).toMatchObject({ code: 'APPLICATION_LOCKED', lockedUntil: until.toISOString() });
    expect(response.body).not.toHaveProperty('maCheTai');
    expect(response.body).not.toHaveProperty('lyDo');
  });
});

