export const JOB_EXPIRY_REMINDER_LOG_REPOSITORY_TOKEN = Symbol(
  'JOB_EXPIRY_REMINDER_LOG_REPOSITORY_TOKEN',
);

export interface IJobExpiryReminderLogRepository {
  hasBeenReminded(
    maTin: string,
    maNguoiNhan: string,
    ngayHetHan: string,
  ): Promise<boolean>;
  recordReminder(
    maTin: string,
    maNguoiNhan: string,
    ngayHetHan: string,
  ): Promise<void>;
}
