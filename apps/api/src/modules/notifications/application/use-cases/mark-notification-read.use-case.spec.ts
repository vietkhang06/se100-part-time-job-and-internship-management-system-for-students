import { NotFoundException } from '@nestjs/common';
import { NotificationEmailStatus } from '@campusjob/contracts';
import { MarkNotificationReadUseCase } from './mark-notification-read.use-case';
import { NotificationEntity } from '../../domain/entities/notification.entity';
import { INotificationRepository } from '../../domain/repositories/notification.repository.interface';

const make = (thoiDiemDoc: Date | null) =>
  new NotificationEntity({
    maThongBao: 'n1',
    maNguoiNhan: 'u1',
    loaiSuKien: 'JOB_APPROVED',
    tieuDe: 't',
    noiDung: 'b',
    duLieu: null,
    khoaChongTrung: null,
    thoiDiemDoc,
    trangThaiEmail: NotificationEmailStatus.NOT_REQUIRED,
    soLanGuiEmail: 0,
    loiGuiEmailGanNhat: null,
    thoiDiemGuiEmail: null,
    thoiDiemThuLaiEmail: null,
    thoiDiemTao: new Date(),
  });

describe('MarkNotificationReadUseCase', () => {
  let repo: jest.Mocked<INotificationRepository>;
  let useCase: MarkNotificationReadUseCase;

  beforeEach(() => {
    repo = {
      create: jest.fn(), findById: jest.fn(), findByIdForRecipient: jest.fn(), list: jest.fn(), countUnread: jest.fn(),
      markRead: jest.fn(), markAllRead: jest.fn(), claimForEmailDispatch: jest.fn(), markEmailSent: jest.fn(),
      markEmailNotRequired: jest.fn(), markEmailFailed: jest.fn(), findEmailDispatchable: jest.fn(),
    };
    useCase = new MarkNotificationReadUseCase(repo);
  });

  it('marks an unread notification as read', async () => {
    repo.findByIdForRecipient.mockResolvedValue(make(null));
    repo.markRead.mockResolvedValue(make(new Date()));

    const dto = await useCase.execute('n1', 'u1');
    expect(dto.daDoc).toBe(true);
    expect(repo.markRead).toHaveBeenCalledWith('n1', 'u1', expect.any(Date));
  });

  it('is idempotent for already-read notifications', async () => {
    repo.findByIdForRecipient.mockResolvedValue(make(new Date()));
    const dto = await useCase.execute('n1', 'u1');
    expect(dto.daDoc).toBe(true);
    expect(repo.markRead).not.toHaveBeenCalled();
  });

  it('returns 404 for missing or foreign notifications', async () => {
    repo.findByIdForRecipient.mockResolvedValue(null);
    await expect(useCase.execute('n1', 'other')).rejects.toBeInstanceOf(NotFoundException);
  });
});
