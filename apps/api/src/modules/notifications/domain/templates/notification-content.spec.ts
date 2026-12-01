import { NotificationEventType } from '@campusjob/contracts';
import { buildNotificationContent } from './notification-content';

describe('buildNotificationContent', () => {
  it('builds content for every event type without throwing on empty payload', () => {
    for (const type of Object.values(NotificationEventType)) {
      const c = buildNotificationContent(type, {});
      expect(c.tieuDe).toBeTruthy();
      expect(c.noiDung).toBeTruthy();
      expect(typeof c.sendEmail).toBe('boolean');
    }
  });

  it('includes reason when job is rejected', () => {
    const c = buildNotificationContent(NotificationEventType.JOB_REJECTED, {
      tieuDeTin: 'Thực tập Backend',
      lyDo: 'Thiếu mô tả',
    });
    expect(c.noiDung).toContain('Thực tập Backend');
    expect(c.noiDung).toContain('Thiếu mô tả');
    expect(c.sendEmail).toBe(true);
  });

  it('does not email employer for a plain new-application event', () => {
    expect(buildNotificationContent(NotificationEventType.APPLICATION_SUBMITTED, {}).sendEmail).toBe(false);
  });
});
