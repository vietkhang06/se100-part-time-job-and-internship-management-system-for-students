import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import supertest from 'supertest';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import {
  ModerationTargetType,
  NotificationEventType,
  UserRole,
  UserStatus,
  ViolationTargetType,
} from '@campusjob/contracts';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/shared/database/prisma.service';
import { GlobalExceptionFilter } from '../src/shared/filters/http-exception.filter';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';
import {
  INotificationEmailSender,
  NOTIFICATION_EMAIL_SENDER_TOKEN,
  NotificationEmailMessage,
} from '../src/modules/notifications/application/ports/notification-email-sender.port';
import {
  INotificationPublisher,
  NOTIFICATION_PUBLISHER_TOKEN,
} from '../src/modules/notifications/application/ports/notification-publisher.port';
import { RetryPendingNotificationEmailsUseCase } from '../src/modules/notifications/application/use-cases/retry-pending-notification-emails.use-case';
import { buildNotificationContent } from '../src/modules/notifications/domain/templates/notification-content';
import {
  IModerationQueue,
  MODERATION_QUEUE_TOKEN,
} from '../src/modules/moderation/application/ports/moderation-queue.port';
import {
  IModerationTargetHandler,
  ModerationDecisionContext,
  ModerationTargetHandlerRegistry,
} from '../src/modules/moderation/application/ports/moderation-target-handler.port';
import { ResyncModerationDecisionsUseCase } from '../src/modules/moderation/application/use-cases/resync-moderation-decisions.use-case';
import { ReportTargetResolverRegistry } from '../src/modules/reports/application/ports/report-target-resolver.port';
import { ReviewSourcesRegistry } from '../src/modules/reviews/application/ports/review-sources.port';
import { CompanySanctionHandlerRegistry } from '../src/modules/sanctions/application/ports/company-sanction-handler.port';
import {
  ISanctionQuery,
  SANCTION_QUERY_TOKEN,
} from '../src/modules/sanctions/application/ports/sanction-query.port';

const request = supertest;

/**
 * S2-M05-06: Trust Integration (C-16 → C-20).
 *
 * Kiểm thử xuyên module trên AppModule thật + database thật:
 *   báo cáo (C-17) → kiểm duyệt (C-16) → chế tài (C-19) → thông báo (C-20), cùng đánh giá (C-18).
 *
 * Ranh giới:
 * - M01 (tài khoản/JWT) và các module M05 chạy THẬT.
 * - Email được thay bằng bộ gửi giả (ghi lại thư) để kiểm tra "đúng người nhận" và "email lỗi không mất sự kiện"
 *   mà không phụ thuộc Mailpit.
 * - M03 (doanh nghiệp/tin tuyển dụng) và M04 (hồ sơ ứng tuyển) CHƯA nối vào AppModule, nên các adapter theo contract
 *   (ReviewSourcesRegistry, CompanySanctionHandlerRegistry, ReportTargetResolverRegistry, ModerationTargetHandlerRegistry)
 *   được đăng ký bằng đối tượng giả ngay trong test. Khi M03/M04 nối thật, thay các đối tượng giả này bằng adapter thật.
 */

class FakeEmailSender implements INotificationEmailSender {
  sent: NotificationEmailMessage[] = [];
  failing = false;

  async send(message: NotificationEmailMessage): Promise<void> {
    if (this.failing) {
      throw new Error('SMTP down (simulated)');
    }
    this.sent.push(message);
  }

  to(email: string): NotificationEmailMessage[] {
    return this.sent.filter((m) => m.to === email);
  }

  reset(): void {
    this.sent = [];
    this.failing = false;
  }
}

interface TestUser {
  maTaiKhoan: string;
  email: string;
  token: string;
}

const PREFIX = 'm05i-';
const PASSWORD = 'Password123!@#$';
const RUN_ID = Date.now().toString(36);
const titleOf = (loaiSuKien: NotificationEventType) => buildNotificationContent(loaiSuKien, {}).tieuDe;

