import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ApplicationStatus,
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  InterviewMode,
  InterviewResult,
  JobStatus,
  JobType,
  Prisma,
  PrismaClient,
  UserRole,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';

type Row = Record<string, unknown>;
type Dataset = {
  accounts: Row[];
  applications: Row[];
  branches: Row[];
  candidates: Row[];
  companies: Row[];
  cv_profiles: Row[];
  interviews: Row[];
  jobs: Row[];
};

// A posting can be in a different field from its employer (e.g. Java at FinTech).
const JOB_INDUSTRIES: Record<string, string> = {
  JO001: 'Công nghệ thông tin',
  JO002: 'Công nghệ thông tin',
  JO003: 'Công nghệ thông tin',
  JO004: 'Công nghệ thông tin',
  JO005: 'Công nghệ thông tin',
  JO006: 'Dữ liệu / Phân tích / AI',
  JO007: 'Thiết kế / Sáng tạo',
  JO008: 'Marketing / Truyền thông',
  JO009: 'Thiết kế / Sáng tạo',
  JO010: 'Bán hàng / Dịch vụ',
  JO011: 'Bán hàng / Dịch vụ',
  JO012: 'Tài chính / Kế toán',
  JO013: 'Marketing / Truyền thông',
  JO014: 'Giáo dục / Đào tạo',
  JO015: 'Logistics / Vận tải',
  JO016: 'Logistics / Vận tải',
  JO017: 'Du lịch / Khách sạn / Dịch vụ',
  JO018: 'Du lịch / Khách sạn / Dịch vụ',
  JO019: 'Công nghệ y tế / HealthTech',
  JO020: 'Marketing / Truyền thông',
  JO021: 'Công nghệ thông tin',
  JO022: 'Dữ liệu / Phân tích / AI',
  JO023: 'Xây dựng / Kỹ thuật / Môi trường',
  JO024: 'Xây dựng / Kỹ thuật / Môi trường',
  JO025: 'Dữ liệu / Phân tích / AI',
  JO026: 'Nhân sự / Tuyển dụng',
};

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'CampusJob@123';
const SEED_TIME = new Date('2026-12-18T00:00:00.000Z');
const DATA_PATH = resolve(__dirname, '../../prisma/seed-data/CampusJob_Mock_Test_Data_Pack/campusjob_mock_data.json');

function text(row: Row, key: string, fallback = ''): string {
  const value = row[key];
  return typeof value === 'string' ? value : fallback;
}

