import { interviewReminderDue, interviewReminderVersion } from './interview-reminder.service';

type Reminder = Parameters<typeof interviewReminderDue>[0];
const scheduledAt = new Date('2027-01-10T02:00:00Z');
const dueAt = new Date('2027-01-09T02:00:00Z');
function fixture(): Reminder {
  const createdAt = new Date('2027-01-08T02:00:00Z');
  return {
    id: 'interview-1',
    applicationId: 'application-1',
    scheduledAt,
    createdAt,
    updatedAt: createdAt,
    mode: 'ONLINE',
    locationOrLink: 'https://example.test/meeting',
    message: null,
    confirmedAt: null,
    result: null,
    resultAt: null,
    changeRequest: null,
    application: {
      id: 'application-1',
      studentId: 'student-1',
      jobId: 'job-1',
      cvId: 'cv-1',
      cvSnapshot: {},
      coverLetter: null,
      status: 'INTERVIEW_SCHEDULED',
      rejectionReason: null,
      createdAt,
      updatedAt: createdAt,
    },
  };
}

describe('Nhắc phỏng vấn trước 24 giờ', () => {
  it('bắt đầu đúng mốc và dừng khi tới giờ phỏng vấn', () => {
    expect(interviewReminderDue(fixture(), new Date(dueAt.getTime() - 1))).toBe(false);
    expect(interviewReminderDue(fixture(), dueAt)).toBe(true);
    expect(interviewReminderDue(fixture(), scheduledAt)).toBe(false);
  });

  it('không nhắc thêm lịch mới được tạo trong vòng 24 giờ', () => {
    expect(interviewReminderDue({ ...fixture(), createdAt: dueAt }, dueAt)).toBe(true);
    expect(
      interviewReminderDue(
        { ...fixture(), createdAt: new Date(dueAt.getTime() + 1) },
        new Date(dueAt.getTime() + 2),
      ),
    ).toBe(false);
  });

  it.each(['WITHDRAWN', 'REJECTED', 'ACCEPTED'] as const)('bỏ qua hồ sơ %s', (status) => {
    const record = fixture();
    record.application.status = status;
    expect(interviewReminderDue(record, dueAt)).toBe(false);
  });

  it('bỏ qua lịch đã có kết quả', () => {
    expect(interviewReminderDue({ ...fixture(), result: 'REJECTED' }, dueAt)).toBe(false);
  });

  it('xác nhận tham dự không làm đổi phiên bản giờ hẹn', () => {
    const record = fixture();
    expect(interviewReminderVersion({ ...record, confirmedAt: dueAt } as Reminder)).toBe(
      interviewReminderVersion(record),
    );
  });

  it('đổi lịch tạo phiên bản mới và dùng mốc quyết định để tránh nhắc trùng dưới 24 giờ', () => {
    const record = fixture();
    const changed = {
      ...record,
      scheduledAt: new Date('2027-01-11T02:00:00Z'),
      changeRequest: {
        id: 'change-1',
        interviewId: record.id,
        proposedAt: new Date('2027-01-11T02:00:00Z'),
        message: null,
        decision: 'APPROVED' as const,
        decidedBy: 'employer-1',
        decidedAt: new Date('2027-01-10T03:00:00Z'),
        createdAt: dueAt,
      },
    };
    expect(interviewReminderVersion(changed)).not.toBe(interviewReminderVersion(record));
    expect(interviewReminderDue(changed, new Date('2027-01-10T04:00:00Z'))).toBe(false);
    expect(
      interviewReminderDue(
        { ...changed, changeRequest: { ...changed.changeRequest, decidedAt: null } },
        dueAt,
      ),
    ).toBe(false);
  });
});
