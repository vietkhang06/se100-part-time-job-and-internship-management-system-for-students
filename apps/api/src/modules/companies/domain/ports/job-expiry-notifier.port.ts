export const JOB_EXPIRY_NOTIFIER_TOKEN = Symbol('JOB_EXPIRY_NOTIFIER_TOKEN');

export interface JobExpiryReminderData {
  maTin: string;
  tieuDeTin: string;
  maDoanhNghiep: string;
  tenDoanhNghiep: string;
  maNguoiNhan: string;
  recipientEmail: string;
  recipientName: string;
  hanNop: Date;
  daysRemaining: number;
}

export interface IJobExpiryNotifier {
  sendExpiryReminder(data: JobExpiryReminderData): Promise<void>;
}