describe('S2-M05-06: Trust Integration (report → moderation → sanction → notification)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emailSender = new FakeEmailSender();
  let seq = 0;
  const companyIds: string[] = [];
  const danhSachMaTin: string[] = [];

  let mod1: TestUser;
  let mod2: TestUser;
  let admin: TestUser;
  let admin2: TestUser;

  const api = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  // ---------- fixtures ----------
  async function newUser(label: string, vaiTro: UserRole, login = false): Promise<TestUser> {
    const email = `${PREFIX}${label}-${RUN_ID}-${++seq}@campusjob.local`;
    const user = await prisma.user.create({
      data: {
        email,
        hoTen: `M05 ${label}`,
        matKhauBam: await PasswordHasher.hash(PASSWORD),
        vaiTro,
        trangThai: UserStatus.ACTIVE,
        thoiDiemXacMinhEmail: new Date(),
      },
    });
    let token = '';
    if (login) {
      const res = await api().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200);
      token = res.body.accessToken;
    }
    return { maTaiKhoan: user.maTaiKhoan, email, token };
  }

  async function cleanup(): Promise<void> {
    const users = await prisma.user.findMany({ where: { email: { startsWith: PREFIX } }, select: { maTaiKhoan: true } });
    const userIds = users.map((u) => u.maTaiKhoan);
    const reports = await prisma.violationReport.findMany({
      where: { maNguoiBaoCao: { in: userIds } },
      select: { maBaoCao: true },
    });
    const reportIds = reports.map((r) => r.maBaoCao);
    const reviews = await prisma.review.findMany({ where: { maDoanhNghiep: { in: companyIds } }, select: { maDanhGia: true } });
    const reviewIds = reviews.map((r) => r.maDanhGia);

    await prisma.sanction.deleteMany({ where: { maBaoCao: { in: reportIds } } });
    await prisma.moderationItem.deleteMany({ where: { maDoiTuong: { in: [...reportIds, ...reviewIds, ...danhSachMaTin] } } });
    await prisma.review.deleteMany({ where: { maDoanhNghiep: { in: companyIds } } });
    await prisma.violationReport.deleteMany({ where: { maBaoCao: { in: reportIds } } });
    await prisma.notification.deleteMany({ where: { maNguoiNhan: { in: userIds } } });
    await prisma.auditLog.deleteMany({ where: { maNguoiThucHien: { in: userIds } } });
    await prisma.authSession.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
    await prisma.user.deleteMany({ where: { maTaiKhoan: { in: userIds } } });
  }

  // ---------- API helpers ----------
  const fileReport = (reporter: TestUser, loaiDoiTuong: string, maDoiTuong: string, extra: Record<string, unknown> = {}) =>
    api()
      .post('/api/v1/reports')
      .set(bearer(reporter.token))
      .send({
        loaiDoiTuong,
        maDoiTuong,
        loaiViPham: 'FRAUD',
        noiDung: 'Mô tả vi phạm đủ dài để hợp lệ theo quy tắc của hệ thống',
        minhChung: [{ duongDanThamChieu: 'https://example.com/evidence.png' }],
        ...extra,
      });

  const decide = (moderator: TestUser, maMucKiemDuyet: string, noiDung: Record<string, unknown>) =>
    api().post(`/api/v1/moderation/items/${maMucKiemDuyet}/decision`).set(bearer(moderator.token)).send(noiDung);

  const sanction = (adminUser: TestUser, noiDung: Record<string, unknown>) =>
    api().post('/api/v1/sanctions').set(bearer(adminUser.token)).send(noiDung);

  const latestItem = async (loaiDoiTuong: ModerationTargetType, maDoiTuong: string) => {
    const item = await prisma.moderationItem.findFirst({
      where: { loaiDoiTuong, maDoiTuong },
      orderBy: { vongDuyet: 'desc' },
    });
    if (!item) throw new Error(`No moderation item for ${loaiDoiTuong}:${maDoiTuong}`);
    return item;
  };

  const countNotifications = (maNguoiNhan: string, loaiSuKien?: NotificationEventType) =>
    prisma.notification.count({ where: { maNguoiNhan, ...(loaiSuKien ? { loaiSuKien } : {}) } });

  /** Tìm một mục trong danh sách phân trang (hàng đợi sắp cũ nhất trước nên có thể không nằm ở trang đầu). */
  async function findInPages<T extends Record<string, unknown>>(
    path: string,
    token: string,
    predicate: (item: T) => boolean,
  ): Promise<T | undefined> {
    for (let page = 1; page <= 50; page++) {
      const separator = path.includes('?') ? '&' : '?';
      const res = await api()
        .get(`/api/v1${path}${separator}page=${page}&limit=50`)
        .set(bearer(token))
        .expect(200);
      const data: T[] = res.body.data;
      const hit = data.find(predicate);
      if (hit) return hit;
      if (!res.body.meta.hasNextPage) return undefined;
    }
    return undefined;
  }

  const payloadOf = async (maNguoiNhan: string, loaiSuKien: NotificationEventType): Promise<Record<string, unknown>> => {
    const n = await prisma.notification.findFirstOrThrow({ where: { maNguoiNhan, loaiSuKien }, orderBy: { thoiDiemTao: 'desc' } });
    const duLieu: unknown = n.duLieu ?? {};
    if (typeof duLieu !== 'object' || duLieu === null || Array.isArray(duLieu)) return {};
    return { ...duLieu };
  };

  /** Báo cáo mới → Kiểm duyệt viên kết luận "có căn cứ". Trả về báo cáo ở trạng thái SUBSTANTIATED. */
  async function substantiatedReport(reporter: TestUser, loaiDoiTuong: string, maDoiTuong: string) {
    const created = await fileReport(reporter, loaiDoiTuong, maDoiTuong).expect(201);
    const item = await latestItem(ModerationTargetType.REPORT, created.body.maBaoCao);
    await decide(mod1, item.maMucKiemDuyet, { ketQua: 'SUBSTANTIATE', lyDo: 'Có bằng chứng xác thực' }).expect(200);
    return created.body.maBaoCao as string;
  }

  /**
   * Tạo `count` lần vi phạm đã được ghi nhận trước đó (báo cáo từ người báo cáo khác, đã kết luận có căn cứ và
   * đóng không xử phạt) để báo cáo kế tiếp của sinh viên là lần vi phạm thứ count+1 (ADR-015).
   */
  async function priorViolations(maDoiTuong: string, count: number, tag: string) {
    const priorReporter = await newUser(`${tag}-prior-employer`, UserRole.EMPLOYER, true);
    for (let i = 0; i < count; i++) {
      const id = await substantiatedReport(priorReporter, 'STUDENT', maDoiTuong);
      await api()
        .post(`/api/v1/sanctions/reports/${id}/close`)
        .set(bearer(admin.token))
        .send({ lyDo: `Ghi nhận lần vi phạm trước #${i + 1}` })
        .expect(200);
    }
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(NOTIFICATION_EMAIL_SENDER_TOKEN)
      .useValue(emailSender)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);

    await cleanup();
    mod1 = await newUser('mod1', UserRole.MODERATOR, true);
    mod2 = await newUser('mod2', UserRole.MODERATOR, true);
    admin = await newUser('admin', UserRole.ADMIN, true);
    admin2 = await newUser('admin2', UserRole.ADMIN, true);
  });

  afterAll(async () => {
    if (app) {
      await cleanup();
      await app.close();
    }
  });

  // =====================================================================================
  describe('A. Luồng đầy đủ: báo cáo sinh viên → kiểm duyệt → khóa ứng tuyển → thông báo', () => {
    let reporter: TestUser;
    let target: TestUser;
    let bystander: TestUser;
    let maBaoCao: string;
    let maMucKiemDuyet: string;
    let maCheTai: string;

    beforeAll(async () => {
      emailSender.reset();
      reporter = await newUser('a-employer', UserRole.EMPLOYER, true);
      target = await newUser('a-student', UserRole.STUDENT, true);
      bystander = await newUser('a-bystander', UserRole.STUDENT, true);
      // Báo cáo của kịch bản A là lần vi phạm thứ 3 → được khóa ứng tuyển.
      await priorViolations(target.maTaiKhoan, 2, 'a');
    });

    it('[TM-A1] nhà tuyển dụng báo cáo sinh viên → 201, chờ thẩm tra, người báo cáo nhận đúng 1 thông báo REPORT_RECEIVED', async () => {
      const res = await fileReport(reporter, 'STUDENT', target.maTaiKhoan).expect(201);
      maBaoCao = res.body.maBaoCao;

      expect(res.body.trangThai).toBe('UNDER_REVIEW');
      expect(res.body.soMinhChung).toBe(1);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RECEIVED)).toBe(1);
      expect((await payloadOf(reporter.maTaiKhoan, NotificationEventType.REPORT_RECEIVED)).maBaoCao).toBe(maBaoCao);
    });

    it('[TM-A2] báo cáo trùng bị chặn: không tạo thêm báo cáo, mục kiểm duyệt hay thông báo', async () => {
      const res = await fileReport(reporter, 'STUDENT', target.maTaiKhoan).expect(409);
      expect(res.body.code).toBe('REPORT_DUPLICATE');

      expect(await prisma.violationReport.count({ where: { maNguoiBaoCao: reporter.maTaiKhoan, maDoiTuong: target.maTaiKhoan } })).toBe(1);
      expect(await prisma.moderationItem.count({ where: { loaiDoiTuong: 'REPORT', maDoiTuong: maBaoCao } })).toBe(1);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RECEIVED)).toBe(1);
    });

    it('[TM-A3] báo cáo xuất hiện trong hàng đợi của Kiểm duyệt viên, sinh viên không xem được hàng đợi', async () => {
      const found = await findInPages(
        '/moderation/queue?loaiDoiTuong=REPORT&trangThai=PENDING',
        mod1.token,
        (i) => i.maDoiTuong === maBaoCao,
      );
      expect(found).toBeDefined();
      if (!found || typeof found.maMucKiemDuyet !== 'string') throw new Error('Thi?u m?c ki?m duy?t trong fixture');
      maMucKiemDuyet = found.maMucKiemDuyet;

      await api().get('/api/v1/moderation/queue').set(bearer(bystander.token)).expect(403);
    });

    it('[TM-A4] Kiểm duyệt viên xem được báo cáo kèm bằng chứng; người báo cáo không dùng được API thẩm tra', async () => {
      const res = await api().get(`/api/v1/reports/review/${maBaoCao}`).set(bearer(mod1.token)).expect(200);
      expect(res.body.maNguoiBaoCao).toBe(reporter.maTaiKhoan);
      expect(res.body.minhChung).toHaveLength(1);

      await api().get(`/api/v1/reports/review/${maBaoCao}`).set(bearer(reporter.token)).expect(403);
    });

    it('[TM-A5] chỉ người được giao mới xử lý mục kiểm duyệt', async () => {
      await api().post(`/api/v1/moderation/items/${maMucKiemDuyet}/claim`).set(bearer(mod1.token)).expect(200);

      const blocked = await decide(mod2, maMucKiemDuyet, { ketQua: 'SUBSTANTIATE', lyDo: 'Thử xử lý hộ' }).expect(403);
      expect(blocked.body.code).toBe('MODERATION_NOT_ASSIGNED');
      const claim = await api().post(`/api/v1/moderation/items/${maMucKiemDuyet}/claim`).set(bearer(mod2.token)).expect(409);
      expect(claim.body.code).toBe('MODERATION_ALREADY_ASSIGNED');
    });

    it('[TM-A6] chưa có kết luận "có căn cứ" thì Admin không thể áp chế tài hay đóng báo cáo', async () => {
      const apply = await sanction(admin, { maBaoCao, loaiCheTai: 'WARNING', lyDo: 'Quá sớm' }).expect(409);
      expect(apply.body.code).toBe('SANCTION_REPORT_NOT_SUBSTANTIATED');
      await api()
        .post(`/api/v1/sanctions/reports/${maBaoCao}/close`)
        .set(bearer(admin.token))
        .send({ lyDo: 'Quá sớm' })
        .expect(409);

      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(0);
    });

    it('[TM-A7] kết luận sơ bộ chỉ được ghi một lần; báo cáo chuyển sang SUBSTANTIATED và vẫn chưa có chế tài', async () => {
      const res = await decide(mod1, maMucKiemDuyet, {
        ketQua: 'SUBSTANTIATE',
        lyDo: 'Bằng chứng khớp với mô tả',
        hanhDongDeXuat: 'Đề xuất khóa tạm thời',
      }).expect(200);
      expect(res.body.ketQua.daDongBoDoiTuong).toBe(true);

      const second = await decide(admin, maMucKiemDuyet, { ketQua: 'DISMISS', lyDo: 'Quyết định trùng' }).expect(409);
      expect(second.body.code).toBe('MODERATION_ALREADY_DECIDED');

      expect(await prisma.moderationDecision.count({ where: { maMucKiemDuyet } })).toBe(1);
      const stored = await prisma.moderationDecision.findFirstOrThrow({ where: { maMucKiemDuyet } });
      expect(stored.ketQua).toBe('SUBSTANTIATE');
      expect(stored.maNguoiDuyet).toBe(mod1.maTaiKhoan);
      expect(stored.hanhDongDeXuat).toBe('Đề xuất khóa tạm thời');
      const report = await prisma.violationReport.findUniqueOrThrow({ where: { maBaoCao: maBaoCao } });
      expect(report.trangThai).toBe('SUBSTANTIATED');
      // Kết luận sơ bộ không áp chế tài và không báo "đã xử lý" cho người báo cáo.
      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(0);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED)).toBe(0);
    });

    it('[TM-A8] chỉ Quản trị viên được áp chế tài (Moderator, nhà tuyển dụng, sinh viên đều bị 403)', async () => {
      const noiDung = { maBaoCao, loaiCheTai: 'WARNING', lyDo: 'Thử vượt quyền' };
      await sanction(mod1, noiDung).expect(403);
      await sanction(reporter, noiDung).expect(403);
      await sanction(bystander, noiDung).expect(403);
      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(0);
    });

    it('[TM-A9] Admin thấy báo cáo đã có căn cứ trong danh sách chờ phán quyết', async () => {
      const found = await findInPages('/sanctions/reports', admin.token, (r) => r.maBaoCao === maBaoCao);
      expect(found).toBeDefined();
    });

    it('[TM-A10] Admin khóa quyền ứng tuyển: lưu chế tài kèm lịch sử, đóng báo cáo, ghi audit', async () => {
      const res = await sanction(admin, {
        maBaoCao,
        loaiCheTai: 'APPLICATION_LOCK',
        lyDo: 'Khai gian thông tin hồ sơ',
        soNgayApDung: 30,
      }).expect(201);
      maCheTai = res.body.maCheTai;

      expect(res.body.trangThai).toBe('ACTIVE');
      expect(res.body.thoiDiemHetHan).not.toBeNull();
      expect(res.body.events).toHaveLength(1);
      expect(res.body.events[0].action).toBe('APPLIED');

      const report = await prisma.violationReport.findUniqueOrThrow({ where: { maBaoCao: maBaoCao } });
      expect(report.trangThai).toBe('RESOLVED');
      expect(await prisma.auditLog.count({ where: { maThucThe: maCheTai, hanhDong: 'SANCTION_APPLIED' } })).toBe(1);

      // Chế tài liên kết đúng báo cáo, đúng đối tượng bị xử lý và đúng người ra quyết định.
      const stored = await prisma.sanction.findUniqueOrThrow({ where: { maCheTai: maCheTai } });
      expect(stored.maBaoCao).toBe(maBaoCao);
      expect(stored.loaiDoiTuong).toBe('STUDENT');
      expect(stored.maDoiTuong).toBe(target.maTaiKhoan);
      expect(stored.maNguoiQuyetDinh).toBe(admin.maTaiKhoan);
    });

    it('[TM-A11] thông báo đến đúng người, đúng một lần (kể cả email); người không liên quan không nhận gì', async () => {
      expect(await countNotifications(target.maTaiKhoan, NotificationEventType.SANCTION_APPLIED)).toBe(1);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED)).toBe(1);
      expect(await countNotifications(bystander.maTaiKhoan)).toBe(0);

      const toTarget = emailSender.to(target.email);
      expect(toTarget).toHaveLength(1);
      expect(toTarget[0].subject).toBe(titleOf(NotificationEventType.SANCTION_APPLIED));
      const toReporter = emailSender.to(reporter.email).filter((m) => m.subject === titleOf(NotificationEventType.REPORT_RESOLVED));
      expect(toReporter).toHaveLength(1);
      expect(emailSender.to(bystander.email)).toHaveLength(0);

      // Mỗi thông báo mang liên kết tới đúng đối tượng để giao diện điều hướng.
      const toTargetPayload = await payloadOf(target.maTaiKhoan, NotificationEventType.SANCTION_APPLIED);
      expect(toTargetPayload.maCheTai).toBe(maCheTai);
      expect(toTargetPayload.maBaoCao).toBe(maBaoCao);
      expect(toTargetPayload.sanctionTypeCode).toBe('APPLICATION_LOCK');
      const toReporterPayload = await payloadOf(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED);
      expect(toReporterPayload.maBaoCao).toBe(maBaoCao);
      expect(toReporterPayload.maCheTai).toBe(maCheTai);
      expect(toReporterPayload.outcome).toBe('SANCTIONED');
    });

    it('[TM-A12] áp lại cho cùng báo cáo không đổi gì: không thêm chế tài, không thêm thông báo', async () => {
      const res = await sanction(admin, { maBaoCao, loaiCheTai: 'WARNING', lyDo: 'Áp lần hai' }).expect(409);
      expect(res.body.code).toBe('SANCTION_REPORT_ALREADY_RESOLVED');

      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(1);
      expect(await countNotifications(target.maTaiKhoan, NotificationEventType.SANCTION_APPLIED)).toBe(1);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED)).toBe(1);
    });

    it('[TM-A13] sinh viên thấy chế tài của mình; M04 đọc được trạng thái khóa qua cổng ISanctionQuery', async () => {
      const mine = await api().get('/api/v1/sanctions/mine').set(bearer(target.token)).expect(200);
      expect(mine.body.data).toHaveLength(1);
      expect(mine.body.data[0].type).toBe('APPLICATION_LOCK');
      expect(mine.body.data[0].status).toBe('ACTIVE');

      const others = await api().get('/api/v1/sanctions/mine').set(bearer(bystander.token)).expect(200);
      expect(others.body.data).toHaveLength(0);

      const query = app.get<ISanctionQuery>(SANCTION_QUERY_TOKEN, { strict: false });
      expect((await query.getApplicationLock(target.maTaiKhoan)).locked).toBe(true);
      expect((await query.getApplicationLock(bystander.maTaiKhoan)).locked).toBe(false);
    });

    it('[TM-A14] API thông báo chỉ trả thông báo của chính mình và đánh dấu đã đọc hoạt động đúng', async () => {
      const list = await api().get('/api/v1/notifications').set(bearer(target.token)).expect(200);
      expect(list.body.data.map((n: { loaiSuKien: string }) => n.loaiSuKien)).toEqual(['SANCTION_APPLIED']);
      const notificationId = list.body.data[0].maThongBao;

      const unread = await api().get('/api/v1/notifications/unread-count').set(bearer(target.token)).expect(200);
      expect(unread.body.unreadCount).toBe(1);

      await api().patch(`/api/v1/notifications/${notificationId}/read`).set(bearer(bystander.token)).expect(404);
      await api().patch(`/api/v1/notifications/${notificationId}/read`).set(bearer(target.token)).expect(200);

      const after = await api().get('/api/v1/notifications/unread-count').set(bearer(target.token)).expect(200);
      expect(after.body.unreadCount).toBe(0);
    });

    it('[TM-A15] Admin gỡ chế tài: lịch sử được giữ, khóa ứng tuyển được nhả, gỡ lần hai bị từ chối', async () => {
      const res = await api()
        .post(`/api/v1/sanctions/${maCheTai}/lift`)
        .set(bearer(admin.token))
        .send({ lyDo: 'Khiếu nại thành công' })
        .expect(200);
      expect(res.body.trangThai).toBe('LIFTED');
      expect(res.body.events.map((e: { action: string }) => e.action)).toEqual(['APPLIED', 'LIFTED']);

      const query = app.get<ISanctionQuery>(SANCTION_QUERY_TOKEN, { strict: false });
      expect((await query.getApplicationLock(target.maTaiKhoan)).locked).toBe(false);

      const again = await api()
        .post(`/api/v1/sanctions/${maCheTai}/lift`)
        .set(bearer(admin.token))
        .send({ lyDo: 'Gỡ lần hai' })
        .expect(409);
      expect(again.body.code).toBe('SANCTION_NOT_ACTIVE');
      expect(await prisma.auditLog.count({ where: { maThucThe: maCheTai, hanhDong: 'SANCTION_LIFTED' } })).toBe(1);
    });

    it('[TM-A16] sau khi báo cáo cũ đã phán quyết, người báo cáo được gửi báo cáo mới về cùng đối tượng', async () => {
      await fileReport(reporter, 'STUDENT', target.maTaiKhoan).expect(201);
    });
  });

  // =====================================================================================
  describe('B. Chống quyết định và thông báo trùng khi thao tác đồng thời', () => {
    beforeAll(() => emailSender.reset());

    it('[TM-B1] hai Kiểm duyệt viên quyết định cùng lúc một mục: chỉ một quyết định được ghi', async () => {
      const reporter = await newUser('b1-employer', UserRole.EMPLOYER, true);
      const target = await newUser('b1-student', UserRole.STUDENT);
      const created = await fileReport(reporter, 'STUDENT', target.maTaiKhoan).expect(201);
      const item = await latestItem(ModerationTargetType.REPORT, created.body.maBaoCao);

      const results = await Promise.all([
        decide(mod1, item.maMucKiemDuyet, { ketQua: 'DISMISS', lyDo: 'Không đủ căn cứ (người 1)' }),
        decide(mod2, item.maMucKiemDuyet, { ketQua: 'DISMISS', lyDo: 'Không đủ căn cứ (người 2)' }),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await prisma.moderationDecision.count({ where: { maMucKiemDuyet: item.maMucKiemDuyet } })).toBe(1);
    });

    it('[TM-B2] hai Admin áp chế tài cùng lúc cho một báo cáo: một chế tài, mỗi bên nhận đúng một thông báo', async () => {
      const reporter = await newUser('b2-employer', UserRole.EMPLOYER, true);
      const target = await newUser('b2-student', UserRole.STUDENT);
      await priorViolations(target.maTaiKhoan, 1, 'b2');
      const maBaoCao = await substantiatedReport(reporter, 'STUDENT', target.maTaiKhoan);

      const noiDung = { maBaoCao, loaiCheTai: 'WARNING', lyDo: 'Cảnh cáo vì vi phạm' };
      const results = await Promise.all([sanction(admin, noiDung), sanction(admin2, noiDung)]);

      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(1);
      expect(await countNotifications(target.maTaiKhoan, NotificationEventType.SANCTION_APPLIED)).toBe(1);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED)).toBe(1);
      expect(emailSender.to(target.email)).toHaveLength(1);
    });

    it('[TM-B3] phát lại cùng một sự kiện (cùng dedupeKey) chỉ lưu và gửi email một lần', async () => {
      const recipient = await newUser('b3-student', UserRole.STUDENT);
      const publisher = app.get<INotificationPublisher>(NOTIFICATION_PUBLISHER_TOKEN, { strict: false });
      const event = {
        loaiSuKien: NotificationEventType.SANCTION_APPLIED,
        maNguoiNhan: recipient.maTaiKhoan,
        duLieu: { sanctionType: 'cảnh cáo', lyDo: 'Thử phát lại' },
        khoaChongTrung: `integration:${RUN_ID}:${recipient.maTaiKhoan}`,
      };

      expect((await publisher.publish(event)).outcome).toBe('CREATED');
      expect((await publisher.publish(event)).outcome).toBe('DUPLICATE');

      expect(await countNotifications(recipient.maTaiKhoan)).toBe(1);
      expect(emailSender.to(recipient.email)).toHaveLength(1);
    });
  });

  // =====================================================================================
  describe('C. Báo cáo bị bác bỏ hoặc đóng không xử phạt', () => {
    beforeAll(() => emailSender.reset());

    it('[TM-C1] báo cáo bị bác bỏ thì không thể áp chế tài, người báo cáo có thể gửi lại', async () => {
      const reporter = await newUser('c1-employer', UserRole.EMPLOYER, true);
      const target = await newUser('c1-student', UserRole.STUDENT);
      const created = await fileReport(reporter, 'STUDENT', target.maTaiKhoan).expect(201);
      const item = await latestItem(ModerationTargetType.REPORT, created.body.maBaoCao);

      await decide(mod1, item.maMucKiemDuyet, { ketQua: 'DISMISS', lyDo: 'Không đủ căn cứ' }).expect(200);
      expect((await prisma.violationReport.findUniqueOrThrow({ where: { maBaoCao: created.body.maBaoCao } })).trangThai).toBe('DISMISSED');

      const apply = await sanction(admin, { maBaoCao: created.body.maBaoCao, loaiCheTai: 'WARNING', lyDo: 'Vẫn thử' }).expect(409);
      expect(apply.body.code).toBe('SANCTION_REPORT_NOT_SUBSTANTIATED');
      expect(await prisma.sanction.count({ where: { maBaoCao: created.body.maBaoCao } })).toBe(0);
      expect(await countNotifications(target.maTaiKhoan)).toBe(0);

      await fileReport(reporter, 'STUDENT', target.maTaiKhoan).expect(201);
    });

    it('[TM-C2] Admin đóng báo cáo không xử phạt: chỉ người báo cáo được thông báo, đối tượng không nhận gì', async () => {
      const reporter = await newUser('c2-employer', UserRole.EMPLOYER, true);
      const target = await newUser('c2-student', UserRole.STUDENT);
      const maBaoCao = await substantiatedReport(reporter, 'STUDENT', target.maTaiKhoan);

      await api()
        .post(`/api/v1/sanctions/reports/${maBaoCao}/close`)
        .set(bearer(admin.token))
        .send({ lyDo: 'Đã nhắc nhở, không xử phạt' })
        .expect(200);

      expect((await prisma.violationReport.findUniqueOrThrow({ where: { maBaoCao: maBaoCao } })).trangThai).toBe('RESOLVED');
      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(0);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED)).toBe(1);
      const closedPayload = await payloadOf(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED);
      expect(closedPayload.maBaoCao).toBe(maBaoCao);
      expect(closedPayload.outcome).toBe('CLOSED_WITHOUT_SANCTION');
      expect(await countNotifications(target.maTaiKhoan)).toBe(0);
      expect(emailSender.to(target.email)).toHaveLength(0);

      const again = await api()
        .post(`/api/v1/sanctions/reports/${maBaoCao}/close`)
        .set(bearer(admin.token))
        .send({ lyDo: 'Đóng lần hai' })
        .expect(409);
      expect(again.body.code).toBe('SANCTION_REPORT_ALREADY_RESOLVED');
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED)).toBe(1);
    });
  });

  // =====================================================================================
  describe('D. Ngưỡng cảnh cáo và không chồng chế tài', () => {
    it('[TM-D1] bậc chế tài theo số lần vi phạm: lần 1 ghi nhận, lần 2 cảnh cáo, từ lần 3 buộc khóa; đang bị khóa thì không khóa chồng', async () => {
      const reporter = await newUser('d-employer', UserRole.EMPLOYER, true);
      const target = await newUser('d-student', UserRole.STUDENT);

      // Lần 1: không được cảnh cáo/khóa; báo cáo vẫn chờ phán quyết (vẫn tính là 1 lần vi phạm).
      const firstId = await substantiatedReport(reporter, 'STUDENT', target.maTaiKhoan);
      const tooEarly = await sanction(admin, { maBaoCao: firstId, loaiCheTai: 'WARNING', lyDo: 'Lần 1' }).expect(409);
      expect(tooEarly.body.code).toBe('SANCTION_TIER_INVALID');
      expect((await prisma.violationReport.findUniqueOrThrow({ where: { maBaoCao: firstId } })).trangThai).toBe('SUBSTANTIATED');
      expect(await prisma.sanction.count({ where: { maBaoCao: firstId } })).toBe(0);

      // Lần 2: chỉ được cảnh cáo, không được khóa.
      const secondId = await substantiatedReport(await newUser('d-employer2', UserRole.EMPLOYER, true), 'STUDENT', target.maTaiKhoan);
      const lockTooSoon = await sanction(admin, {
        maBaoCao: secondId, loaiCheTai: 'APPLICATION_LOCK', lyDo: 'Lần 2', soNgayApDung: 30,
      }).expect(409);
      expect(lockTooSoon.body.code).toBe('SANCTION_TIER_INVALID');
      await sanction(admin, { maBaoCao: secondId, loaiCheTai: 'WARNING', lyDo: 'Cảnh cáo lần 2' }).expect(201);

      // Lần 3: buộc khóa, cảnh cáo bị từ chối.
      const thirdId = await substantiatedReport(await newUser('d-employer3', UserRole.EMPLOYER, true), 'STUDENT', target.maTaiKhoan);
      const escalated = await sanction(admin, { maBaoCao: thirdId, loaiCheTai: 'WARNING', lyDo: 'Lần 3' }).expect(409);
      expect(escalated.body.code).toBe('SANCTION_ESCALATION_REQUIRED');
      expect((await prisma.violationReport.findUniqueOrThrow({ where: { maBaoCao: thirdId } })).trangThai).toBe('SUBSTANTIATED');
      await sanction(admin, { maBaoCao: thirdId, loaiCheTai: 'APPLICATION_LOCK', lyDo: 'Vi phạm lặp lại', soNgayApDung: 30 }).expect(201);

      // Lần 4: đang bị khóa thì không khóa chồng; cảnh cáo vẫn bị chặn bởi bậc.
      const fourthId = await substantiatedReport(await newUser('d-employer4', UserRole.EMPLOYER, true), 'STUDENT', target.maTaiKhoan);
      const stacked = await sanction(admin, {
        maBaoCao: fourthId, loaiCheTai: 'APPLICATION_LOCK', lyDo: 'Khóa chồng', soNgayApDung: 30,
      }).expect(409);
      expect(stacked.body.code).toBe('SANCTION_ALREADY_ACTIVE');
      const warning = await sanction(admin, { maBaoCao: fourthId, loaiCheTai: 'WARNING', lyDo: 'Cảnh cáo thêm' }).expect(409);
      expect(warning.body.code).toBe('SANCTION_ESCALATION_REQUIRED');
    });

    it('[TM-D2] thời hạn khóa ngoài 30–90 ngày bị từ chối và không ghi gì', async () => {
      const reporter = await newUser('d2-employer', UserRole.EMPLOYER, true);
      const target = await newUser('d2-student', UserRole.STUDENT);
      await priorViolations(target.maTaiKhoan, 2, 'd2');
      const maBaoCao = await substantiatedReport(reporter, 'STUDENT', target.maTaiKhoan);

      await sanction(admin, { maBaoCao, loaiCheTai: 'APPLICATION_LOCK', lyDo: 'Thiếu thời hạn' }).expect(400);
      for (const soNgayApDung of [29, 91, 365]) {
        await sanction(admin, { maBaoCao, loaiCheTai: 'APPLICATION_LOCK', lyDo: 'Ngoài khoảng', soNgayApDung }).expect(400);
      }
      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(0);
    });

    it('[TM-D3] chế tài đã gỡ không tính vào số lần vi phạm; vi phạm quá 180 ngày không tính', async () => {
      const target = await newUser('d3-student', UserRole.STUDENT);
      await priorViolations(target.maTaiKhoan, 1, 'd3');
      const reporter = await newUser('d3-employer', UserRole.EMPLOYER, true);

      // Lần 2 → cảnh cáo, sau đó gỡ: lần này không còn tính.
      const secondId = await substantiatedReport(reporter, 'STUDENT', target.maTaiKhoan);
      const warned = await sanction(admin, { maBaoCao: secondId, loaiCheTai: 'WARNING', lyDo: 'Cảnh cáo lần 2' }).expect(201);
      await api()
        .post(`/api/v1/sanctions/${warned.body.maCheTai}/lift`)
        .set(bearer(admin.token))
        .send({ lyDo: 'Cảnh cáo nhầm' })
        .expect(200);

      // Đẩy vi phạm đầu tiên ra ngoài cửa sổ 180 ngày (moderatedAt cách 180 ngày + 1 phút).
      const old = new Date(Date.now() - (180 * 24 * 60 + 1) * 60 * 1000);
      await prisma.violationReport.updateMany({
        where: { maDoiTuong: target.maTaiKhoan, trangThai: 'RESOLVED', thoiDiemKiemDuyet: { not: null }, maBaoCao: { not: secondId } },
        data: { thoiDiemKiemDuyet: old },
      });

      // Báo cáo mới giờ là lần 1 (cảnh cáo cũ đã gỡ, vi phạm cũ ngoài cửa sổ).
      const thirdId = await substantiatedReport(await newUser('d3-employer2', UserRole.EMPLOYER, true), 'STUDENT', target.maTaiKhoan);
      const res = await sanction(admin, { maBaoCao: thirdId, loaiCheTai: 'WARNING', lyDo: 'Thử cảnh cáo' }).expect(409);
      expect(res.body.code).toBe('SANCTION_TIER_INVALID');
    });
  });

  // =====================================================================================
  describe('E. Email lỗi không làm mất sự kiện', () => {
    it('[TM-E1] chế tài vẫn được lưu và thông báo trong ứng dụng vẫn có; email gửi lại thành công sau đó', async () => {
      emailSender.reset();
      const reporter = await newUser('e-employer', UserRole.EMPLOYER, true);
      const target = await newUser('e-student', UserRole.STUDENT);
      await priorViolations(target.maTaiKhoan, 1, 'e');
      const maBaoCao = await substantiatedReport(reporter, 'STUDENT', target.maTaiKhoan);

      emailSender.failing = true;
      await sanction(admin, { maBaoCao, loaiCheTai: 'WARNING', lyDo: 'Cảnh cáo khi SMTP đang lỗi' }).expect(201);
      emailSender.failing = false;

      const failed = await prisma.notification.findFirstOrThrow({
        where: { maNguoiNhan: target.maTaiKhoan, loaiSuKien: NotificationEventType.SANCTION_APPLIED },
      });
      expect(failed.trangThaiEmail).toBe('FAILED');
      expect(failed.soLanGuiEmail).toBe(1);
      expect(emailSender.to(target.email)).toHaveLength(0);
      // Sự kiện không mất: người dùng vẫn đọc được thông báo trong ứng dụng.
      expect(await countNotifications(target.maTaiKhoan, NotificationEventType.SANCTION_APPLIED)).toBe(1);

      const retry = app.get(RetryPendingNotificationEmailsUseCase, { strict: false });
      const tomTat = await retry.execute(50, new Date(Date.now() + 10 * 60 * 1000));
      expect(tomTat.sent).toBeGreaterThanOrEqual(1);

      const sent = await prisma.notification.findUniqueOrThrow({ where: { maThongBao: failed.maThongBao } });
      expect(sent.trangThaiEmail).toBe('SENT');
      expect(emailSender.to(target.email)).toHaveLength(1);
    });
  });

  // =====================================================================================
  describe('F. Đánh giá doanh nghiệp (adapter M03/M04 giả theo contract) và kiểm duyệt đánh giá', () => {
    const maDoanhNghiep = randomUUID();
    const maTin = randomUUID();
    const applications = new Map<string, { maTaiKhoanSinhVien: string; maTin: string; trangThai: string }>();
    let owner: TestUser;
    let otherEmployer: TestUser;
    let student: TestUser;
    let stranger: TestUser;
    let reporter: TestUser;
    let maPhieu: string;
    let maDanhGia: string;

    beforeAll(async () => {
      emailSender.reset();
      companyIds.push(maDoanhNghiep);
      owner = await newUser('f-owner', UserRole.EMPLOYER, true);
      otherEmployer = await newUser('f-other-employer', UserRole.EMPLOYER, true);
      student = await newUser('f-student', UserRole.STUDENT, true);
      stranger = await newUser('f-stranger', UserRole.STUDENT, true);
      reporter = await newUser('f-reporter', UserRole.STUDENT, true);

      const sources = app.get(ReviewSourcesRegistry, { strict: false });
      sources.registerApplicationSource({
        async getOwnedApplication(maTaiKhoanSinhVien: string, id: string) {
          const found = applications.get(id);
          return found && found.maTaiKhoanSinhVien === maTaiKhoanSinhVien
            ? { maPhieu: id, maTin: found.maTin, trangThai: found.trangThai }
            : null;
        },
      });
      const company = { maDoanhNghiep, tenDoanhNghiep: 'ACME Integration', maChuSoHuu: owner.maTaiKhoan };
      sources.registerCompanyDirectory({
        async findByJob(id: string) {
          return id === maTin ? company : null;
        },
        async findByEmployer(maTaiKhoan: string) {
          return maTaiKhoan === owner.maTaiKhoan ? company : null;
        },
      });

      maPhieu = randomUUID();
      applications.set(maPhieu, { maTaiKhoanSinhVien: student.maTaiKhoan, maTin, trangThai: 'SUBMITTED' });
    });

    const review = (token: string, noiDung: Record<string, unknown>) =>
      api().post('/api/v1/reviews').set(bearer(token)).send(noiDung);

    it('[TM-F1] chỉ hồ sơ đã có kết quả cuối mới được đánh giá, mỗi hồ sơ một đánh giá, và chỉ chủ hồ sơ mới đánh giá được', async () => {
      const early = await review(student.token, { maPhieu, soSao: 4 }).expect(409);
      expect(early.body.code).toBe('REVIEW_NOT_ELIGIBLE');

      applications.get(maPhieu)!.trangThai = 'ACCEPTED';
      const created = await review(student.token, { maPhieu, soSao: 4, noiDung: 'Quy trình rõ ràng' }).expect(201);
      maDanhGia = created.body.maDanhGia;
      expect(created.body.cheDoHienThi).toBe('VISIBLE');

      const dup = await review(student.token, { maPhieu, soSao: 5 }).expect(409);
      expect(dup.body.code).toBe('REVIEW_ALREADY_EXISTS');
      const foreign = await review(stranger.token, { maPhieu, soSao: 1 }).expect(404);
      expect(foreign.body.code).toBe('REVIEW_APPLICATION_NOT_FOUND');
      expect(await prisma.review.count({ where: { maDoanhNghiep } })).toBe(1);
    });

    it('[TM-F2] danh sách công khai ẩn danh người viết và có thống kê', async () => {
      const res = await api().get(`/api/v1/reviews/company/${maDoanhNghiep}`).expect(200);
      expect(res.body.tomTat.totalReviews).toBe(1);
      expect(res.body.tomTat.averageRating).toBe(4);
      expect(res.body.data).toHaveLength(1);
      expect(JSON.stringify(res.body)).not.toContain(student.maTaiKhoan);
      expect(JSON.stringify(res.body)).not.toContain('maTaiKhoanSinhVien');
    });

    it('[TM-F3] doanh nghiệp phản hồi đúng một lần; nhà tuyển dụng khác không phản hồi được', async () => {
      await api()
        .post(`/api/v1/reviews/${maDanhGia}/reply`)
        .set(bearer(otherEmployer.token))
        .send({ noiDung: 'Tôi không thuộc doanh nghiệp này' })
        .expect(404);

      const ok = await api()
        .post(`/api/v1/reviews/${maDanhGia}/reply`)
        .set(bearer(owner.token))
        .send({ noiDung: 'Cảm ơn bạn đã góp ý' })
        .expect(201);
      expect(ok.body.phanHoiDoanhNghiep.noiDung).toBe('Cảm ơn bạn đã góp ý');

      const again = await api()
        .post(`/api/v1/reviews/${maDanhGia}/reply`)
        .set(bearer(owner.token))
        .send({ noiDung: 'Phản hồi lần hai' })
        .expect(409);
      expect(again.body.code).toBe('REVIEW_ALREADY_REPLIED');
    });

    it('[TM-F4] báo cáo một đánh giá đưa cả mục báo cáo lẫn mục đánh giá vào hàng đợi kiểm duyệt', async () => {
      await fileReport(reporter, 'REVIEW', maDanhGia, { loaiViPham: 'INAPPROPRIATE_CONTENT' }).expect(201);

      const reviewItem = await latestItem(ModerationTargetType.REVIEW, maDanhGia);
      expect(reviewItem.trangThai).toBe('PENDING');
      const queued = await findInPages(
        '/moderation/queue?loaiDoiTuong=REVIEW&trangThai=PENDING',
        mod1.token,
        (i) => i.maDoiTuong === maDanhGia,
      );
      expect(queued).toBeDefined();
    });

    it('[TM-F5] ẩn đánh giá: biến mất khỏi danh sách công khai và của nhà tuyển dụng, tác giả vẫn thấy trạng thái ẩn', async () => {
      const item = await latestItem(ModerationTargetType.REVIEW, maDanhGia);
      const res = await decide(mod1, item.maMucKiemDuyet, { ketQua: 'HIDE', lyDo: 'Ngôn từ không phù hợp' }).expect(200);
      expect(res.body.ketQua.daDongBoDoiTuong).toBe(true);

      const publicList = await api().get(`/api/v1/reviews/company/${maDoanhNghiep}`).expect(200);
      expect(publicList.body.tomTat.totalReviews).toBe(0);
      expect(publicList.body.data).toHaveLength(0);

      const employerList = await api().get('/api/v1/reviews/employer').set(bearer(owner.token)).expect(200);
      expect(employerList.body.data).toHaveLength(0);

      const mine = await api().get('/api/v1/reviews/mine').set(bearer(student.token)).expect(200);
      expect(mine.body.data[0].cheDoHienThi).toBe('HIDDEN');
    });

    it('[TM-F6] duyệt lại: đưa vào hàng đợi lần nữa không tạo trùng, khôi phục thì hiển thị lại', async () => {
      const queue = app.get<IModerationQueue>(MODERATION_QUEUE_TOKEN, { strict: false });

      const first = await queue.enqueue({ loaiDoiTuong: ModerationTargetType.REVIEW, maDoiTuong: maDanhGia });
      expect(first.outcome).toBe('CREATED');
      expect(first.vongDuyet).toBe(2);
      const second = await queue.enqueue({ loaiDoiTuong: ModerationTargetType.REVIEW, maDoiTuong: maDanhGia });
      expect(second.outcome).toBe('ALREADY_PENDING');
      expect(second.maMucKiemDuyet).toBe(first.maMucKiemDuyet);

      await decide(mod1, first.maMucKiemDuyet, { ketQua: 'RESTORE' }).expect(200);

      const publicList = await api().get(`/api/v1/reviews/company/${maDoanhNghiep}`).expect(200);
      expect(publicList.body.tomTat.totalReviews).toBe(1);
      expect(await prisma.moderationItem.count({ where: { loaiDoiTuong: 'REVIEW', maDoiTuong: maDanhGia } })).toBe(2);
    });
  });

  // =====================================================================================
  describe('G. Kiểm duyệt tin tuyển dụng → thông báo nhà tuyển dụng (handler M03 giả theo contract)', () => {
    const handled: ModerationDecisionContext[] = [];
    const handler: IModerationTargetHandler & { failing: boolean } = {
      failing: false,
      async applyDecision(context: ModerationDecisionContext) {
        if (handler.failing) throw new Error('M03 unavailable (simulated)');
        handled.push(context);
      },
    };
    let employer: TestUser;

    beforeAll(async () => {
      emailSender.reset();
      employer = await newUser('g-employer', UserRole.EMPLOYER);
      app.get(ModerationTargetHandlerRegistry, { strict: false }).register(ModerationTargetType.JOB, handler);
    });

    it('[TM-G1] đưa tin vào hàng đợi hai lần chỉ có một mục; duyệt tin → handler áp một lần, nhà tuyển dụng nhận đúng 1 thông báo', async () => {
      const maTin = randomUUID();
      danhSachMaTin.push(maTin);
      const queue = app.get<IModerationQueue>(MODERATION_QUEUE_TOKEN, { strict: false });

      const first = await queue.enqueue({
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: maTin,
        maNguoiGui: employer.maTaiKhoan,
        tomTat: 'Thực tập Backend NestJS',
      });
      const second = await queue.enqueue({ loaiDoiTuong: ModerationTargetType.JOB, maDoiTuong: maTin, maNguoiGui: employer.maTaiKhoan });
      expect(first.outcome).toBe('CREATED');
      expect(second.outcome).toBe('ALREADY_PENDING');
      expect(second.maMucKiemDuyet).toBe(first.maMucKiemDuyet);

      const res = await decide(mod1, first.maMucKiemDuyet, { ketQua: 'APPROVE' }).expect(200);
      expect(res.body.ketQua.daDongBoDoiTuong).toBe(true);
      expect(handled.filter((c) => c.maDoiTuong === maTin)).toHaveLength(1);

      expect(await countNotifications(employer.maTaiKhoan, NotificationEventType.JOB_APPROVED)).toBe(1);
      expect(emailSender.to(employer.email)).toHaveLength(1);
      const approvedPayload = await payloadOf(employer.maTaiKhoan, NotificationEventType.JOB_APPROVED);
      expect(approvedPayload.maTin).toBe(maTin);
      expect(approvedPayload.maMucKiemDuyet).toBe(first.maMucKiemDuyet);

      const dup = await decide(mod2, first.maMucKiemDuyet, { ketQua: 'APPROVE' }).expect(409);
      expect(dup.body.code).toBe('MODERATION_ALREADY_DECIDED');
      expect(handled.filter((c) => c.maDoiTuong === maTin)).toHaveLength(1);
      expect(await countNotifications(employer.maTaiKhoan, NotificationEventType.JOB_APPROVED)).toBe(1);
    });

    it('[TM-G2] duyệt lại sau khi sửa tin: từ chối bắt buộc có lý do, và lý do được gửi tới nhà tuyển dụng', async () => {
      const maTin = randomUUID();
      danhSachMaTin.push(maTin);
      const queue = app.get<IModerationQueue>(MODERATION_QUEUE_TOKEN, { strict: false });
      const item = await queue.enqueue({
        loaiDoiTuong: ModerationTargetType.JOB,
        maDoiTuong: maTin,
        maNguoiGui: employer.maTaiKhoan,
        tomTat: 'Thực tập Frontend',
      });

      const missing = await decide(mod1, item.maMucKiemDuyet, { ketQua: 'REJECT' }).expect(400);
      expect(missing.body.code).toBe('MODERATION_REASON_REQUIRED');
      const wrongType = await decide(mod1, item.maMucKiemDuyet, { ketQua: 'RESTORE' }).expect(400);
      expect(wrongType.body.code).toBe('MODERATION_DECISION_NOT_ALLOWED');

      await decide(mod1, item.maMucKiemDuyet, { ketQua: 'REJECT', lyDo: 'Thiếu mô tả quyền lợi' }).expect(200);
      const ghiChu = await prisma.notification.findFirstOrThrow({
        where: { maNguoiNhan: employer.maTaiKhoan, loaiSuKien: NotificationEventType.JOB_REJECTED },
      });
      expect(ghiChu.noiDung).toContain('Thiếu mô tả quyền lợi');

      const resubmitted = await queue.enqueue({ loaiDoiTuong: ModerationTargetType.JOB, maDoiTuong: maTin, maNguoiGui: employer.maTaiKhoan });
      expect(resubmitted.outcome).toBe('CREATED');
      expect(resubmitted.vongDuyet).toBe(2);
    });

    it('[TM-G3] module đích lỗi: quyết định vẫn được lưu (chưa đồng bộ) và được áp lại khi module đích phục hồi', async () => {
      const maTin = randomUUID();
      danhSachMaTin.push(maTin);
      const queue = app.get<IModerationQueue>(MODERATION_QUEUE_TOKEN, { strict: false });
      const item = await queue.enqueue({ loaiDoiTuong: ModerationTargetType.JOB, maDoiTuong: maTin, maNguoiGui: employer.maTaiKhoan });

      handler.failing = true;
      const res = await decide(mod1, item.maMucKiemDuyet, { ketQua: 'HIDE', lyDo: 'Nội dung nhạy cảm' }).expect(200);
      handler.failing = false;
      expect(res.body.ketQua.daDongBoDoiTuong).toBe(false);
      expect(handled.filter((c) => c.maDoiTuong === maTin)).toHaveLength(0);

      const resync = await app.get(ResyncModerationDecisionsUseCase, { strict: false }).execute(100);
      expect(resync.synced).toBeGreaterThanOrEqual(1);

      expect(handled.filter((c) => c.maDoiTuong === maTin)).toHaveLength(1);
      const ketQua = await prisma.moderationDecision.findFirstOrThrow({ where: { maMucKiemDuyet: item.maMucKiemDuyet } });
      expect(ketQua.thoiDiemDongBoDoiTuong).not.toBeNull();
    });
  });

  // =====================================================================================
  describe('H. Đình chỉ doanh nghiệp (handler M03 giả theo contract)', () => {
    const maDoanhNghiep = randomUUID();
    const calls: { type: 'suspend' | 'unsuspend'; maDoanhNghiep: string; maCheTai: string }[] = [];
    let owner: TestUser;
    let reporter: TestUser;

    beforeAll(async () => {
      emailSender.reset();
      owner = await newUser('h-owner', UserRole.EMPLOYER);
      reporter = await newUser('h-student', UserRole.STUDENT, true);

      app.get(ReportTargetResolverRegistry, { strict: false }).register(ViolationTargetType.COMPANY, {
        async resolve(id: string) {
          return id === maDoanhNghiep ? { maChuSoHuu: owner.maTaiKhoan, label: 'ACME Suspension' } : null;
        },
      });
      app.get(CompanySanctionHandlerRegistry, { strict: false }).register({
        async describe(id: string) {
          return id === maDoanhNghiep ? { maChuSoHuu: owner.maTaiKhoan, name: 'ACME Suspension' } : null;
        },
        async suspend(id: string, maCheTai: string) {
          calls.push({ type: 'suspend', maDoanhNghiep: id, maCheTai });
        },
        async unsuspend(id: string, maCheTai: string) {
          calls.push({ type: 'unsuspend', maDoanhNghiep: id, maCheTai });
        },
      });
    });

    it('[TM-H1] sinh viên báo cáo doanh nghiệp → kiểm duyệt → Admin đình chỉ: handler gọi đúng một lần, chủ doanh nghiệp được thông báo', async () => {
      const maBaoCao = await substantiatedReport(reporter, 'COMPANY', maDoanhNghiep);

      const res = await sanction(admin, {
        maBaoCao,
        loaiCheTai: 'COMPANY_SUSPENSION',
        lyDo: 'Thu phí trái quy định',
      }).expect(201);
      const maCheTai = res.body.maCheTai;

      expect(calls.filter((c) => c.type === 'suspend')).toEqual([{ type: 'suspend', maDoanhNghiep, maCheTai }]);
      expect(await countNotifications(owner.maTaiKhoan, NotificationEventType.SANCTION_APPLIED)).toBe(1);
      expect(await countNotifications(reporter.maTaiKhoan, NotificationEventType.REPORT_RESOLVED)).toBe(1);

      await api()
        .post(`/api/v1/sanctions/${maCheTai}/lift`)
        .set(bearer(admin.token))
        .send({ lyDo: 'Đã khắc phục' })
        .expect(200);
      expect(calls.filter((c) => c.type === 'unsuspend')).toEqual([{ type: 'unsuspend', maDoanhNghiep, maCheTai }]);
    });

    it('[TM-H2] loại chế tài không phù hợp với đối tượng báo cáo bị từ chối', async () => {
      const maBaoCao = await substantiatedReport(reporter, 'COMPANY', maDoanhNghiep);
      const res = await sanction(admin, { maBaoCao, loaiCheTai: 'APPLICATION_LOCK', lyDo: 'Sai loại', soNgayApDung: 30 }).expect(400);
      expect(res.body.code).toBe('SANCTION_TYPE_NOT_ALLOWED');
      expect(await prisma.sanction.count({ where: { maBaoCao } })).toBe(0);
    });
  });
});
