import { Injectable } from '@nestjs/common';
import { UserRole } from '@campusjob/contracts';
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

    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, role: UserRole.STUDENT },
      select: {
        id: true,
        fullName: true,
        studentProfile: { select: { university: true, major: true } },
      },
    });
    const byId = new Map(users.map((user) => [user.id, user]));

    return ids.flatMap((id) => {
      const user = byId.get(id);
      if (!user) return [];
      return [{
        userId: user.id,
        fullName: user.fullName,
        university: user.studentProfile?.university ?? null,
        major: user.studentProfile?.major ?? null,
      }];
    });
  }
}
