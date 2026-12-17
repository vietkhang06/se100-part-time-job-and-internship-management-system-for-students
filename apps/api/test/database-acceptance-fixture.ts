import { ApplicationStatus, PrismaClient, UserRole } from '@prisma/client';
import { CvSnapshotDto } from '@campusjob/contracts';
import { PasswordHasher } from '../src/modules/auth/infrastructure/security/password-hasher';

export const acceptanceId = (n: number) => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const acceptancePeriod = { from: new Date('2026-11-01T00:00:00Z'), to: new Date('2026-12-01T00:00:00Z') };
export const acceptanceStates = Object.values(ApplicationStatus);

export async function seedAcceptance(prisma: PrismaClient, password: string): Promise<void> {
  // Reuse the PostgreSQL test guard; never fall back to .env or the application's DB.
  require('./m04-test-database.cjs');
  if (password.length < 12) throw new Error('Provide UAT_LOGIN_PASSWORD with at least 12 characters.');
  const passwordHash = await PasswordHasher.hash(password);
  const createdAt = new Date('2026-11-20T03:00:00Z');
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('campusjob-acceptance-fixture-v1'))`;
    for (const [index, role] of Object.values(UserRole).entries()) {
      await tx.user.upsert({ where: { id: acceptanceId(index + 1) }, update: {}, create: {
        id: acceptanceId(index + 1), email: `uat-${role.toLowerCase()}@example.test`,
        fullName: `UAT ${role}`, passwordHash, role, status: 'ACTIVE', emailVerifiedAt: createdAt, createdAt,
      } });
    }
    await tx.user.upsert({
      where: { id: acceptanceId(5) },
      update: {},
      create: {
        id: acceptanceId(5), email: 'uat-reset@example.test', fullName: 'UAT Password Reset',
        passwordHash, role: UserRole.STUDENT, status: 'ACTIVE', emailVerifiedAt: createdAt, createdAt,
      },
    });
    await tx.studentProfile.upsert({ where: { id: acceptanceId(10) }, update: {}, create: {
      id: acceptanceId(10), userId: acceptanceId(1), university: 'UIT', major: 'Software Engineering',
    } });
    await tx.cv.upsert({ where: { id: acceptanceId(11) }, update: {}, create: {
      id: acceptanceId(11), studentProfileId: acceptanceId(10), title: 'CV nghiệm thu',
      skills: ['TypeScript', 'NestJS'], isDefault: true,
    } });
    await tx.company.upsert({ where: { id: acceptanceId(20) }, update: {}, create: {
      id: acceptanceId(20), name: 'CampusJob UAT', taxId: 'CAMPUSJOB-UAT-ONLY', verificationStatus: 'VERIFIED', createdAt,
    } });
    await tx.companyMember.upsert({ where: { companyId_userId: { companyId: acceptanceId(20), userId: acceptanceId(2) } }, update: {}, create: {
      companyId: acceptanceId(20), userId: acceptanceId(2), role: 'OWNER', status: 'ACTIVE',
    } });
    await tx.companyBranch.upsert({ where: { id: acceptanceId(21) }, update: {}, create: {
      id: acceptanceId(21), companyId: acceptanceId(20), branchName: 'UIT UAT', addressLine: '1 Test Road', city: 'Ho Chi Minh City',
    } });
    const snapshot = { snapshotId: acceptanceId(12), originalCvId: acceptanceId(11), studentId: acceptanceId(1), title: 'CV nghiệm thu',
      fullName: 'UAT STUDENT', email: 'uat-student@example.test', phone: null,
      summary: null, skills: ['TypeScript', 'NestJS'], educations: [], experiences: [], projects: [], certifications: [],
      fileUrl: null, fileAssetId: null, capturedAt: createdAt.toISOString() } satisfies CvSnapshotDto;
    for (let index = 0; index <= acceptanceStates.length; index++) {
      const jobId = acceptanceId(100 + index);
      await tx.jobPosting.upsert({ where: { id: jobId }, update: {}, create: {
        id: jobId, companyId: acceptanceId(20), branchId: acceptanceId(21),
        title: index === acceptanceStates.length ? 'UAT Ứng tuyển trực tiếp' : `UAT ${acceptanceStates[index]}`,
        description: 'Dữ liệu tổng hợp dành riêng cho nghiệm thu local.', industry: 'Software', type: 'INTERNSHIP',
        skills: ['TypeScript'], quantity: 2, deadline: new Date('2035-12-31T00:00:00Z'), status: 'OPEN', createdAt,
        viewCount: index === 0 ? 1 : 0,
      } });
      if (index === acceptanceStates.length) continue;
      const status = acceptanceStates[index];
      const applicationId = acceptanceId(200 + index);
      await tx.application.upsert({ where: { id: applicationId }, update: {}, create: {
        id: applicationId, studentId: acceptanceId(1), jobId, cvId: acceptanceId(11), cvSnapshot: { ...snapshot, snapshotId: acceptanceId(600 + index) },
        status, rejectionReason: status === 'REJECTED' ? 'Chưa phù hợp yêu cầu vị trí.' : null, createdAt,
      } });
      const path: ApplicationStatus[] = status === 'SUBMITTED' ? ['SUBMITTED']
        : status === 'WITHDRAWN' ? ['SUBMITTED', 'WITHDRAWN']
        : status === 'REVIEWING' ? ['SUBMITTED', 'REVIEWING']
        : status === 'INTERVIEW_SCHEDULED' ? ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED']
        : ['SUBMITTED', 'REVIEWING', 'INTERVIEW_SCHEDULED', status];
      for (const [step, toStatus] of path.entries()) {
        await tx.applicationStatusHistory.upsert({ where: { id: acceptanceId(300 + index * 10 + step) }, update: {}, create: {
          id: acceptanceId(300 + index * 10 + step), applicationId,
          actorId: step === 0 || toStatus === 'WITHDRAWN' ? acceptanceId(1) : acceptanceId(2),
          fromStatus: path[step - 1] ?? null, toStatus, createdAt: new Date(createdAt.getTime() + step * 86400000),
          reason: toStatus === 'REJECTED' ? 'Chưa phù hợp yêu cầu vị trí.' : null,
        } });
      }
      if (['INTERVIEW_SCHEDULED', 'ACCEPTED', 'REJECTED'].includes(status)) {
        await tx.interview.upsert({ where: { id: acceptanceId(400 + index) }, update: {}, create: {
          id: acceptanceId(400 + index), applicationId, mode: 'ONLINE', locationOrLink: 'https://example.test/uat-room',
          scheduledAt: status === 'INTERVIEW_SCHEDULED' ? new Date(Date.now() + 7 * 86400000) : new Date('2026-11-23T03:00:00Z'),
          result: status === 'ACCEPTED' || status === 'REJECTED' ? status : null,
          resultAt: status === 'INTERVIEW_SCHEDULED' ? null : new Date('2026-11-23T04:00:00Z'), createdAt,
        } });
      }
    }
    await tx.jobViewLog.upsert({ where: { id: acceptanceId(500) }, update: {}, create: {
      id: acceptanceId(500), jobId: acceptanceId(100), viewerKey: 'user:synthetic-uat-viewer', viewDate: '2026-11-20', createdAt,
    } });
    await tx.review.upsert({ where: { id: acceptanceId(510) }, update: {}, create: {
      id: acceptanceId(510), applicationId: acceptanceId(203), studentId: acceptanceId(1), companyId: acceptanceId(20),
      rating: 4, comment: 'Đánh giá tổng hợp UAT', createdAt: new Date('2026-11-24T03:00:00Z'),
    } });
    await tx.violationReport.upsert({ where: { id: acceptanceId(520) }, update: {}, create: {
      id: acceptanceId(520), reporterId: acceptanceId(2), targetType: 'STUDENT', targetId: acceptanceId(1),
      reason: 'OTHER', description: 'Tình huống tổng hợp để kiểm tra báo cáo.', status: 'SUBSTANTIATED', createdAt,
    } });
    await tx.violationEvidence.upsert({ where: { id: acceptanceId(521) }, update: {}, create: {
      id: acceptanceId(521), reportId: acceptanceId(520), kind: 'URL', url: 'https://example.test/uat-evidence', createdAt,
    } });
    await tx.sanction.upsert({ where: { id: acceptanceId(530) }, update: {}, create: {
      id: acceptanceId(530), reportId: acceptanceId(520), targetType: 'STUDENT', targetId: acceptanceId(1),
      type: 'WARNING', reason: 'Cảnh báo UAT, không khóa ứng tuyển.', imposedBy: acceptanceId(4), startsAt: createdAt, createdAt,
    } });
    await tx.sanctionEvent.upsert({ where: { id: acceptanceId(531) }, update: {}, create: {
      id: acceptanceId(531), sanctionId: acceptanceId(530), action: 'IMPOSED', actorId: acceptanceId(4), createdAt,
    } });
    await tx.moderationItem.upsert({ where: { id: acceptanceId(540) }, update: {}, create: {
      id: acceptanceId(540), targetType: 'REPORT', targetId: acceptanceId(520), status: 'SUBSTANTIATED', createdAt, enqueuedAt: createdAt,
    } });
    await tx.moderationDecision.upsert({ where: { id: acceptanceId(541) }, update: {}, create: {
      id: acceptanceId(541), itemId: acceptanceId(540), decision: 'SUBSTANTIATE', reason: 'Dữ liệu mẫu', reviewerId: acceptanceId(3),
      targetSyncedAt: createdAt, createdAt,
    } });
    await tx.notification.upsert({ where: { id: acceptanceId(550) }, update: {}, create: {
      id: acceptanceId(550), recipientId: acceptanceId(1), eventType: 'SANCTION_IMPOSED', title: 'Thông báo nghiệm thu',
      body: 'Đây là dữ liệu tổng hợp local.', dedupeKey: 'campusjob-uat-notification-v1', createdAt,
    } });
    await tx.auditLog.upsert({ where: { id: acceptanceId(560) }, update: {}, create: {
      id: acceptanceId(560), actorId: acceptanceId(4), action: 'UAT_FIXTURE_READY', entityType: 'SYSTEM',
      entityId: 'campusjob-acceptance-v1', metadata: { synthetic: true }, createdAt,
    } });
  }, { timeout: 30000 });
}

if (require.main === module) {
  require('./m04-test-database.cjs');
  const prisma = new PrismaClient();
  seedAcceptance(prisma, process.env.UAT_LOGIN_PASSWORD ?? '')
    .then(() => console.log('Local acceptance fixture ready: 4 roles, 6 application states. Existing rows preserved.'))
    .catch(() => { console.error('Acceptance seed failed; verify the dedicated database and fixture configuration.'); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}
