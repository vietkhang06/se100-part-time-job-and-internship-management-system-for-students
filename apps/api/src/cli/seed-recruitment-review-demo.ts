import { randomUUID } from 'node:crypto';
import {
  ApplicationStatus,
  BranchStatus,
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  EmployerType,
  InterviewMode,
  InterviewResult,
  JobStatus,
  JobType,
  Prisma,
  PrismaClient,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { PasswordHasher } from '../modules/auth/infrastructure/security/password-hasher';

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'CampusJob@123';
const COMPANY_TAX_ID = 'CAMPUSJOB-REVIEW-DEMO';
const ids = {
  branch: '4e000000-0000-4000-8000-000000000001',
  noInterviewJob: '4e000000-0000-4000-8000-000000000002',
  interviewJob: '4e000000-0000-4000-8000-000000000003',
  cv: '4e000000-0000-4000-8000-000000000004',
  noInterviewApplication: '4e000000-0000-4000-8000-000000000005',
  interviewApplication: '4e000000-0000-4000-8000-000000000006',
  interview: '4e000000-0000-4000-8000-000000000007',
  noInterviewSubmitted: '4e000000-0000-4000-8000-000000000008',
  noInterviewRejected: '4e000000-0000-4000-8000-000000000009',
  interviewSubmitted: '4e000000-0000-4000-8000-000000000010',
  interviewReviewing: '4e000000-0000-4000-8000-000000000011',
  interviewScheduled: '4e000000-0000-4000-8000-000000000012',
  interviewAccepted: '4e000000-0000-4000-8000-000000000013',
};

function assertSafeTarget(): void {
  if (process.env.CAMPUSJOB_REVIEW_DEMO_SEED !== 'YES') {
    throw new Error('Set CAMPUSJOB_REVIEW_DEMO_SEED=YES to allow adding local review demo data.');
  }
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error('DATABASE_URL is missing. Load the root .env first.');
  const url = new URL(rawUrl);
  const database = decodeURIComponent(url.pathname.replace(/^\//, '').split('/')[0] ?? '');
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname.toLowerCase()) || database !== 'campusjob') {
    throw new Error(`Refusing to seed ${url.hostname}/${database}; only the local campusjob database is allowed.`);
  }
}

async function main(): Promise<void> {
  assertSafeTarget();
  // Keep this dedicated fixture repeatable by clearing only its two known review rows.
  await prisma.review.deleteMany({
    where: {
      applicationId: {
        in: [ids.noInterviewApplication, ids.interviewApplication],
      },
    },
  });
  const passwordHash = await PasswordHasher.hash(DEMO_PASSWORD);
  const now = new Date();

  const candidate = await prisma.user.upsert({
    where: { email: 'review-demo-candidate@campusjob.local' },
    update: { fullName: 'Ứng viên Demo Review', passwordHash, role: UserRole.STUDENT, status: UserStatus.ACTIVE, emailVerifiedAt: now },
    create: { email: 'review-demo-candidate@campusjob.local', fullName: 'Ứng viên Demo Review', passwordHash,
      role: UserRole.STUDENT, status: UserStatus.ACTIVE, emailVerifiedAt: now },
  });
  const employer = await prisma.user.upsert({
    where: { email: 'review-demo-employer@campusjob.local' },
    update: { fullName: 'Nhà tuyển dụng Demo Review', passwordHash, role: UserRole.EMPLOYER, status: UserStatus.ACTIVE, emailVerifiedAt: now },
    create: { email: 'review-demo-employer@campusjob.local', fullName: 'Nhà tuyển dụng Demo Review', passwordHash,
      role: UserRole.EMPLOYER, status: UserStatus.ACTIVE, emailVerifiedAt: now },
  });

  const profile = await prisma.studentProfile.upsert({
    where: { userId: candidate.id },
    update: { university: 'Đại học Công nghệ Thông tin', major: 'Hệ thống thông tin' },
    create: { userId: candidate.id, university: 'Đại học Công nghệ Thông tin', major: 'Hệ thống thông tin' },
  });
  const company = await prisma.company.upsert({
    where: { taxId: COMPANY_TAX_ID },
    update: { name: 'Mây Tre Studio · Demo tuyển dụng', employerType: EmployerType.SMALL_BUSINESS,
      verificationStatus: CompanyVerificationStatus.VERIFIED, email: employer.email, representativeName: employer.fullName,
      description: 'Doanh nghiệp demo dùng để kiểm thử trải nghiệm ứng tuyển và đánh giá.' },
    create: { name: 'Mây Tre Studio · Demo tuyển dụng', taxId: COMPANY_TAX_ID, employerType: EmployerType.SMALL_BUSINESS,
      verificationStatus: CompanyVerificationStatus.VERIFIED, email: employer.email, representativeName: employer.fullName,
      description: 'Doanh nghiệp demo dùng để kiểm thử trải nghiệm ứng tuyển và đánh giá.' },
  });
  await prisma.companyMember.upsert({
    where: { companyId_userId: { companyId: company.id, userId: employer.id } },
    update: { role: CompanyMemberRole.OWNER, status: CompanyMemberStatus.ACTIVE },
    create: { companyId: company.id, userId: employer.id, role: CompanyMemberRole.OWNER, status: CompanyMemberStatus.ACTIVE },
  });
  const branch = await prisma.companyBranch.upsert({
    where: { id: ids.branch },
    update: { companyId: company.id, branchName: 'Văn phòng demo TP.HCM', addressLine: '28 Nguyễn Văn Trỗi', district: 'Phú Nhuận', city: 'TP. Hồ Chí Minh', status: BranchStatus.ACTIVE, isHeadquarter: true },
    create: { id: ids.branch, companyId: company.id, branchName: 'Văn phòng demo TP.HCM', addressLine: '28 Nguyễn Văn Trỗi', district: 'Phú Nhuận', city: 'TP. Hồ Chí Minh', status: BranchStatus.ACTIVE, isHeadquarter: true },
  });
  const cv = await prisma.cv.upsert({
    where: { id: ids.cv },
    update: { studentProfileId: profile.id, title: 'CV Demo · Trải nghiệm tuyển dụng', summary: 'Sinh viên có kinh nghiệm làm dự án web và hỗ trợ vận hành.', isDefault: true, skills: ['TypeScript', 'Giao tiếp', 'Excel'] },
    create: { id: ids.cv, studentProfileId: profile.id, title: 'CV Demo · Trải nghiệm tuyển dụng', summary: 'Sinh viên có kinh nghiệm làm dự án web và hỗ trợ vận hành.', isDefault: true, skills: ['TypeScript', 'Giao tiếp', 'Excel'] },
  });

  const jobs = [
    { id: ids.noInterviewJob, title: 'Cộng tác viên nội dung · Demo đánh giá', description: 'Viết và kiểm tra nội dung tuyển dụng cho các kênh của studio. Mô tả công việc, lương và ca làm được thống nhất trước khi nhận việc.', industry: 'Marketing / Truyền thông', type: JobType.PART_TIME, salary: '35.000 - 50.000 VND/giờ', schedule: 'Ca linh hoạt, 4 buổi/tuần' },
    { id: ids.interviewJob, title: 'Thực tập sinh hỗ trợ vận hành · Demo đánh giá', description: 'Hỗ trợ cập nhật dữ liệu tuyển dụng, phối hợp nhóm vận hành và tổng hợp báo cáo tuần.', industry: 'Nhân sự / Tuyển dụng', type: JobType.INTERNSHIP, salary: '3.000.000 - 4.000.000 VND/tháng', schedule: 'Thứ 2–6, 09:00–17:00' },
  ] as const;
  for (const job of jobs) {
    await prisma.jobPosting.upsert({
      where: { id: job.id },
      update: { companyId: company.id, branchId: branch.id, title: job.title, description: job.description, industry: job.industry,
        type: job.type, salary: job.salary, schedule: job.schedule, skills: ['Giao tiếp', 'Excel'], quantity: 1,
        deadline: new Date('2027-06-30T16:59:59.000Z'), status: JobStatus.OPEN, hiddenByModeration: false },
      create: { id: job.id, companyId: company.id, branchId: branch.id, title: job.title, description: job.description,
        industry: job.industry, type: job.type, salary: job.salary, schedule: job.schedule, skills: ['Giao tiếp', 'Excel'],
        quantity: 1, deadline: new Date('2027-06-30T16:59:59.000Z'), status: JobStatus.OPEN },
    });
  }

  const snapshot = {
    title: cv.title, summary: cv.summary, skills: cv.skills, educations: [], experiences: [], projects: [],
    certifications: [], languages: [],
  } satisfies Prisma.InputJsonObject;
  await prisma.application.upsert({
    where: { id: ids.noInterviewApplication },
    update: { studentId: candidate.id, jobId: ids.noInterviewJob, cvId: cv.id, cvSnapshot: snapshot,
      status: ApplicationStatus.REJECTED, rejectionReason: 'Đã chọn ứng viên phù hợp hơn; đây là dữ liệu demo.' },
    create: { id: ids.noInterviewApplication, studentId: candidate.id, jobId: ids.noInterviewJob, cvId: cv.id,
      cvSnapshot: snapshot, status: ApplicationStatus.REJECTED, rejectionReason: 'Đã chọn ứng viên phù hợp hơn; đây là dữ liệu demo.' },
  });
  await prisma.application.upsert({
    where: { id: ids.interviewApplication },
    update: { studentId: candidate.id, jobId: ids.interviewJob, cvId: cv.id, cvSnapshot: snapshot, status: ApplicationStatus.ACCEPTED },
    create: { id: ids.interviewApplication, studentId: candidate.id, jobId: ids.interviewJob, cvId: cv.id,
      cvSnapshot: snapshot, status: ApplicationStatus.ACCEPTED },
  });

  await prisma.applicationStatusHistory.createMany({
    skipDuplicates: true,
    data: [
      { id: ids.noInterviewSubmitted, applicationId: ids.noInterviewApplication, actorId: candidate.id, toStatus: ApplicationStatus.SUBMITTED, createdAt: new Date('2026-12-01T02:00:00.000Z') },
      { id: ids.noInterviewRejected, applicationId: ids.noInterviewApplication, actorId: employer.id, fromStatus: ApplicationStatus.SUBMITTED, toStatus: ApplicationStatus.REJECTED, reason: 'Mẫu kiểm thử không có phỏng vấn.', createdAt: new Date('2026-12-03T02:00:00.000Z') },
      { id: ids.interviewSubmitted, applicationId: ids.interviewApplication, actorId: candidate.id, toStatus: ApplicationStatus.SUBMITTED, createdAt: new Date('2026-12-04T02:00:00.000Z') },
      { id: ids.interviewReviewing, applicationId: ids.interviewApplication, actorId: employer.id, fromStatus: ApplicationStatus.SUBMITTED, toStatus: ApplicationStatus.REVIEWING, createdAt: new Date('2026-12-05T02:00:00.000Z') },
      { id: ids.interviewScheduled, applicationId: ids.interviewApplication, actorId: employer.id, fromStatus: ApplicationStatus.REVIEWING, toStatus: ApplicationStatus.INTERVIEW_SCHEDULED, createdAt: new Date('2026-12-07T02:00:00.000Z') },
      { id: ids.interviewAccepted, applicationId: ids.interviewApplication, actorId: employer.id, fromStatus: ApplicationStatus.INTERVIEW_SCHEDULED, toStatus: ApplicationStatus.ACCEPTED, reason: 'Mẫu kiểm thử có phỏng vấn.', createdAt: new Date('2026-12-10T02:00:00.000Z') },
    ],
  });
  await prisma.interview.upsert({
    where: { id: ids.interview },
    update: { applicationId: ids.interviewApplication, scheduledAt: new Date('2026-12-09T03:00:00.000Z'), mode: InterviewMode.ONSITE,
      locationOrLink: 'Văn phòng demo TP.HCM', message: 'Trao đổi 30 phút về lịch học và công việc.', confirmedAt: new Date('2026-12-08T02:00:00.000Z'), result: InterviewResult.ACCEPTED, resultAt: new Date('2026-12-09T03:30:00.000Z') },
    create: { id: ids.interview, applicationId: ids.interviewApplication, scheduledAt: new Date('2026-12-09T03:00:00.000Z'),
      mode: InterviewMode.ONSITE, locationOrLink: 'Văn phòng demo TP.HCM', message: 'Trao đổi 30 phút về lịch học và công việc.',
      confirmedAt: new Date('2026-12-08T02:00:00.000Z'), result: InterviewResult.ACCEPTED, resultAt: new Date('2026-12-09T03:30:00.000Z') },
  });

  const existingReviews = await prisma.review.count({ where: { applicationId: { in: [ids.noInterviewApplication, ids.interviewApplication] } } });
  console.log(`Review demo seed ready: company ${company.id}, jobs ${jobs.length}, completed applications 2, interviews 1, existing reviews ${existingReviews}.`);
  console.log('Candidate login: review-demo-candidate@campusjob.local');
  console.log('Employer login: review-demo-employer@campusjob.local');
  console.log(`Shared demo password: ${DEMO_PASSWORD}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
