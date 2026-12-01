/**
 * S3-M04-01 supporting regression: real Prisma repository + PostgreSQL.
 * This is NOT HTTP or M02/M03/M05 E2E. No business adapters are substituted.
 * Inputs below exercise the persistence boundary, not CV/job eligibility.
 */
import { randomUUID } from 'crypto';
import { CvSnapshotDto, NotificationEventType, SanctionTargetType, SanctionType } from '@campusjob/contracts';
import type { Prisma } from '@prisma/client';
import { SanctionQueryService } from '../src/modules/sanctions/application/use-cases/sanction-query.service';
import { PrismaSanctionRepository } from '../src/modules/sanctions/infrastructure/persistence/prisma-sanction.repository';
import { M04WorkflowError } from '../src/modules/applications/application/m04-ports';
import { PrismaService } from '../src/shared/database/prisma.service';
import { PrismaM04Repository } from '../src/modules/applications/infrastructure/prisma-m04.repository';
import { ApplicationStatus as S } from '../src/modules/applications/domain/application-state';

describe('S3-M04-01 PostgreSQL persistence regression (not full integration)', () => {
  let prisma: PrismaService;
  let repository: PrismaM04Repository;
  let maTaiKhoanSinhVien: string;
  let maTin: string;
  const maNguoiThucHien = randomUUID();
  const now = new Date('2035-01-01T00:00:00.000Z');
  const thoiGian = new Date('2035-01-02T00:00:00.000Z');
  const later = new Date('2035-01-03T00:00:00.000Z');
  const afterInterview = new Date('2035-01-04T00:00:00.000Z');

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const [target] = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    if (target.name !== 'campusjob_m04_test') throw new Error('Unexpected M04 test database');
    await prisma.user.create({ data: { maTaiKhoan: maNguoiThucHien, email: `${maNguoiThucHien}@example.test`, hoTen: 'M04 regression admin',
      matKhauBam: 'unused-test-fixture', vaiTro: 'ADMIN' } });
    repository = new PrismaM04Repository(prisma);
  });
  beforeEach(() => {
    maTaiKhoanSinhVien = `m04-regression-${randomUUID()}`;
    maTin = randomUUID();
  });
  afterEach(async () => {
    // Delete only records owned by this case; child rows cascade.
    if (prisma && maTaiKhoanSinhVien) {
      await prisma.m04EventOutbox.deleteMany({
        where: { OR: [{ maNguoiThucHien: maTaiKhoanSinhVien }, { maNguoiNhan: maTaiKhoanSinhVien }] },
      });
    }
    if (prisma && maTaiKhoanSinhVien) await prisma.application.deleteMany({ where: { maTaiKhoanSinhVien } });
    if (prisma && maTaiKhoanSinhVien) {
      const sanctions = await prisma.sanction.findMany({ where: { maDoiTuong: maTaiKhoanSinhVien }, select: { maCheTai: true } });
      await prisma.auditLog.deleteMany({ where: { maThucThe: { in: sanctions.map(s => s.maCheTai) } } });
      await prisma.sanction.deleteMany({ where: { maDoiTuong: maTaiKhoanSinhVien } });
    }
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({ where: { maTaiKhoan: maNguoiThucHien } });
      await prisma.$disconnect();
    }
  });

  function create() {
    const maCV = randomUUID();
    const banChupCV: CvSnapshotDto = {
      maBanChup: randomUUID(), maCV: maCV, maTaiKhoanSinhVien,
      hoTen: 'M04 repository regression', email: 'm04@example.test',
      tenCV: 'Submitted content', hocVan: [], kinhNghiem: [],
      kyNang: ['TypeScript'], duAn: [], chungChi: [],
      thoiDiemTao: now.toISOString(),
    };
    return { input: { maTaiKhoanSinhVien, maTin, maCV, banChupCV, thuGioiThieu: null } };
  }
  async function reviewing() {
    const application = await repository.createApplication(create().input);
    return repository.changeApplicationStatus({
      maPhieu: application.maPhieu, expected: S.SUBMITTED, next: S.REVIEWING, maNguoiThucHien,
    });
  }
  async function invited() {
    const application = await reviewing();
    const interview = await repository.createInterview({
      maPhieu: application.maPhieu, maNguoiThucHien, thoiGian,
      hinhThuc: 'ONLINE', diaDiemHoacLienKet: 'https://example.test/interview', loiNhan: null,
    });
    return { application, interview };
  }
  function expectSingleWinner(results: PromiseSettledResult<unknown>[]) {
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(1);
  }

  function sanctionData() {
    return { maCheTai: randomUUID(), maBaoCao: randomUUID(), maDoiTuong: maTaiKhoanSinhVien,
      loaiDoiTuong: SanctionTargetType.STUDENT, loaiCheTai: SanctionType.APPLICATION_LOCK,
      lyDo: 'Concurrency regression', thoiGianApDung: new Date(), thoiDiemHetHan: later, maNguoiQuyetDinh: maNguoiThucHien };
  }

  async function assertUnlocked(transaction: Prisma.TransactionClient) {
    const state = await new SanctionQueryService(new PrismaSanctionRepository(prisma))
      .getApplicationLock(maTaiKhoanSinhVien, new Date(), transaction);
    if (state.locked) throw new M04WorkflowError('APPLICATION_LOCKED', state.until ?? undefined);
  }

  async function waitForAdvisoryWaiter() {
    const hanNop = Date.now() + 3000;
    while (Date.now() < hanNop) {
      const rows = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted
          AND objid = (hashtext(${maTaiKhoanSinhVien})::bigint & 4294967295)::oid`;
      if (Number(rows[0].count) > 0) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error('Expected a database advisory lock waiter');
  }

  it('blocks an application waiting behind an uncommitted sanction, without history or outbox', async () => {
    let release!: () => void;
    let acquired!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { acquired = resolve; });
    const activation = prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${maTaiKhoanSinhVien}))`;
      await tx.sanction.create({ data: sanctionData() });
      acquired();
      await gate;
    });
    await ready;
    const submission = repository.createApplication(create().input, [], assertUnlocked);
    const rejected = expect(submission).rejects.toMatchObject({ code: 'APPLICATION_LOCKED' });
    try { await waitForAdvisoryWaiter(); } finally { release(); }
    await activation;
    await rejected;
    expect(await prisma.application.count({ where: { maTaiKhoanSinhVien } })).toBe(0);
    expect(await prisma.applicationStatusHistory.count({ where: { maNguoiThucHien: maTaiKhoanSinhVien } })).toBe(0);
    expect(await prisma.m04EventOutbox.count({ where: { maNguoiThucHien: maTaiKhoanSinhVien } })).toBe(0);
  });

  it('serializes the real sanction writer behind an application that already owns the lock', async () => {
    let release!: () => void;
    let acquired!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { acquired = resolve; });
    const submission = repository.createApplication(create().input, [], async tx => {
      await assertUnlocked(tx);
      acquired();
      await gate;
    });
    await ready;
    const activation = new PrismaSanctionRepository(prisma).create(sanctionData());
    try { await waitForAdvisoryWaiter(); } finally { release(); }
    await submission;
    await activation;
    maTin = randomUUID();
    await expect(repository.createApplication(create().input, [], assertUnlocked))
      .rejects.toMatchObject({ code: 'APPLICATION_LOCKED' });
    expect(await prisma.application.count({ where: { maTaiKhoanSinhVien } })).toBe(1);
  });

  it('rechecks sanctions using a one-connection pool without nested connection acquisition', async () => {
    const url = new URL(process.env['DATABASE_URL']!);
    url.searchParams.set('connection_limit', '1');
    url.searchParams.set('pool_timeout', '5');
    const single = new PrismaService({ datasources: { db: { url: url.toString() } } });
    try {
      await single.$connect();
      const query = new SanctionQueryService(new PrismaSanctionRepository(single));
      await new PrismaM04Repository(single).createApplication(create().input, [], async tx => {
        expect(await query.getApplicationLock(maTaiKhoanSinhVien, new Date(), tx)).toEqual({ locked: false, until: null });
      });
    } finally { await single.$disconnect(); }
  });

  it('DB01 stores the submitted snapshot and initial history atomically', async () => {
    const { input } = create();
    const application = await repository.createApplication(input);
    input.banChupCV.tenCV = 'Changed caller object';
    expect((await repository.getApplication(application.maPhieu))?.banChupCV.tenCV).toBe('Submitted content');
    expect(await prisma.applicationStatusHistory.findMany({ where: { maPhieu: application.maPhieu } }))
      .toEqual([expect.objectContaining({ maNguoiThucHien: maTaiKhoanSinhVien, trangThaiTruoc: null, trangThaiSau: S.SUBMITTED })]);
  });

  it('DB02 concurrent duplicate submissions create one application and one initial history', async () => {
    const { input } = create();
    const results = await Promise.allSettled([
      repository.createApplication(input), repository.createApplication(input),
    ]);
    expectSingleWinner(results);
    const rejected = results.find(r => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: 'DUPLICATE_APPLICATION' });
    expect(await prisma.application.count({ where: { maTaiKhoanSinhVien, maTin } })).toBe(1);
    expect(await prisma.applicationStatusHistory.count({ where: { application: { maTaiKhoanSinhVien } } })).toBe(1);
  });

  it('DB02b concurrent submissions at the quota boundary persist exactly five active applications', async () => {
    for (let index = 0; index < 4; index += 1) {
      maTin = randomUUID();
      await repository.createApplication(create().input);
    }
    maTin = randomUUID();
    const first = create().input;
    maTin = randomUUID();
    const second = create().input;

    expectSingleWinner(await Promise.allSettled([
      repository.createApplication(first), repository.createApplication(second),
    ]));
    expect(await prisma.application.count({
      where: { maTaiKhoanSinhVien, trangThai: { in: [S.SUBMITTED, S.REVIEWING, S.INTERVIEW_SCHEDULED] } },
    })).toBe(5);
    expect(await prisma.applicationStatusHistory.count({ where: { application: { maTaiKhoanSinhVien } } })).toBe(5);
  });

  it('DB03 stale status writes roll back without adding history', async () => {
    const application = await reviewing();
    await expect(repository.changeApplicationStatus({
      maPhieu: application.maPhieu, expected: S.SUBMITTED, next: S.WITHDRAWN, maNguoiThucHien: maTaiKhoanSinhVien,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getApplication(application.maPhieu))?.trangThai).toBe(S.REVIEWING);
    expect(await prisma.applicationStatusHistory.count({ where: { maPhieu: application.maPhieu } })).toBe(2);
  });

  it('DB04 concurrent invitations create one interview and one transition', async () => {
    const application = await reviewing();
    const input = { maPhieu: application.maPhieu, maNguoiThucHien, thoiGian,
      hinhThuc: 'ONLINE' as const, diaDiemHoacLienKet: 'https://example.test/interview', loiNhan: null };
    expectSingleWinner(await Promise.allSettled([
      repository.createInterview(input), repository.createInterview(input),
    ]));
    expect((await repository.getApplication(application.maPhieu))?.trangThai).toBe(S.INTERVIEW_SCHEDULED);
    expect(await prisma.interview.count({ where: { maPhieu: application.maPhieu } })).toBe(1);
    expect(await prisma.applicationStatusHistory.count({
      where: { maPhieu: application.maPhieu, trangThaiSau: S.INTERVIEW_SCHEDULED },
    })).toBe(1);
  });

  it('DB05 concurrent confirmations persist one response', async () => {
    const { interview } = await invited();
    expectSingleWinner(await Promise.allSettled([
      repository.confirmInterview(interview.maPhongVan, now), repository.confirmInterview(interview.maPhongVan, now),
    ]));
    expect((await repository.getInterview(interview.maPhongVan))?.thoiDiemXacNhan).toEqual(now);
  });

  it('DB06 concurrent change requests persist only one request', async () => {
    const { interview } = await invited();
    const input = { maPhongVan: interview.maPhongVan, thoiDiemDeXuatDoiLich: later, loiNhan: 'Please reschedule' };
    expectSingleWinner(await Promise.allSettled([
      repository.createChangeRequest(input), repository.createChangeRequest(input),
    ]));
    expect(await prisma.interviewChangeRequest.count({ where: { maPhongVan: interview.maPhongVan } })).toBe(1);
  });

  it('DB07 approval updates the schedule once; a repeated decision cannot overwrite it', async () => {
    const { interview } = await invited();
    await repository.createChangeRequest({ maPhongVan: interview.maPhongVan, thoiDiemDeXuatDoiLich: later, loiNhan: null });
    await repository.decideChangeRequest({ maPhongVan: interview.maPhongVan, quyetDinh: 'APPROVED', maNguoiQuyetDinh: maNguoiThucHien, at: now });
    await expect(repository.decideChangeRequest({
      maPhongVan: interview.maPhongVan, quyetDinh: 'REJECTED', maNguoiQuyetDinh: maNguoiThucHien, at: now,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getInterview(interview.maPhongVan))?.thoiGian).toEqual(later);
    expect((await repository.getChangeRequest(interview.maPhongVan))?.quyetDinh).toBe('APPROVED');
  });

  it('DB08 rejection keeps the original schedule and prevents a later approval', async () => {
    const { interview } = await invited();
    await repository.createChangeRequest({ maPhongVan: interview.maPhongVan, thoiDiemDeXuatDoiLich: later, loiNhan: null });
    await repository.decideChangeRequest({ maPhongVan: interview.maPhongVan, quyetDinh: 'REJECTED', maNguoiQuyetDinh: maNguoiThucHien, at: now });
    await expect(repository.decideChangeRequest({
      maPhongVan: interview.maPhongVan, quyetDinh: 'APPROVED', maNguoiQuyetDinh: maNguoiThucHien, at: now,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getInterview(interview.maPhongVan))?.thoiGian).toEqual(thoiGian);
  });

  it('DB09 rejects premature results without changing application or history', async () => {
    const { application, interview } = await invited();
    await expect(repository.recordInterviewResult({
      maPhongVan: interview.maPhongVan, ketQua: 'ACCEPTED', maNguoiThucHien, at: now,
    })).rejects.toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect((await repository.getApplication(application.maPhieu))?.trangThai).toBe(S.INTERVIEW_SCHEDULED);
    expect((await repository.getInterview(interview.maPhongVan))?.ketQua).toBeNull();
    expect(await prisma.applicationStatusHistory.count({ where: { maPhieu: application.maPhieu } })).toBe(3);
  });

  it('DB10 competing final results persist one consistent result and history', async () => {
    const { application, interview } = await invited();
    expectSingleWinner(await Promise.allSettled([
      repository.recordInterviewResult({ maPhongVan: interview.maPhongVan, ketQua: 'ACCEPTED', maNguoiThucHien, at: afterInterview }),
      repository.recordInterviewResult({ maPhongVan: interview.maPhongVan, ketQua: 'REJECTED', maNguoiThucHien, at: afterInterview, lyDo: 'Not selected' }),
    ]));
    const stored = await repository.getApplication(application.maPhieu);
    expect((await repository.getInterview(interview.maPhongVan))?.ketQua).toBe(stored?.trangThai);
    const history = await prisma.applicationStatusHistory.findMany({
      where: { maPhieu: application.maPhieu, trangThaiTruoc: S.INTERVIEW_SCHEDULED },
    });
    expect(history).toHaveLength(1);
    expect(history[0].trangThaiSau).toBe(stored?.trangThai);
    if (stored?.trangThai === S.REJECTED) {
      expect(stored.lyDoTuChoi).toBe('Not selected');
      expect(history[0].lyDo).toBe('Not selected');
    }
  });

  it('DB11 stores mixed result-event entity IDs with the same business transaction', async () => {
    const { application, interview } = await invited();
    await repository.recordInterviewResult(
      { maPhongVan: interview.maPhongVan, ketQua: 'ACCEPTED', maNguoiThucHien: maTaiKhoanSinhVien, at: afterInterview },
      [
        {
          loaiSuKien: NotificationEventType.INTERVIEW_RESULT_RECORDED,
          loaiThucThe: 'INTERVIEW', maNguoiThucHien: maTaiKhoanSinhVien, maNguoiNhan: maTaiKhoanSinhVien, duLieu: { result: 'ACCEPTED' },
        },
        {
          loaiSuKien: NotificationEventType.APPLICATION_STATUS_CHANGED,
          loaiThucThe: 'APPLICATION', maNguoiThucHien: maTaiKhoanSinhVien, maNguoiNhan: maTaiKhoanSinhVien, duLieu: { trangThai: 'ACCEPTED' },
        },
        {
          loaiSuKien: 'JOB_CLOSE_SUGGESTED', loaiThucThe: 'APPLICATION',
          maNguoiThucHien: maTaiKhoanSinhVien, maNguoiNhan: maTaiKhoanSinhVien, duLieu: { maTin, chiTieuTuyen: 1 },
        },
      ],
    );

    const events = await prisma.m04EventOutbox.findMany({ where: { maNguoiThucHien: maTaiKhoanSinhVien } });
    expect(events).toHaveLength(3);
    expect(events.find((event) => event.loaiThucThe === 'INTERVIEW')?.maThucThe).toBe(interview.maPhongVan);
    expect(events.filter((event) => event.loaiThucThe === 'APPLICATION'))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ maThucThe: application.maPhieu }),
        expect.objectContaining({ maThucThe: application.maPhieu }),
      ]));
  });
});
