import { INestApplication } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import {
  AuthErrorCode,
  CompanyErrorCode,
  CompanyVerificationStatus,
  UserRole,
  UserStatus,
} from '@campusjob/contracts';
import supertest from 'supertest';
import { configureApplication } from '../../../../configure-app';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { JwtAuthGuard } from '../../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../shared/guards/roles.guard';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { IStorageService, STORAGE_SERVICE_TOKEN } from '../../../../shared/storage/storage.interface';
import { JwtStrategy } from '../../../auth/infrastructure/security/jwt.strategy';
import { UserEntity } from '../../../users/domain/entities/user.entity';
import {
  IUserRepository,
  USER_REPOSITORY_TOKEN,
} from '../../../users/domain/repositories/user.repository.interface';
import { ResubmitCompanyVerificationUseCase } from '../../application/use-cases/resubmit-company-verification.use-case';
import { CompaniesModule } from '../../companies.module';
import { AdminCompaniesController } from './admin-companies.controller';
import { VerificationWorkspaceController } from './verification-workspace.controller';

const company = {
  id: 'company-a',
  name: 'Northwind',
  verificationStatus: CompanyVerificationStatus.PENDING_REVIEW,
  branches: [],
  verifications: [],
};
const document = {
  id: 'document-a',
  fileAsset: { storageKey: 'private/company-a/license.pdf' },
  verification: { companyId: company.id },
};
const makeDbMock = () => ({
  company: {
    findMany: jest.fn().mockResolvedValue([company]),
    count: jest.fn().mockResolvedValue(41),
    findUnique: jest.fn().mockResolvedValue(company),
  },
  companyVerificationDocument: { findUnique: jest.fn().mockResolvedValue(document) },
  companyMember: { findFirst: jest.fn().mockResolvedValue(null) },
});

