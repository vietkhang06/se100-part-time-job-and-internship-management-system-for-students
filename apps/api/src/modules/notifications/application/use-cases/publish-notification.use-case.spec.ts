import { BadRequestException } from '@nestjs/common';
import { NotificationEmailStatus, NotificationEventType } from '@campusjob/contracts';
import { PublishNotificationUseCase } from './publish-notification.use-case';
import { INotificationRepository } from '../../domain/repositories/notification.repository.interface';
import { INotificationPreferenceRepository } from '../../domain/repositories/notification-preference.repository.interface';
import { NotificationEntity } from '../../domain/entities/notification.entity';
import { DispatchNotificationEmailUseCase } from './dispatch-notification-email.use-case';
import { IUserRepository } from '../../../users/domain/repositories/user.repository.interface';
import { INotificationEmailSender } from '../ports/notification-email-sender.port';

const entity = (id = 'n1') =>
  new NotificationEntity({
    maThongBao: id,
    maNguoiNhan: 'u1',
    loaiSuKien: 'JOB_APPROVED',
    tieuDe: 't',
    noiDung: 'b',
    duLieu: null,
    khoaChongTrung: null,
    thoiDiemDoc: null,
    trangThaiEmail: NotificationEmailStatus.PENDING,
    soLanGuiEmail: 0,
    loiGuiEmailGanNhat: null,
    thoiDiemGuiEmail: null,
    thoiDiemThuLaiEmail: null,
    thoiDiemTao: new Date(),
  });

describe('PublishNotificationUseCase', () => {
  let repo: jest.Mocked<INotificationRepository>;
  let prefRepo: jest.Mocked<INotificationPreferenceRepository>;
  let users: jest.Mocked<IUserRepository>;
  let dispatch: DispatchNotificationEmailUseCase;
  let dispatchExecute: jest.SpiedFunction<DispatchNotificationEmailUseCase['execute']>;
  let useCase: PublishNotificationUseCase;

  beforeEach(() => {
    repo = {
      create: jest.fn(), findById: jest.fn(), findByIdForRecipient: jest.fn(), list: jest.fn(),
      countUnread: jest.fn(), markRead: jest.fn(), markAllRead: jest.fn(), claimForEmailDispatch: jest.fn(),
      markEmailSent: jest.fn(), markEmailNotRequired: jest.fn(), markEmailFailed: jest.fn(), findEmailDispatchable: jest.fn(),
    };
    prefRepo = {
      findByUser: jest.fn(),
      findByUserAndEvent: jest.fn(),
      upsert: jest.fn(),
      isEmailEnabled: jest.fn().mockResolvedValue(true),
    };
    users = {
      findById: jest.fn().mockResolvedValue({ id: 'u1' }), findByEmail: jest.fn(), create: jest.fn(),
      createWithVerificationToken: jest.fn(), updateStatus: jest.fn(), updatePassword: jest.fn(),
      changePasswordAndRevokeSessions: jest.fn(),
    };
    const sender: INotificationEmailSender = { send: jest.fn() };
    dispatch = new DispatchNotificationEmailUseCase(repo, users, sender, prefRepo);
    dispatchExecute = jest.spyOn(dispatch, 'execute').mockResolvedValue('SENT');
    useCase = new PublishNotificationUseCase(repo, users, prefRepo, dispatch);
  });

  it('stores notification as PENDING email and dispatches for email-enabled events', async () => {
    repo.create.mockResolvedValue({ notification: entity(), created: true });

    const result = await useCase.publish({
      loaiSuKien: NotificationEventType.JOB_APPROVED,
      maNguoiNhan: 'u1',
      duLieu: { tieuDeTin: 'Intern' },
      khoaChongTrung: 'JOB_APPROVED:j1:d1',
    });

    expect(result).toEqual({ outcome: 'CREATED', notificationId: 'n1' });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        maNguoiNhan: 'u1',
        trangThaiEmail: NotificationEmailStatus.PENDING,
        khoaChongTrung: 'JOB_APPROVED:j1:d1',
      }),
    );
    expect(dispatchExecute).toHaveBeenCalledWith('n1');
  });

  it('suppresses email when user has disabled email preference for the event type', async () => {
    prefRepo.isEmailEnabled.mockResolvedValue(false);
    repo.create.mockResolvedValue({ notification: entity(), created: true });

    const result = await useCase.publish({
      loaiSuKien: NotificationEventType.JOB_APPROVED,
      maNguoiNhan: 'u1',
      duLieu: { tieuDeTin: 'Intern' },
    });

    expect(result).toEqual({ outcome: 'CREATED', notificationId: 'n1' });
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        maNguoiNhan: 'u1',
        trangThaiEmail: NotificationEmailStatus.NOT_REQUIRED,
      }),
    );
    expect(dispatchExecute).not.toHaveBeenCalled();
  });

  it('uses NOT_REQUIRED and does not dispatch for in-app-only events', async () => {
    repo.create.mockResolvedValue({ notification: entity(), created: true });

    await useCase.publish({
      loaiSuKien: NotificationEventType.APPLICATION_SUBMITTED,
      maNguoiNhan: 'u1',
    });

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ trangThaiEmail: NotificationEmailStatus.NOT_REQUIRED }),
    );
    expect(dispatchExecute).not.toHaveBeenCalled();
  });

  it('returns DUPLICATE and does not send email again', async () => {
    repo.create.mockResolvedValue({ notification: entity(), created: false });

    const result = await useCase.publish({
      loaiSuKien: NotificationEventType.JOB_APPROVED,
      maNguoiNhan: 'u1',
      khoaChongTrung: 'k',
    });

    expect(result.outcome).toBe('DUPLICATE');
    expect(dispatchExecute).not.toHaveBeenCalled();
  });

  it('still returns CREATED when dispatch crashes (event is already stored)', async () => {
    repo.create.mockResolvedValue({ notification: entity(), created: true });
    dispatchExecute.mockRejectedValue(new Error('db down'));

    const result = await useCase.publish({
      loaiSuKien: NotificationEventType.JOB_APPROVED,
      maNguoiNhan: 'u1',
    });
    expect(result.outcome).toBe('CREATED');
  });

  it('skips unknown recipient without throwing', async () => {
    users.findById.mockResolvedValue(null);
    const result = await useCase.publish({
      loaiSuKien: NotificationEventType.JOB_APPROVED,
      maNguoiNhan: 'ghost',
    });
    expect(result.outcome).toBe('RECIPIENT_NOT_FOUND');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('rejects unknown event types', async () => {
    const input: Parameters<PublishNotificationUseCase['publish']>[0] = {
      loaiSuKien: NotificationEventType.JOB_APPROVED,
      maNguoiNhan: 'u1',
    };
    Object.assign(input, { loaiSuKien: 'NOPE' });
    await expect(useCase.publish(input)).rejects.toBeInstanceOf(BadRequestException);
  });
});
