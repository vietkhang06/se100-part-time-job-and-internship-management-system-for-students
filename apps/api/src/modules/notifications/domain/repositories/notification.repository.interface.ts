import { NotificationEmailStatus } from '@campusjob/contracts';
import { NotificationEntity } from '../entities/notification.entity';

export const NOTIFICATION_REPOSITORY_TOKEN = Symbol('NOTIFICATION_REPOSITORY_TOKEN');

export interface CreateNotificationData {
  maNguoiNhan: string;
  loaiSuKien: string;
  tieuDe: string;
  noiDung: string;
  duLieu: Record<string, unknown> | null;
  khoaChongTrung: string | null;
  trangThaiEmail: NotificationEmailStatus;
}

export interface ListNotificationsFilter {
  maNguoiNhan: string;
  unreadOnly: boolean;
  page: number;
  limit: number;
}

export interface INotificationRepository {
  /** Idempotent theo dedupeKey: trùng key thì trả bản ghi cũ với created=false. */
  create(data: CreateNotificationData): Promise<{ notification: NotificationEntity; created: boolean }>;
  findById(id: string): Promise<NotificationEntity | null>;
  findByIdForRecipient(id: string, maNguoiNhan: string): Promise<NotificationEntity | null>;
  list(filter: ListNotificationsFilter): Promise<{ items: NotificationEntity[]; total: number }>;
  countUnread(maNguoiNhan: string): Promise<number>;
  markRead(id: string, maNguoiNhan: string, at: Date): Promise<NotificationEntity | null>;
  markAllRead(maNguoiNhan: string, at: Date): Promise<number>;

  /**
   * Chiếm "lease" gửi email: chỉ thành công khi email còn PENDING/FAILED và đã tới hạn thử lại.
   * Đặt emailNextRetryAt = leaseUntil để tiến trình khác không gửi trùng.
   */
  claimForEmailDispatch(id: string, now: Date, leaseUntil: Date): Promise<boolean>;
  markEmailSent(id: string, at: Date): Promise<void>;
  markEmailNotRequired(id: string): Promise<void>;
  markEmailFailed(
    id: string,
    data: { soLanThu: number; error: string; nextRetryAt: Date | null },
  ): Promise<void>;
  findEmailDispatchable(now: Date, limit: number, soLanThuToiDa: number): Promise<NotificationEntity[]>;
}
