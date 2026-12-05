/** M02's internal profile projection for UC55 report 08. IDs are User.id values. */
export interface AdminReportStudentProfile {
  userId: string;
  fullName: string;
  university: string | null;
  major: string | null;
}

export interface AdminReportStudentProfileSource {
  /** Missing or non-student IDs are omitted. Results follow the requested ID order. */
  findByUserIds(userIds: readonly string[]): Promise<AdminReportStudentProfile[]>;
}

export const ADMIN_REPORT_STUDENT_PROFILE_SOURCE = Symbol(
  'ADMIN_REPORT_STUDENT_PROFILE_SOURCE',
);
