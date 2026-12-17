import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  StudentRecommendationProfile,
  StudentRecommendationProfileSource,
} from '../../application/ports/student-recommendation-profile.source';

@Injectable()
export class PrismaStudentRecommendationProfileSource implements StudentRecommendationProfileSource {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<StudentRecommendationProfile | null> {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { userId },
      select: {
        major: true,
        cvs: { where: { isDefault: true }, select: { skills: true }, take: 1 },
      },
    });
    if (!profile) return null;
    return { major: profile.major, skills: profile.cvs[0]?.skills ?? [] };
  }
}