function number(row: Row, key: string, fallback = 0): number {
  const value = row[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function flag(row: Row, key: string): boolean {
  return row[key] === true || row[key] === 'True' || row[key] === 'true';
}

function rows(dataset: Dataset, key: keyof Dataset): Row[] {
  const value = dataset[key];
  if (!Array.isArray(value)) throw new Error(`Mock data field "${key}" is missing or invalid.`);
  return value;
}

function stableId(kind: string, externalId: string): string {
  const hex = createHash('sha256').update(`campusjob-mock-v1:${kind}:${externalId}`).digest('hex').slice(0, 32).split('');
  hex[12] = '4';
  hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function parseDate(value: string): Date {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  // The pack stores deadlines as DD/MM/YYYY (e.g. 30/03/2027).
  if (match) return new Date(`${match[3]}-${match[2]}-${match[1]}T16:59:59.000Z`);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Unsupported mock date: ${value}`);
  return parsed;
}

function userRole(value: string): UserRole {
  if (value === 'ADMIN') return UserRole.ADMIN;
  if (value === 'EMPLOYER') return UserRole.EMPLOYER;
  if (value === 'STUDENT') return UserRole.STUDENT;
  if (value === 'MODERATOR') return UserRole.MODERATOR;
  throw new Error(`Unsupported account role in mock data: ${value}`);
}

function companyStatus(value: string): CompanyVerificationStatus {
  if (value === 'VERIFIED' || value === 'SUSPENDED') return CompanyVerificationStatus.VERIFIED;
  if (value === 'PENDING') return CompanyVerificationStatus.PENDING_REVIEW;
  if (value === 'REJECTED') return CompanyVerificationStatus.REJECTED;
  return CompanyVerificationStatus.UNVERIFIED;
}

function jobType(value: string): JobType {
  if (value === 'Internship') return JobType.INTERNSHIP;
  if (value === 'Part-time') return JobType.PART_TIME;
  if (value === 'Full-time') return JobType.FULL_TIME;
  throw new Error(`Unsupported employment type in mock data: ${value}`);
}

function jobStatus(value: string): JobStatus {
  if (value === 'PUBLISHED') return JobStatus.OPEN;
  if (value === 'PAUSED') return JobStatus.PAUSED;
  if (value === 'DRAFT') return JobStatus.PENDING_APPROVAL;
  if (value === 'CLOSED' || value === 'EXPIRED') return JobStatus.CLOSED;
  throw new Error(`Unsupported job status in mock data: ${value}`);
}

const WORK_MODE_LABELS: Record<string, string> = {
  Onsite: 'Làm việc tại văn phòng',
  Hybrid: 'Làm việc kết hợp',
  Remote: 'Làm việc từ xa',
};

function applicationStatus(value: string): ApplicationStatus {
  if (value === 'SUBMITTED') return ApplicationStatus.SUBMITTED;
  if (value === 'UNDER_REVIEW' || value === 'SHORTLISTED') return ApplicationStatus.REVIEWING;
  if (value === 'INTERVIEW_SCHEDULED') return ApplicationStatus.INTERVIEW_SCHEDULED;
  if (value === 'OFFERED') return ApplicationStatus.ACCEPTED;
  if (value === 'REJECTED') return ApplicationStatus.REJECTED;
  if (value === 'WITHDRAWN') return ApplicationStatus.WITHDRAWN;
  throw new Error(`Unsupported application status in mock data: ${value}`);
}

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function assertSafeTarget(): void {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error('DATABASE_URL is missing. Load the local .env first.');
  if (process.env.NODE_ENV !== 'development') {
    throw new Error(`Refusing to seed: NODE_ENV must be development (got ${process.env.NODE_ENV ?? 'unset'}).`);
  }
  if (process.env.CAMPUSJOB_DEMO_SEED !== 'YES') {
    throw new Error('Set CAMPUSJOB_DEMO_SEED=YES to explicitly allow this local demo seed.');
  }

  const url = new URL(rawUrl);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, '').split('/')[0] ?? '');
  const host = url.hostname.toLowerCase();
  if (!['localhost', '127.0.0.1', '::1'].includes(host) || databaseName !== 'campusjob') {
    throw new Error(`Refusing to seed ${host}/${databaseName}; only localhost database "campusjob" is allowed.`);
  }
}

function readDataset(): Dataset {
  const parsed = JSON.parse(readFileSync(DATA_PATH, 'utf8')) as Partial<Dataset>;
  for (const key of ['accounts', 'applications', 'branches', 'candidates', 'companies', 'cv_profiles', 'interviews', 'jobs'] as const) {
    if (!Array.isArray(parsed[key])) throw new Error(`Mock data pack is missing array "${key}".`);
  }
  return parsed as Dataset;
}

async function main(): Promise<void> {
  assertSafeTarget();
  const dataset = readDataset();
  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const accountIds = new Map<string, string>();
  const companyIds = new Map<string, string>();
  const branchIds = new Map<string, string>();
  const profileIds = new Map<string, string>();
  const cvIds = new Map<string, string>();
  const jobIds = new Map<string, string>();
  const applicationIds = new Map<string, string>();
  const accounts = rows(dataset, 'accounts');
  const companyRows = rows(dataset, 'companies');
  const branchRows = rows(dataset, 'branches');
  const candidateRows = rows(dataset, 'candidates');
  const cvRows = rows(dataset, 'cv_profiles');
  const jobRows = rows(dataset, 'jobs');
  const applicationRows = rows(dataset, 'applications');
  const interviewRows = rows(dataset, 'interviews');
  const companiesWithHeadquarters = new Set<string>();

  // Accounts are created first so every ownership and candidate reference is valid.
  for (const account of accounts) {
    const externalId = text(account, 'account_id');
    const email = text(account, 'email');
    const role = userRole(text(account, 'role'));
    const status = text(account, 'account_status') === 'SUSPENDED' ? UserStatus.SUSPENDED : UserStatus.ACTIVE;
    const user = await prisma.user.upsert({
      where: { email },
      update: {
        fullName: text(account, 'full_name'),
        role,
        status,
        passwordHash,
        emailVerifiedAt: SEED_TIME,
      },
      create: {
        id: stableId('account', externalId),
        email,
        fullName: text(account, 'full_name'),
        passwordHash,
        role,
        status,
        emailVerifiedAt: SEED_TIME,
        createdAt: SEED_TIME,
      },
    });
    accountIds.set(externalId, user.id);
  }

  // Import company profiles and review history. Suspended mock companies are
  // represented by an active CompanySuspension plus a suspended owner account.
  for (const source of companyRows) {
    const externalId = text(source, 'company_id');
    const displayName = text(source, 'display_name');
    const ownerId = accountIds.get(text(source, 'owner_account_id'));
    if (!ownerId) throw new Error(`Company ${externalId} references an unknown owner account.`);
    await prisma.user.update({ where: { id: ownerId }, data: { phone: text(source, 'contact_phone') || null } });
    const status = companyStatus(text(source, 'verification_status'));
    const existing = await prisma.company.findFirst({ where: { name: displayName } });
    const companyData = {
      name: displayName,
      legalName: text(source, 'legal_name'),
      website: text(source, 'website') || null,
      industry: text(source, 'industry'),
      companySize: text(source, 'company_size'),
      description: `${text(source, 'description')}\n\nPhúc lợi mẫu: ${text(source, 'employee_benefits')}`,
      email: text(source, 'contact_email'),
      phone: text(source, 'contact_phone'),
      address: text(source, 'head_office'),
      representativeName: text(accounts.find((row) => text(row, 'account_id') === text(source, 'owner_account_id')) ?? {}, 'full_name'),
      verificationStatus: status,
    };
    const company = existing
      ? await prisma.company.update({ where: { id: existing.id }, data: companyData })
      : await prisma.company.upsert({
          where: { taxId: `CJ-MOCK-${externalId}` },
          update: companyData,
          create: { id: stableId('company', externalId), taxId: `CJ-MOCK-${externalId}`, ...companyData, createdAt: SEED_TIME },
        });
    companyIds.set(externalId, company.id);

    const ownerAccount = accounts.find((row) => text(row, 'account_id') === text(source, 'owner_account_id'));
    await prisma.companyMember.upsert({
      where: { companyId_userId: { companyId: company.id, userId: ownerId } },
      update: { role: CompanyMemberRole.OWNER, status: text(ownerAccount ?? {}, 'account_status') === 'SUSPENDED' ? CompanyMemberStatus.SUSPENDED : CompanyMemberStatus.ACTIVE },
      create: { companyId: company.id, userId: ownerId, role: CompanyMemberRole.OWNER, status: text(ownerAccount ?? {}, 'account_status') === 'SUSPENDED' ? CompanyMemberStatus.SUSPENDED : CompanyMemberStatus.ACTIVE, joinedAt: SEED_TIME, createdAt: SEED_TIME },
    });

    const verificationId = stableId('company-verification', externalId);
    await prisma.companyVerification.upsert({
      where: { id: verificationId },
      update: { companyId: company.id, reviewerId: status === CompanyVerificationStatus.PENDING_REVIEW ? null : accountIds.get('ADM001') ?? null, status, reviewedAt: status === CompanyVerificationStatus.PENDING_REVIEW ? null : SEED_TIME },
      create: {
        id: verificationId,
        companyId: company.id,
        reviewerId: status === CompanyVerificationStatus.PENDING_REVIEW ? null : accountIds.get('ADM001') ?? null,
        status,
        submittedAt: SEED_TIME,
        reviewedAt: status === CompanyVerificationStatus.PENDING_REVIEW ? null : SEED_TIME,
        createdAt: SEED_TIME,
      },
    });
    if (text(source, 'verification_status') === 'SUSPENDED') {
      await prisma.companySuspension.upsert({
        where: { sanctionId: stableId('company-suspension', externalId) },
        update: { companyId: company.id, verificationId, previousVerificationStatus: CompanyVerificationStatus.VERIFIED, reason: 'Trạng thái đình chỉ trong bộ dữ liệu demo.' },
        create: {
          sanctionId: stableId('company-suspension', externalId),
          companyId: company.id,
          verificationId,
          previousVerificationStatus: CompanyVerificationStatus.VERIFIED,
          reason: 'Trạng thái đình chỉ trong bộ dữ liệu demo.',
          suspendedAt: SEED_TIME,
        },
      });
    }
  }

  for (const source of branchRows) {
    const externalId = text(source, 'branch_id');
    const companyId = companyIds.get(text(source, 'company_id'));
    if (!companyId) throw new Error(`Branch ${externalId} references an unknown company.`);
    const branchName = text(source, 'branch_name');
    const existing = await prisma.companyBranch.findFirst({ where: { companyId, branchName } });
    const isHeadquarter = !companiesWithHeadquarters.has(companyId);
    companiesWithHeadquarters.add(companyId);
    const branchData = {
      companyId,
      branchName,
      addressLine: text(source, 'address'),
      district: text(source, 'district') || null,
      city: text(source, 'city'),
      country: 'Vietnam',
      isHeadquarter,
    };
    const branch = existing
      ? await prisma.companyBranch.update({ where: { id: existing.id }, data: branchData })
      : await prisma.companyBranch.upsert({
          where: { id: stableId('branch', externalId) },
          update: branchData,
          create: { id: stableId('branch', externalId), ...branchData, createdAt: SEED_TIME },
        });
    branchIds.set(externalId, branch.id);
  }

  for (const source of candidateRows) {
    const accountId = accountIds.get(text(source, 'account_id'));
    if (!accountId) throw new Error(`Candidate ${text(source, 'candidate_id')} references an unknown account.`);
    await prisma.user.update({ where: { id: accountId }, data: { phone: text(source, 'phone') || null } });
    const existing = await prisma.studentProfile.findUnique({ where: { userId: accountId } });
    const profile = existing
      ? await prisma.studentProfile.update({
          where: { id: existing.id },
          data: {
            studentCode: text(source, 'candidate_id'),
            university: text(source, 'university'),
            major: text(source, 'major'),
            graduationYear: number(source, 'graduation_year') || null,
            bio: `${text(source, 'headline')}\n\n${text(source, 'summary')}\n\nThời gian sẵn sàng: ${text(source, 'availability')}`,
          },
        })
      : await prisma.studentProfile.create({
          data: {
            id: stableId('candidate', text(source, 'candidate_id')),
            userId: accountId,
            studentCode: text(source, 'candidate_id'),
            university: text(source, 'university'),
            major: text(source, 'major'),
            graduationYear: number(source, 'graduation_year') || null,
            bio: `${text(source, 'headline')}\n\n${text(source, 'summary')}\n\nThời gian sẵn sàng: ${text(source, 'availability')}`,
            createdAt: SEED_TIME,
          },
        });
    profileIds.set(text(source, 'candidate_id'), profile.id);

    const skills = Array.isArray(source.skills) ? source.skills.filter((value): value is string => typeof value === 'string') : [];
    for (const skillName of skills) {
      const normalizedName = skillName.trim().toLocaleLowerCase('vi');
      const skill = await prisma.skill.upsert({ where: { normalizedName }, update: { name: skillName }, create: { name: skillName, normalizedName, createdAt: SEED_TIME } });
      await prisma.studentSkill.upsert({
        where: { studentProfileId_skillId: { studentProfileId: profile.id, skillId: skill.id } },
        update: {},
        create: { studentProfileId: profile.id, skillId: skill.id, createdAt: SEED_TIME },
      });
    }
  }

  for (const source of cvRows) {
    const externalId = text(source, 'cv_id');
    const profileId = profileIds.get(text(source, 'candidate_id'));
    if (!profileId) throw new Error(`CV ${externalId} references an unknown candidate.`);
    const existingDefault = await prisma.cv.findFirst({ where: { studentProfileId: profileId, isDefault: true } });
    const data = {
      studentProfileId: profileId,
      title: text(source, 'title'),
      summary: text(source, 'professional_summary'),
      isDefault: flag(source, 'is_primary') && (!existingDefault || existingDefault.id === stableId('cv', externalId)),
      fileUrl: null,
      skills: Array.isArray(source.skills) ? source.skills.filter((value): value is string => typeof value === 'string') : [],
      educations: json(source.education ?? []),
      experiences: json(source.work_experience ?? []),
      projects: json(source.projects ?? []),
      certifications: json(source.certifications ?? []),
      languages: json(source.languages ?? []),
    };
    const cv = await prisma.cv.upsert({
      where: { id: stableId('cv', externalId) },
      update: data,
      create: { id: stableId('cv', externalId), ...data, createdAt: SEED_TIME },
    });
    cvIds.set(externalId, cv.id);
  }

  for (const source of jobRows) {
    const externalId = text(source, 'job_id');
    const companyId = companyIds.get(text(source, 'company_id'));
    const branchId = branchIds.get(text(source, 'branch_id'));
    if (!companyId || !branchId) throw new Error(`Job ${externalId} references an unknown company or branch.`);
    const existing = await prisma.jobPosting.findFirst({ where: { companyId, title: text(source, 'title') } });
    const requiredSkills = Array.isArray(source.required_skills) ? source.required_skills.filter((value): value is string => typeof value === 'string') : [];
    const preferredSkills = Array.isArray(source.preferred_skills) ? source.preferred_skills.filter((value): value is string => typeof value === 'string') : [];
    const baseDescription = [text(source, 'description'), `Trách nhiệm: ${text(source, 'responsibilities')}`, `Yêu cầu: ${text(source, 'requirements')}`, `Chuyên ngành ưu tiên: ${text(source, 'preferred_major')}`, `Kinh nghiệm: ${text(source, 'experience_level')}`, `Hình thức: ${text(source, 'work_mode')}`, `Địa điểm: ${text(source, 'location')}`].join('\n\n');
    const data = {
      companyId,
      branchId,
      title: text(source, 'title'),
      description: baseDescription,
      industry: JOB_INDUSTRIES[externalId] ?? text(companyRows.find((row) => text(row, 'company_id') === text(source, 'company_id')) ?? {}, 'industry'),
      type: jobType(text(source, 'employment_type')),
      skills: requiredSkills,
      preferredSkills,
      quantity: number(source, 'openings', 1),
      salary: `${number(source, 'salary_min_vnd').toLocaleString('vi-VN')} - ${number(source, 'salary_max_vnd').toLocaleString('vi-VN')} VND/${text(source, 'salary_period') === 'MONTH' ? 'tháng' : 'giờ'}${flag(source, 'salary_negotiable') ? ' (có thể thương lượng)' : ''}`,
      salaryMin: number(source, 'salary_min_vnd') ? new Prisma.Decimal(number(source, 'salary_min_vnd')) : null,
      salaryMax: number(source, 'salary_max_vnd') ? new Prisma.Decimal(number(source, 'salary_max_vnd')) : null,
      isSalaryNegotiable: flag(source, 'salary_negotiable'),
      schedule: WORK_MODE_LABELS[text(source, 'work_mode')] ?? text(source, 'work_mode'),
      benefits: text(source, 'benefits'),
      deadline: parseDate(text(source, 'deadline')),
      status: jobStatus(text(source, 'status')),
      hiddenByModeration: false,
      createdAt: text(source, 'published_at') ? new Date(text(source, 'published_at')) : SEED_TIME,
      updatedAt: SEED_TIME,
    };
    const job = existing
      ? await prisma.jobPosting.update({ where: { id: existing.id }, data })
      : await prisma.jobPosting.upsert({
          where: { id: stableId('job', externalId) },
          update: data,
          create: { id: stableId('job', externalId), ...data },
        });
    jobIds.set(externalId, job.id);
    if (text(source, 'status') === 'DRAFT') {
      const moderationId = stableId('job-moderation', externalId);
      await prisma.moderationItem.upsert({
        where: { targetType_targetId_round: { targetType: 'JOB', targetId: job.id, round: 1 } },
        update: { status: 'PENDING', submitterId: accountIds.get(text(companyRows.find((row) => text(row, 'company_id') === text(source, 'company_id')) ?? {}, 'owner_account_id')) ?? null, summary: 'Tin nháp trong dữ liệu demo, chờ kiểm duyệt.' },
        create: { id: moderationId, targetType: 'JOB', targetId: job.id, round: 1, status: 'PENDING', summary: 'Tin nháp trong dữ liệu demo, chờ kiểm duyệt.', submitterId: accountIds.get(text(companyRows.find((row) => text(row, 'company_id') === text(source, 'company_id')) ?? {}, 'owner_account_id')) ?? null, enqueuedAt: SEED_TIME, createdAt: SEED_TIME },
      });
    }
  }

  const outcomes = new Map<string, InterviewResult>();
  const declinedApplications = new Set(interviewRows
    .filter(row => text(row, 'candidate_response') === 'DECLINED')
    .map(row => text(row, 'application_id')));
  for (const source of applicationRows) {
    const externalId = text(source, 'application_id');
    const candidate = candidateRows.find((row) => text(row, 'candidate_id') === text(source, 'candidate_id'));
    const studentId = accountIds.get(text(candidate ?? {}, 'account_id'));
    const jobId = jobIds.get(text(source, 'job_id'));
    const cvId = cvIds.get(text(source, 'cv_id'));
    if (!studentId || !jobId || !cvId) throw new Error(`Application ${externalId} references an unknown candidate, job, or CV.`);
    const existing = await prisma.application.findUnique({ where: { studentId_jobId: { studentId, jobId } } });
    const cvSource = cvRows.find((row) => text(row, 'cv_id') === text(source, 'cv_id')) ?? {};
    const data = {
      studentId,
      jobId,
      cvId,
      cvSnapshot: json({
        title: text(cvSource, 'title'),
        summary: text(cvSource, 'professional_summary'),
        skills: cvSource.skills ?? [],
        educations: cvSource.education ?? [],
        experiences: cvSource.work_experience ?? [],
        projects: cvSource.projects ?? [],
        certifications: cvSource.certifications ?? [],
        languages: cvSource.languages ?? [],
        mockData: { sourceId: text(source, 'application_id'), sourceStatus: text(source, 'status'), candidateNote: text(source, 'candidate_note'), employerNote: text(source, 'employer_note'), snapshotNote: text(source, 'cv_snapshot_note') },
      }),
      coverLetter: text(source, 'cover_letter') || null,
      status: declinedApplications.has(externalId)
        ? ApplicationStatus.WITHDRAWN
        : applicationStatus(text(source, 'status')),
      rejectionReason: text(source, 'employer_note') || null,
      updatedAt: SEED_TIME,
    };
    const application = existing
      ? await prisma.application.update({ where: { id: existing.id }, data })
      : await prisma.application.upsert({ where: { id: stableId('application', externalId) }, update: data, create: { id: stableId('application', externalId), ...data, createdAt: parseDate(text(source, 'applied_at')) } });
    applicationIds.set(externalId, application.id);
    if (application.status === ApplicationStatus.ACCEPTED || application.status === ApplicationStatus.REJECTED) {
      outcomes.set(application.id, application.status);
    }
  }

  for (const source of interviewRows) {
    const externalId = text(source, 'interview_id');
    const applicationId = applicationIds.get(text(source, 'application_id'));
    if (!applicationId) throw new Error(`Interview ${externalId} references an unknown application.`);
    const result = text(source, 'status') === 'COMPLETED' ? outcomes.get(applicationId) ?? null : null;
    const scheduledAt = new Date(text(source, 'scheduled_at'));
    const response = text(source, 'candidate_response');
    const interviewers = Array.isArray(source.interviewers) ? source.interviewers.join(', ') : '';
    const description = response === 'DECLINED' ? 'Ứng viên đã từ chối lời mời phỏng vấn.'
      : result ? 'Phỏng vấn đã hoàn tất.' : text(source, 'notes');
    const notes = [description, `Người phỏng vấn: ${interviewers}.`, `Thời lượng: ${number(source, 'duration_minutes')} phút.`].filter(Boolean).join('\n');
    const existing = await prisma.interview.findFirst({ where: { applicationId, scheduledAt } });
    const data = {
      applicationId,
      scheduledAt,
      mode: text(source, 'interview_type') === 'ONLINE' ? InterviewMode.ONLINE : InterviewMode.ONSITE,
      locationOrLink: text(source, 'location_or_link'),
      message: notes,
      confirmedAt: response === 'CONFIRMED' || response === 'ATTENDED' ? SEED_TIME : null,
      result,
      resultAt: result ? new Date(scheduledAt.getTime() + number(source, 'duration_minutes') * 60_000) : null,
      updatedAt: SEED_TIME,
    };
    if (existing) await prisma.interview.update({ where: { id: existing.id }, data });
    else await prisma.interview.upsert({ where: { id: stableId('interview', externalId) }, update: data, create: { id: stableId('interview', externalId), ...data, createdAt: SEED_TIME } });
  }

  console.log(`Mock test pack v1.0.0 seeded from ${DATA_PATH}`);
  console.log(`Accounts: ${accounts.length} (1 admin, 1 moderator, 10 employers, 12 students); companies: ${companyRows.length}; branches: ${branchRows.length}; jobs: ${jobRows.length}; CVs: ${cvRows.length}; applications: ${applicationRows.length}; interviews: ${interviewRows.length}.`);
  console.log(`Shared local demo password: ${DEMO_PASSWORD}`);
  console.log('External statuses unsupported by the current schema are mapped to the closest supported enum and retained in the source fixtures. No schema or runtime feature is modified by this seed.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