describe('Admin company workspace HTTP access (no database)', () => {
  const secret = 'admin-company-http-test-secret-at-least-32-bytes';
  const jwt = new JwtService({ secret });
  const listRoute = '/api/v1/admin/companies';
  const detailRoute = `${listRoute}/${company.id}`;
  const downloadRoute = `/api/v1/verification/documents/${document.id}`;
  const pdf = Buffer.from('%PDF-1.7\nverification document');
  const roles = [UserRole.ADMIN, UserRole.STUDENT, UserRole.MODERATOR, UserRole.EMPLOYER];
  const userId = (role: UserRole) => `${role.toLowerCase()}-1`;
  const users = new Map(roles.map((role) => [
    userId(role),
    new UserEntity(
      userId(role), `${role.toLowerCase()}@example.com`, 'unused', 'Reviewer',
      role, UserStatus.ACTIVE, null, new Date('2026-01-01T00:00:00Z'),
    ),
  ] as const));
  // A claimed ADMIN role must never override the user repository's actual role.
  const tokenFor = (role: UserRole) => jwt.sign(
    { sub: userId(role), role: UserRole.ADMIN, accessTokenVersion: 0 },
    { expiresIn: '5m' },
  );
  let app: INestApplication;
  let db: ReturnType<typeof makeDbMock>;
  let storage: jest.Mocked<Pick<IStorageService, 'read'>>;
  let userRepository: jest.Mocked<Pick<IUserRepository, 'findById'>>;

  beforeEach(async () => {
    db = makeDbMock();
    storage = { read: jest.fn().mockResolvedValue(pdf) };
    userRepository = {
      findById: jest.fn().mockImplementation(async (id: string) => users.get(id) ?? null),
    };
    const module = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
      controllers: [AdminCompaniesController, VerificationWorkspaceController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string, fallback?: unknown) => key === 'JWT_ACCESS_SECRET' ? secret : fallback,
          },
        },
        { provide: USER_REPOSITORY_TOKEN, useValue: userRepository },
        { provide: PrismaService, useValue: db },
        { provide: FileAssetService, useValue: { storeFileAsset: jest.fn() } },
        { provide: STORAGE_SERVICE_TOKEN, useValue: storage },
        { provide: ResubmitCompanyVerificationUseCase, useValue: { execute: jest.fn() } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    configureApplication(app);
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  const invalidCredentials = [
    { name: 'missing', token: undefined },
    { name: 'malformed', token: 'not.a.jwt' },
    {
      name: 'forged signature',
      token: jwt.sign({ sub: userId(UserRole.ADMIN) }, { secret: 'attacker-secret' }),
    },
    {
      name: 'expired',
      token: jwt.sign({ sub: userId(UserRole.ADMIN) }, { expiresIn: -1 }),
    },
  ];
  it.each([listRoute, detailRoute, downloadRoute].flatMap((route) =>
    invalidCredentials.map(({ name, token }) => ({ route, name, token })),
  ))('$route rejects $name credentials with UNAUTHORIZED', async ({ route, token }) => {
    const request = supertest(app.getHttpServer()).get(route);
    if (token) request.set('Authorization', `Bearer ${token}`);
    const response = await request.expect(401);

    expect(response.body).toMatchObject({ statusCode: 401, code: AuthErrorCode.UNAUTHORIZED, path: route });
    expect(userRepository.findById).not.toHaveBeenCalled();
    expect(db.company.findMany).not.toHaveBeenCalled();
    expect(db.company.count).not.toHaveBeenCalled();
    expect(db.company.findUnique).not.toHaveBeenCalled();
    expect(db.companyVerificationDocument.findUnique).not.toHaveBeenCalled();
    expect(db.companyMember.findFirst).not.toHaveBeenCalled();
    expect(storage.read).not.toHaveBeenCalled();
  });

  it.each([listRoute, detailRoute].flatMap((route) =>
    [UserRole.STUDENT, UserRole.MODERATOR, UserRole.EMPLOYER].map((role) => ({ route, role })),
  ))('$route denies $role despite an ADMIN token claim', async ({ route, role }) => {
    const response = await supertest(app.getHttpServer()).get(route)
      .set('Authorization', `Bearer ${tokenFor(role)}`).expect(403);

    expect(response.body).toMatchObject({ statusCode: 403, code: AuthErrorCode.FORBIDDEN });
    expect(userRepository.findById).toHaveBeenCalledWith(userId(role));
    expect(db.company.findMany).not.toHaveBeenCalled();
    expect(db.company.count).not.toHaveBeenCalled();
    expect(db.company.findUnique).not.toHaveBeenCalled();
  });

  it('lets an Admin filter and paginate companies through transformed query parameters', async () => {
    const response = await supertest(app.getHttpServer()).get(listRoute)
      .set('Authorization', `Bearer ${tokenFor(UserRole.ADMIN)}`)
      .query({ status: CompanyVerificationStatus.PENDING_REVIEW, keyword: '  Northwind  ', page: '3', limit: '10' })
      .expect(200);

    const where = {
      verificationStatus: CompanyVerificationStatus.PENDING_REVIEW,
      OR: [
        { name: { contains: 'Northwind', mode: 'insensitive' } },
        { taxId: { contains: 'Northwind', mode: 'insensitive' } },
      ],
    };
    expect(db.company.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where, skip: 20, take: 10, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    }));
    expect(db.company.count).toHaveBeenCalledWith({ where });
    expect(response.body).toEqual({ items: [company], total: 41, page: 3, limit: 10, totalPages: 5 });
  });

  it('lets an Admin retrieve company detail', async () => {
    const response = await supertest(app.getHttpServer()).get(detailRoute)
      .set('Authorization', `Bearer ${tokenFor(UserRole.ADMIN)}`).expect(200);

    expect(response.body).toEqual({ company });
    expect(db.company.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: company.id },
      select: expect.objectContaining({ verifications: expect.any(Object), branches: expect.any(Object) }),
    }));
  });

  it('returns COMPANY_NOT_FOUND for an unknown company', async () => {
    db.company.findUnique.mockResolvedValue(null);
    const response = await supertest(app.getHttpServer()).get(`${listRoute}/missing`)
      .set('Authorization', `Bearer ${tokenFor(UserRole.ADMIN)}`).expect(404);

    expect(response.body).toMatchObject({ statusCode: 404, code: CompanyErrorCode.COMPANY_NOT_FOUND });
  });

  it.each([
    { name: 'unknown status', query: { status: 'NOT_A_STATUS' } },
    { name: 'nonnumeric page', query: { page: 'many' } },
    { name: 'zero page', query: { page: '0' } },
    { name: 'fractional page', query: { page: '1.5' } },
    { name: 'oversized page', query: { page: '100001' } },
    { name: 'zero limit', query: { limit: '0' } },
    { name: 'oversized limit', query: { limit: '101' } },
    { name: 'nonnumeric limit', query: { limit: 'many' } },
    { name: 'oversized keyword', query: { keyword: 'x'.repeat(101) } },
    { name: 'array keyword', query: { keyword: ['Northwind', 'Other'] } },
    { name: 'unexpected query field', query: { extra: 'unapproved' } },
  ])('rejects $name with VALIDATION_ERROR before Prisma', async ({ query }) => {
    const response = await supertest(app.getHttpServer()).get(listRoute)
      .set('Authorization', `Bearer ${tokenFor(UserRole.ADMIN)}`).query(query).expect(400);

    expect(response.body).toMatchObject({ statusCode: 400, code: AuthErrorCode.VALIDATION_ERROR });
    expect(response.body.message).toEqual(expect.any(Array));
    expect(db.company.findMany).not.toHaveBeenCalled();
    expect(db.company.count).not.toHaveBeenCalled();
    expect(db.company.findUnique).not.toHaveBeenCalled();
  });

  it('allows Admin document download without membership and sends safe attachment headers', async () => {
    const response = await supertest(app.getHttpServer()).get(downloadRoute)
      .set('Authorization', `Bearer ${tokenFor(UserRole.ADMIN)}`)
      .expect(200)
      .expect('Content-Type', /application\/octet-stream/)
      .expect('Content-Disposition', 'attachment; filename="document.pdf"')
      .expect('Cache-Control', 'no-store')
      .expect('X-Content-Type-Options', 'nosniff');

    expect(response.body).toEqual(pdf);
    expect(db.companyVerificationDocument.findUnique).toHaveBeenCalledWith({
      where: { id: document.id },
      include: { fileAsset: true, verification: { select: { companyId: true } } },
    });
    expect(db.companyMember.findFirst).not.toHaveBeenCalled();
    expect(storage.read).toHaveBeenCalledWith(document.fileAsset.storageKey);
  });

  it('allows an Employer with active membership in the document company', async () => {
    db.companyMember.findFirst.mockResolvedValue({ id: 'active-member' });
    const response = await supertest(app.getHttpServer()).get(downloadRoute)
      .set('Authorization', `Bearer ${tokenFor(UserRole.EMPLOYER)}`).expect(200)
      .expect('Content-Disposition', 'attachment; filename="document.pdf"')
      .expect('Cache-Control', 'no-store').expect('X-Content-Type-Options', 'nosniff');

    expect(response.body).toEqual(pdf);
    expect(db.companyMember.findFirst).toHaveBeenCalledWith({
      where: { companyId: company.id, userId: userId(UserRole.EMPLOYER), status: 'ACTIVE' },
      select: { id: true },
    });
    expect(storage.read).toHaveBeenCalledWith(document.fileAsset.storageKey);
  });

  it.each([
    { name: 'nonowner', companyId: 'another-company', status: 'ACTIVE' },
    { name: 'inactive member', companyId: company.id, status: 'INACTIVE' },
  ])('denies an Employer who is a $name before storage', async ({ companyId, status }) => {
    const membership = { companyId, userId: userId(UserRole.EMPLOYER), status };
    db.companyMember.findFirst.mockImplementation(async ({ where }) =>
      where.companyId === membership.companyId && where.userId === membership.userId && where.status === membership.status
        ? { id: 'member' } : null,
    );
    const response = await supertest(app.getHttpServer()).get(downloadRoute)
      .set('Authorization', `Bearer ${tokenFor(UserRole.EMPLOYER)}`).expect(403);

    expect(response.body).toMatchObject({ statusCode: 403, code: CompanyErrorCode.FORBIDDEN });
    expect(db.companyMember.findFirst).toHaveBeenCalledWith({
      where: { companyId: company.id, userId: userId(UserRole.EMPLOYER), status: 'ACTIVE' },
      select: { id: true },
    });
    expect(storage.read).not.toHaveBeenCalled();
  });

  it.each([UserRole.STUDENT, UserRole.MODERATOR])('denies %s document access before document lookup', async (role) => {
    const response = await supertest(app.getHttpServer()).get(downloadRoute)
      .set('Authorization', `Bearer ${tokenFor(role)}`).expect(403);

    expect(response.body).toMatchObject({ statusCode: 403, code: AuthErrorCode.FORBIDDEN });
    expect(db.companyVerificationDocument.findUnique).not.toHaveBeenCalled();
    expect(db.companyMember.findFirst).not.toHaveBeenCalled();
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown document before membership or storage', async () => {
    db.companyVerificationDocument.findUnique.mockResolvedValue(null);
    const response = await supertest(app.getHttpServer()).get('/api/v1/verification/documents/missing')
      .set('Authorization', `Bearer ${tokenFor(UserRole.ADMIN)}`).expect(404);

    expect(response.body).toMatchObject({ statusCode: 404 });
    expect(db.companyVerificationDocument.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'missing' },
    }));
    expect(db.companyMember.findFirst).not.toHaveBeenCalled();
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('registers both controllers in CompaniesModule without bootstrapping that module', () => {
    const controllers: unknown[] = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, CompaniesModule);
    expect(controllers).toEqual(expect.arrayContaining([AdminCompaniesController, VerificationWorkspaceController]));
  });
});
