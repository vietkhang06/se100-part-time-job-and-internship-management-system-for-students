import { NotificationEventType } from '@campusjob/contracts';
import { PrismaM04EventDispatcher } from './m04-event-dispatcher';

describe('PrismaM04EventDispatcher', () => {
  const prisma = {
    m04EventOutbox: {
      findMany: jest.fn(), updateMany: jest.fn(), update: jest.fn(),
    },
  };
  const notifications = { publish: jest.fn(), publishMany: jest.fn() };
  const jobs = {
    assertAcceptingApplications: jest.fn(), assertManagedBy: jest.fn(), getApplicationContext: jest.fn(),
    suggestClosingWhenFilled: jest.fn(),
  };
  const dispatcher = new PrismaM04EventDispatcher(prisma as never, notifications, jobs);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.m04EventOutbox.updateMany.mockResolvedValue({ count: 1 });
    prisma.m04EventOutbox.update.mockResolvedValue({});
  });

  it('publishes notification events with the outbox dedupe key', async () => {
    prisma.m04EventOutbox.findMany.mockResolvedValue([{
      maSuKien: 'event-1', loaiSuKien: NotificationEventType.INTERVIEW_INVITED,
      maNguoiNhan: 'student-1', duLieu: { maPhongVan: 'interview-1' },
      khoaChongTrung: 'dedupe-1', soLanThu: 0,
    }]);
    notifications.publish.mockResolvedValue({ outcome: 'CREATED' });

    await dispatcher.dispatchPending();

    expect(notifications.publish).toHaveBeenCalledWith(expect.objectContaining({
      loaiSuKien: NotificationEventType.INTERVIEW_INVITED,
      maNguoiNhan: 'student-1', khoaChongTrung: 'dedupe-1',
    }));
    expect(prisma.m04EventOutbox.update).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { maSuKien: 'event-1' }, data: expect.objectContaining({ thoiDiemPhatHanh: expect.any(Date) }),
    }));
  });

  it('routes close suggestions to M03 and does not create an M05 notification', async () => {
    prisma.m04EventOutbox.findMany.mockResolvedValue([{
      maSuKien: 'event-2', loaiSuKien: 'JOB_CLOSE_SUGGESTED', maNguoiNhan: 'company-1',
      duLieu: { maTin: 'job-1', maPhieu: 'app-1', soLuongTrungTuyen: 3 },
      khoaChongTrung: 'dedupe-2', soLanThu: 0,
    }]);
    jobs.suggestClosingWhenFilled.mockResolvedValue(true);

    await dispatcher.dispatchPending();

    expect(jobs.suggestClosingWhenFilled).toHaveBeenCalledWith({
      maTin: 'job-1', maPhieu: 'app-1', soLuongTrungTuyen: 3,
    });
    expect(notifications.publish).not.toHaveBeenCalled();
  });

  it('keeps a failed publish pending with retry metadata', async () => {
    prisma.m04EventOutbox.findMany.mockResolvedValue([{
      maSuKien: 'event-3', loaiSuKien: NotificationEventType.APPLICATION_STATUS_CHANGED,
      maNguoiNhan: 'student-1', duLieu: {}, khoaChongTrung: 'dedupe-3', soLanThu: 1,
    }]);
    notifications.publish.mockRejectedValue(new Error('temporary M05 failure'));

    await dispatcher.dispatchPending();

    expect(prisma.m04EventOutbox.update).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { maSuKien: 'event-3' },
      data: expect.objectContaining({ loiGanNhat: 'temporary M05 failure', thoiDiemSanSang: expect.any(Date) }),
    }));
  });
});
