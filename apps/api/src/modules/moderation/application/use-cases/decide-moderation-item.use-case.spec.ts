import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  ModerationDecisionType as D,
  ModerationStatus as S,
  ModerationTargetType as T,
  NotificationEventType,
  UserRole,
} from '@campusjob/contracts';
import { DecideModerationItemUseCase } from './decide-moderation-item.use-case';
import { ModerationTargetHandlerRegistry } from '../ports/moderation-target-handler.port';
import { IModerationRepository } from '../../domain/repositories/moderation.repository.interface';
import { INotificationPublisher } from '../../../notifications/application/ports/notification-publisher.port';
import {
  ModerationDecisionEntity,
  ModerationItemEntity,
} from '../../domain/entities/moderation-item.entity';

const item = (over: Partial<ConstructorParameters<typeof ModerationItemEntity>[0]> = {}) =>
  new ModerationItemEntity({
    maMucKiemDuyet: 'i1',
    loaiDoiTuong: T.JOB,
    maDoiTuong: 'job1',
    vongDuyet: 1,
    trangThai: S.PENDING,
    tomTat: 'Thực tập Backend',
    maNguoiGui: 'emp1',
    maNguoiPhuTrach: null,
    thoiDiemPhanCong: null,
    thoiDiemXepHang: new Date(),
    thoiDiemQuyetDinh: null,
    ...over,
  });

const ketQua = (d: D) =>
  new ModerationDecisionEntity({
    maLuotDuyet: 'd1',
    maMucKiemDuyet: 'i1',
    ketQua: d,
    lyDo: null,
    hanhDongDeXuat: null,
    maNguoiDuyet: 'mod1',
    thoiDiemDongBoDoiTuong: null,
    loiDongBoDoiTuong: null,
    thoiDiem: new Date(),
  });

