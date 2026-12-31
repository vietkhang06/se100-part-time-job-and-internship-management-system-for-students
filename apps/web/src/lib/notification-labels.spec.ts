import { NotificationEventType } from '@campusjob/contracts';
import {
  getNotificationEventsForRole,
  NOTIFICATION_EVENT_METAS,
} from './notification-labels';

describe('notification-labels role-based filtering (MP-03)', () => {
  it('returns only STUDENT-applicable events and excludes Employer/Moderator-only events', () => {
    const studentEvents = getNotificationEventsForRole('STUDENT');
    const types = studentEvents.map((e) => e.eventType);

    // Valid STUDENT events (shared + student-specific)
    expect(types).toContain(NotificationEventType.INTERVIEW_REMINDER);
    expect(types).toContain(NotificationEventType.APPLICATION_STATUS_CHANGED);
    expect(types).toContain(NotificationEventType.INTERVIEW_INVITED);
    expect(types).toContain(NotificationEventType.INTERVIEW_RESCHEDULE_RESOLVED);
    expect(types).toContain(NotificationEventType.INTERVIEW_RESULT_RECORDED);
    expect(types).toContain(NotificationEventType.REPORT_RESOLVED);
    expect(types).toContain(NotificationEventType.SANCTION_APPLIED);
    expect(types).toContain(NotificationEventType.SANCTION_LIFTED);
    expect(types).toContain(NotificationEventType.REPORT_RECEIVED);

    // Employer-only and Moderator-only events must NOT appear for STUDENT
    expect(types).not.toContain(NotificationEventType.APPLICATION_SUBMITTED);
    expect(types).not.toContain(NotificationEventType.INTERVIEW_RESCHEDULE_REQUESTED);
    expect(types).not.toContain(NotificationEventType.INTERVIEW_CONFIRMED);
    expect(types).not.toContain(NotificationEventType.JOB_APPROVED);
    expect(types).not.toContain(NotificationEventType.JOB_REJECTED);
    expect(types).not.toContain(NotificationEventType.JOB_HIDDEN);
    expect(types).not.toContain(NotificationEventType.COMPANY_VERIFICATION_RESULT);
    expect(types).not.toContain(NotificationEventType.JOB_SUBMITTED_FOR_REVIEW);

    // No JOB category events for STUDENT
    expect(studentEvents.some((e) => e.category === 'JOB')).toBe(false);
  });

  it('distinguishes mandatory in-app-only notifications from optional email-capable notifications for STUDENT', () => {
    const studentEvents = getNotificationEventsForRole('STUDENT');
    const mandatory = studentEvents.filter((e) => !e.emailCapable).map((e) => e.eventType);
    const optional = studentEvents.filter((e) => e.emailCapable).map((e) => e.eventType);

    expect(mandatory).toEqual([
      NotificationEventType.INTERVIEW_REMINDER,
      NotificationEventType.REPORT_RECEIVED,
    ]);
    expect(optional).toEqual([
      NotificationEventType.APPLICATION_STATUS_CHANGED,
      NotificationEventType.INTERVIEW_INVITED,
      NotificationEventType.INTERVIEW_RESCHEDULE_RESOLVED,
      NotificationEventType.INTERVIEW_RESULT_RECORDED,
      NotificationEventType.REPORT_RESOLVED,
      NotificationEventType.SANCTION_APPLIED,
      NotificationEventType.SANCTION_LIFTED,
    ]);
  });

  it('preserves EMPLOYER and MODERATOR event sets without regression', () => {
    const employerTypes = getNotificationEventsForRole('EMPLOYER').map((e) => e.eventType);
    expect(employerTypes).toContain(NotificationEventType.JOB_APPROVED);
    expect(employerTypes).toContain(NotificationEventType.APPLICATION_SUBMITTED);
    expect(employerTypes).not.toContain(NotificationEventType.JOB_SUBMITTED_FOR_REVIEW);

    const moderatorTypes = getNotificationEventsForRole('MODERATOR').map((e) => e.eventType);
    expect(moderatorTypes).toEqual([NotificationEventType.JOB_SUBMITTED_FOR_REVIEW]);

    expect(NOTIFICATION_EVENT_METAS.length).toBe(17);
  });
});
