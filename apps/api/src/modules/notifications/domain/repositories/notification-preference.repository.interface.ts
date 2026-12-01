import { NotificationEmailPreferenceEntity } from '../entities/notification-email-preference.entity';

export const NOTIFICATION_PREFERENCE_REPOSITORY_TOKEN = Symbol(
  'NOTIFICATION_PREFERENCE_REPOSITORY_TOKEN',
);

export interface INotificationPreferenceRepository {
  findByUser(maTaiKhoan: string): Promise<NotificationEmailPreferenceEntity[]>;
  findByUserAndEvent(
    maTaiKhoan: string,
    loaiSuKien: string,
  ): Promise<NotificationEmailPreferenceEntity | null>;
  upsert(
    maTaiKhoan: string,
    loaiSuKien: string,
    batEmail: boolean,
  ): Promise<NotificationEmailPreferenceEntity>;
  isEmailEnabled(maTaiKhoan: string, loaiSuKien: string): Promise<boolean>;
}
