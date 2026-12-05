import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  AdminReportStudentProfile,
  AdminReportStudentProfileSource,
} from '../../application/ports/admin-report-student-profile.source';

@Injectable()
export class PrismaAdminReportStudentProfileSource
  implements AdminReportStudentProfileSource
{
  constructor(private readonly prisma: PrismaService) {}

  async findByUserIds(userIds: readonly string[]): Promise<AdminReportStudentProfile[]> {
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return [];

    const profiles = await this.prisma.studentProfile.findMany({
      where: { userId: { in: ids } },
      select: {
        userId: true,
        university: true,
        major: true,
        user: { select: { fullName: true } },
      },
    });
    const byId = new Map(profiles.map((profile) => [profile.userId, profile]));

    return ids.flatMap((id) => {
      const profile = byId.get(id);
      if (!profile) return [];
      return [{
        userId: profile.userId,
        fullName: profile.user.fullName,
        university: profile.university,
        major: profile.major,
      }];
    });
  }
}