describe('DecideModerationItemUseCase', () => {
  const moderator = { maTaiKhoan: 'mod1', vaiTro: UserRole.MODERATOR };
  let repo: jest.Mocked<IModerationRepository>;
  let handlers: ModerationTargetHandlerRegistry;
  let handler: { applyDecision: jest.Mock };
  let notifications: jest.Mocked<INotificationPublisher>;
  let useCase: DecideModerationItemUseCase;

  beforeEach(() => {
    repo = {
      findById: jest.fn().mockResolvedValue({ item: item(), decisions: [] }),
      decide: jest.fn(),
      markDecisionSynced: jest.fn(),
      markDecisionSyncFailed: jest.fn(),
      enqueue: jest.fn(),
      list: jest.fn(),
      claim: jest.fn(),
      findUnsyncedDecisions: jest.fn(),
    };
    handlers = new ModerationTargetHandlerRegistry();
    handler = { applyDecision: jest.fn().mockResolvedValue(undefined) };
    handlers.register(T.JOB, handler);
    notifications = { publish: jest.fn().mockResolvedValue({ outcome: 'CREATED' }), publishMany: jest.fn() };
    useCase = new DecideModerationItemUseCase(repo, handlers, notifications);
  });

  const approveSaved = () =>
    repo.decide.mockResolvedValue({ item: item({ trangThai: S.APPROVED }), ketQua: ketQua(D.APPROVE) });

  it('approves a job, syncs to target and notifies the employer', async () => {
    approveSaved();
    const result = await useCase.execute('i1', moderator, { ketQua: D.APPROVE });

    expect(repo.decide).toHaveBeenCalledWith(
      expect.objectContaining({ ketQua: D.APPROVE, trangThaiMoi: S.APPROVED, maNguoiDuyet: 'mod1' }),
    );
    expect(handler.applyDecision).toHaveBeenCalledWith(
      expect.objectContaining({ loaiDoiTuong: T.JOB, maDoiTuong: 'job1', ketQua: D.APPROVE }),
    );
    expect(repo.markDecisionSynced).toHaveBeenCalledWith('d1', expect.any(Date));
    expect(notifications.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        loaiSuKien: NotificationEventType.JOB_APPROVED,
        maNguoiNhan: 'emp1',
        khoaChongTrung: 'JOB_APPROVED:job1:d1',
        duLieu: expect.objectContaining({ maTin: 'job1', maMucKiemDuyet: 'i1' }),
      }),
    );
    expect(result.ketQua.daDongBoDoiTuong).toBe(true);
    expect(result.item.trangThai).toBe(S.APPROVED);
  });

  it('keeps the decision but marks it unsynced when no handler is registered', async () => {
    const empty = new ModerationTargetHandlerRegistry();
    useCase = new DecideModerationItemUseCase(repo, empty, notifications);
    approveSaved();

    const result = await useCase.execute('i1', moderator, { ketQua: D.APPROVE });
    expect(repo.markDecisionSyncFailed).toHaveBeenCalledWith('d1', 'NO_HANDLER_REGISTERED');
    expect(result.ketQua.daDongBoDoiTuong).toBe(false);
  });

  it('keeps the decision when the target handler throws', async () => {
    approveSaved();
    handler.applyDecision.mockRejectedValue(new Error('M03 down'));

    const result = await useCase.execute('i1', moderator, { ketQua: D.APPROVE });
    expect(repo.markDecisionSyncFailed).toHaveBeenCalledWith('d1', 'M03 down');
    expect(result.ketQua.daDongBoDoiTuong).toBe(false);
  });

  it('does not fail the decision when notification publishing throws', async () => {
    approveSaved();
    notifications.publish.mockRejectedValue(new Error('boom'));
    await expect(useCase.execute('i1', moderator, { ketQua: D.APPROVE })).resolves.toBeDefined();
  });

  it('rejects unknown item with 404', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(useCase.execute('x', moderator, { ketQua: D.APPROVE })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns 409 when item was already decided', async () => {
    repo.findById.mockResolvedValue({ item: item({ trangThai: S.APPROVED }), decisions: [] });
    await expect(useCase.execute('i1', moderator, { ketQua: D.REJECT, lyDo: 'x' })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(repo.decide).not.toHaveBeenCalled();
  });

  it('returns 409 when another reviewer wins the race', async () => {
    repo.decide.mockResolvedValue(null);
    await expect(useCase.execute('i1', moderator, { ketQua: D.APPROVE })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects a decision type that does not fit the target type', async () => {
    await expect(useCase.execute('i1', moderator, { ketQua: D.RESTORE })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('requires a reason when rejecting', async () => {
    await expect(useCase.execute('i1', moderator, { ketQua: D.REJECT, lyDo: '   ' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects proposedAction on non-report items', async () => {
    await expect(
      useCase.execute('i1', moderator, { ketQua: D.APPROVE, hanhDongDeXuat: 'Khóa tài khoản' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forbids a moderator from deciding an item assigned to someone else', async () => {
    repo.findById.mockResolvedValue({ item: item({ maNguoiPhuTrach: 'mod2' }), decisions: [] });
    await expect(useCase.execute('i1', moderator, { ketQua: D.APPROVE })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repo.decide).not.toHaveBeenCalled();
  });

  it('lets an admin decide an item assigned to someone else', async () => {
    repo.findById.mockResolvedValue({ item: item({ maNguoiPhuTrach: 'mod2' }), decisions: [] });
    approveSaved();
    await expect(
      useCase.execute('i1', { maTaiKhoan: 'adm1', vaiTro: UserRole.ADMIN }, { ketQua: D.APPROVE }),
    ).resolves.toBeDefined();
  });

  it('does not notify for REPORT items (triage is preliminary, UC52)', async () => {
    repo.findById.mockResolvedValue({ item: item({ loaiDoiTuong: T.REPORT }), decisions: [] });
    repo.decide.mockResolvedValue({
      item: item({ loaiDoiTuong: T.REPORT, trangThai: S.SUBSTANTIATED }),
      ketQua: ketQua(D.SUBSTANTIATE),
    });
    handlers.register(T.REPORT, handler);

    await useCase.execute('i1', moderator, {
      ketQua: D.SUBSTANTIATE,
      lyDo: 'Có bằng chứng',
      hanhDongDeXuat: 'Đề xuất khóa tạm thời',
    });
    expect(notifications.publish).not.toHaveBeenCalled();
  });
});
