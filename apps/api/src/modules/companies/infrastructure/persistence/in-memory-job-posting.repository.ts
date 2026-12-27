import { ConflictException, Injectable } from '@nestjs/common';
import { JobStatus } from '@campusjob/contracts';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';
import {
  CreateJobPostingData,
  IJobPostingRepository,
  JobPostingUpdateGuard,
  PublicJobWithDetails,
  SearchPublicJobsOptions,
  UpdateJobPostingData,
} from '../../domain/repositories/job-posting.repository.interface';
import { IJobBranchUsageChecker } from '../../domain/ports/job-branch-usage-checker.port';

@Injectable()
export class InMemoryJobPostingRepository
  implements IJobPostingRepository, IJobBranchUsageChecker
{
  private jobs: Map<string, JobPostingEntity> = new Map();
  private idCounter = 1;

  async create(data: CreateJobPostingData): Promise<JobPostingEntity> {
    const id = `job-${this.idCounter++}`;
    const entity = new JobPostingEntity({
      id,
      companyId: data.companyId,
      branchId: data.branchId,
      title: data.title,
      description: data.description,
      industry: data.industry,
      type: data.type,
      skills: data.skills,
        preferredSkills: data.preferredSkills,
      quantity: data.quantity,
      salary: data.salary,
      salaryMin: data.salaryMin,
      salaryMax: data.salaryMax,
      isSalaryNegotiable: data.isSalaryNegotiable,
      schedule: data.schedule,
      benefits: data.benefits,
      deadline: data.deadline,
      status: data.status ?? JobStatus.PENDING_APPROVAL,
      rejectionReason: data.rejectionReason ?? null,
      rejectedAt: data.rejectedAt ?? null,
      hiddenByModeration: data.hiddenByModeration ?? false,
      viewCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    this.jobs.set(id, entity);
    return entity;
  }

  async findById(id: string): Promise<JobPostingEntity | null> {
    const job = this.jobs.get(id);
    return job ? new JobPostingEntity(job) : null;
  }

  async findByCompanyId(
    companyId: string,
    options?: { status?: JobStatus; page?: number; limit?: number },
  ): Promise<{ jobs: JobPostingEntity[]; total: number }> {
    let matched = Array.from(this.jobs.values()).filter(
      (j) => j.companyId === companyId,
    );

    if (options?.status) {
      matched = matched.filter((j) => j.status === options.status);
    }

    matched.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const total = matched.length;
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 20;
    const skip = (page - 1) * limit;
    const paged = matched.slice(skip, skip + limit);

    return {
      jobs: paged.map((j) => new JobPostingEntity(j)),
      total,
    };
  }

  async update(
    id: string,
    data: UpdateJobPostingData,
    guard?: JobPostingUpdateGuard,
  ): Promise<JobPostingEntity> {
    const existing = this.jobs.get(id);
    if (guard && (
      !existing ||
      existing.status !== guard.status ||
      (guard.contentVersion && existing.updatedAt.getTime() !== guard.contentVersion.getTime()) ||
      (guard.deadlineAtOrBefore && !existing.isExpired(guard.deadlineAtOrBefore))
    )) {
      throw new ConflictException('Tin vừa thay đổi trạng thái hoặc nội dung. Vui lòng tải lại trang.');
    }
    if (!existing) {
      throw new Error(`JobPosting ${id} not found`);
    }

    const updated = new JobPostingEntity({
      id: existing.id,
      companyId: existing.companyId,
      branchId: data.branchId ?? existing.branchId,
      title: data.title ?? existing.title,
      description: data.description ?? existing.description,
      industry: data.industry ?? existing.industry,
      type: data.type ?? existing.type,
      skills: data.skills ?? existing.skills,
      preferredSkills: data.preferredSkills ?? existing.preferredSkills,
      quantity: data.quantity ?? existing.quantity,
      salary: data.salary !== undefined ? data.salary : existing.salary,
      salaryMin: data.salaryMin !== undefined ? data.salaryMin : existing.salaryMin,
      salaryMax: data.salaryMax !== undefined ? data.salaryMax : existing.salaryMax,
      isSalaryNegotiable: data.isSalaryNegotiable !== undefined ? data.isSalaryNegotiable : existing.isSalaryNegotiable,
      schedule: data.schedule !== undefined ? data.schedule : existing.schedule,
      benefits: data.benefits !== undefined ? data.benefits : existing.benefits,
      deadline: data.deadline ?? existing.deadline,
      status: data.status ?? existing.status,
      rejectionReason: data.rejectionReason !== undefined ? data.rejectionReason : existing.rejectionReason,
      rejectedAt: data.rejectedAt !== undefined ? data.rejectedAt : existing.rejectedAt,
      hiddenByModeration: data.hiddenByModeration !== undefined ? data.hiddenByModeration : existing.hiddenByModeration,
      viewCount: existing.viewCount,
      createdAt: existing.createdAt,
      updatedAt: new Date(),
    });

    this.jobs.set(id, updated);
    return updated;
  }

  async countByBranchId(branchId: string): Promise<number> {
    return Array.from(this.jobs.values()).filter((j) => j.branchId === branchId).length;
  }

  // IJobBranchUsageChecker implementation
  async isBranchInUse(branchId: string): Promise<boolean> {
    const count = await this.countByBranchId(branchId);
    return count > 0;
  }

  async assertBranchBelongsToCompany(branchId: string, companyId: string): Promise<void> {
    // Verified by repository / use case
  }

  async searchPublic(
    options: SearchPublicJobsOptions,
  ): Promise<{ jobs: PublicJobWithDetails[]; total: number }> {
    const now = new Date();
    let matched = Array.from(this.jobs.values()).filter((j) => {
      if (j.status !== JobStatus.OPEN) return false;
      if (j.deadline.getTime() <= now.getTime()) return false;
      if (j.hiddenByModeration) return false;
      if (options.keyword) {
        const kw = options.keyword.trim().toLocaleLowerCase();
        const normalized = kw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const matchType = (normalized.includes('part time') || normalized.includes('ban thoi gian'))
          ? j.type === 'PART_TIME'
          : (normalized.includes('intern') || normalized.includes('thuc tap'))
            ? j.type === 'INTERNSHIP'
            : (normalized.includes('full time') || normalized.includes('toan thoi gian'))
              ? j.type === 'FULL_TIME'
              : false;
        const searchable = [j.title, j.description, j.industry, j.schedule ?? '', ...j.skills];
        if (!matchType && !searchable.some((value) => value.toLocaleLowerCase().includes(kw))) return false;
      }
      if (options.industry && j.industry.toLowerCase() !== options.industry.toLowerCase()) {
        return false;
      }
      if (options.type && j.type !== options.type) {
        return false;
      }
      if (options.schedule) {
        if (!j.schedule || !j.schedule.toLowerCase().includes(options.schedule.toLowerCase())) {
          return false;
        }
      }
      if (options.salaryMin !== undefined) {
        if (!j.isSalaryNegotiable) {
          if (j.salaryMax !== null && j.salaryMax < options.salaryMin) return false;
          if (j.salaryMin !== null && j.salaryMin < options.salaryMin && j.salaryMax === null) return false;
        }
      }
      if (options.salaryMax !== undefined) {
        if (!j.isSalaryNegotiable) {
          if (j.salaryMin !== null && j.salaryMin > options.salaryMax) return false;
        }
      }
      return true;
    });

    matched.sort((a, b) => {
      const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
      if (timeDiff !== 0) return timeDiff;
      return b.id.localeCompare(a.id);
    });

    const total = matched.length;
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(Math.max(1, options.limit ?? 10), 50);
    const skip = (page - 1) * limit;
    const paged = matched.slice(skip, skip + limit);

    return {
      jobs: paged.map((j) => ({
        job: new JobPostingEntity(j),
        companyName: 'Test Company',
        companyLogoUrl: null,
        branchCity: 'Ho Chi Minh',
        branchName: 'Headquarter',
      })),
      total,
    };
  }

  withPublicJob<T>(id: string, action: () => T): T | null {
    const job = this.jobs.get(id);
    if (!job || job.status !== JobStatus.OPEN || job.hiddenByModeration || job.deadline.getTime() <= Date.now()) {
      return null;
    }
    return action();
  }

  async findPublicById(id: string, viewerKey?: string): Promise<PublicJobWithDetails | null> {
    const job = this.jobs.get(id);
    if (!job) return null;

    const now = new Date();
    if (job.deadline.getTime() <= now.getTime()) {
      if (job.status !== JobStatus.CLOSED) {
        await this.update(job.id, { status: JobStatus.CLOSED });
      }
      return null;
    }

    if (job.status !== JobStatus.OPEN || job.hiddenByModeration) {
      return null;
    }

    if (viewerKey) this.recordView(job.id, viewerKey);
    return {
      job: new JobPostingEntity(job),
      companyName: 'Test Company',
      companyLogoUrl: null,
      branchCity: 'Ho Chi Minh',
      branchName: 'Headquarter',
    };
  }

  private views: Set<string> = new Set();

  async recordPublicView(jobId: string, viewerKey: string): Promise<boolean> {
    return this.recordView(jobId, viewerKey);
  }

  private recordView(jobId: string, viewerKey: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job || job.status !== JobStatus.OPEN || job.hiddenByModeration || job.deadline.getTime() <= Date.now()) {
      throw new Error('Job posting is not publicly available');
    }
    const today = new Date().toISOString().slice(0, 10);
    const logKey = `${jobId}:${viewerKey}:${today}`;
    if (this.views.has(logKey)) {
      return false;
    }
    this.views.add(logKey);
    (job as any).viewCount = (job.viewCount || 0) + 1;
    return true;
  }

  async closeExpiredJobs(now: Date = new Date()): Promise<number> {
    let count = 0;
    for (const job of this.jobs.values()) {
      if (job.status !== JobStatus.CLOSED && job.deadline.getTime() < now.getTime()) {
        (job as any).status = JobStatus.CLOSED;
        count++;
      }
    }
    return count;
  }

  async findExpiringJobs(
    now: Date,
    withinDays: number,
  ): Promise<JobPostingEntity[]> {
    const threshold = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000);
    const expiring: JobPostingEntity[] = [];
    for (const job of this.jobs.values()) {
      if (
        job.status === JobStatus.OPEN &&
        job.deadline.getTime() > now.getTime() &&
        job.deadline.getTime() <= threshold.getTime()
      ) {
        expiring.push(new JobPostingEntity(job));
      }
    }
    return expiring;
  }

  async getAdminJobMetrics(): Promise<{
    totalJobs: number;
    totalViews: number;
    totalSaves: number;
    jobs: {
      jobId: string;
      title: string;
      companyId: string;
      companyName: string;
      status: JobStatus;
      viewCount: number;
      saveCount: number;
    }[];
  }> {
    const all = Array.from(this.jobs.values());
    const totalJobs = all.length;
    const totalViews = all.reduce((sum, j) => sum + (j.viewCount || 0), 0);
    const jobs = all.map((j) => ({
      jobId: j.id,
      title: j.title,
      companyId: j.companyId,
      companyName: 'Test Company',
      status: j.status,
      viewCount: j.viewCount || 0,
      saveCount: 0,
    }));
    return {
      totalJobs,
      totalViews,
      totalSaves: 0,
      jobs,
    };
  }

  async getSingleJobMetrics(
    jobId: string,
  ): Promise<{
    jobId: string;
    title: string;
    companyId: string;
    companyName: string;
    status: JobStatus;
    viewCount: number;
    saveCount: number;
  } | null> {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    return {
      jobId: job.id,
      title: job.title,
      companyId: job.companyId,
      companyName: 'Test Company',
      status: job.status,
      viewCount: job.viewCount || 0,
      saveCount: 0,
    };
  }

  // Test helpers
  clear(): void {
    this.jobs.clear();
    this.idCounter = 1;
  }

  seed(entity: JobPostingEntity): void {
    this.jobs.set(entity.id, entity);
  }
}
