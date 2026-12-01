import { NotFoundException } from '@nestjs/common';
import { JobStatus, JobType } from '@campusjob/contracts';
import { GetAdminJobMetricsUseCase } from './get-admin-job-metrics.use-case';
import { InMemoryJobPostingRepository } from '../../infrastructure/persistence/in-memory-job-posting.repository';
import { JobPostingEntity } from '../../domain/entities/job-posting.entity';

describe('GetAdminJobMetricsUseCase (S6-M03-01)', () => {
  let jobRepo: InMemoryJobPostingRepository;
  let useCase: GetAdminJobMetricsUseCase;

  let job1: JobPostingEntity;
  let job2: JobPostingEntity;

  beforeEach(async () => {
    jobRepo = new InMemoryJobPostingRepository();
    useCase = new GetAdminJobMetricsUseCase(jobRepo);

    job1 = await jobRepo.create({
      maDoanhNghiep: 'comp-1',
      maChiNhanh: 'branch-1',
      tieuDe: 'Dev 1',
      moTa: 'Desc 1',
      nganhNghe: 'IT',
      loaiCongViec: JobType.FULL_TIME,
      kyNangYeuCau: ['JS'],
      soLuongTuyen: 1,
      luongThoaThuan: true,
      hanNop: new Date(Date.now() + 86400000),
      trangThai: JobStatus.OPEN,
    });

    job2 = await jobRepo.create({
      maDoanhNghiep: 'comp-2',
      maChiNhanh: 'branch-2',
      tieuDe: 'Dev 2',
      moTa: 'Desc 2',
      nganhNghe: 'IT',
      loaiCongViec: JobType.PART_TIME,
      kyNangYeuCau: ['TS'],
      soLuongTuyen: 2,
      luongThoaThuan: true,
      hanNop: new Date(Date.now() + 86400000),
      trangThai: JobStatus.CLOSED,
    });

    // Record some views
    await jobRepo.recordPublicView(job1.maTin, 'user:1');
    await jobRepo.recordPublicView(job1.maTin, 'anon:hash1');
  });

  it('trả về toàn bộ số liệu tổng hợp của hệ thống qua executeAggregate()', async () => {
    const res = await useCase.executeAggregate();

    expect(res.totalJobs).toBe(2);
    expect(res.totalViews).toBe(2);
    expect(res.totalSaves).toBe(0);
    expect(res.jobs).toHaveLength(2);

    const job1Metrics = res.jobs.find((j: any) => j.maTin === job1.maTin);
    expect(job1Metrics?.soLuotXem).toBe(2);
  });

  it('trả về số liệu chi tiết của 1 tin qua executeSingle() khi truyền jobId hợp lệ', async () => {
    const res = await useCase.executeSingle(job1.maTin);

    expect(res.maTin).toBe(job1.maTin);
    expect(res.soLuotXem).toBe(2);
    expect(res.soLuotLuu).toBe(0);
  });

  it('ném NotFoundException khi truyền jobId không tồn tại', async () => {
    await expect(useCase.executeSingle('non-existent-id')).rejects.toThrow(
      NotFoundException,
    );
  });
});
