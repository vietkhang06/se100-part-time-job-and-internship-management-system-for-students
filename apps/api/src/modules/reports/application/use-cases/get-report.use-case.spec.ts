import { NotFoundException } from '@nestjs/common';
import { ViolationReason, ViolationReportStatus, ViolationTargetType } from '@campusjob/contracts';
import { GetReportUseCase } from './get-report.use-case';
import { ViolationReportEntity } from '../../domain/entities/violation-report.entity';
import { IViolationReportRepository } from '../../domain/repositories/violation-report.repository.interface';

const report = new ViolationReportEntity({
  maBaoCao: 'r1', maNguoiBaoCao: 'u1', loaiDoiTuong: ViolationTargetType.JOB, maDoiTuong: 'j1', tenDoiTuong: 'Job',
  loaiViPham: ViolationReason.SPAM, noiDung: 'x'.repeat(30), trangThai: ViolationReportStatus.SUBMITTED,
  minhChung: [{ maMinhChung: 'e1', loaiMinhChung: 'URL', duongDanThamChieu: 'https://a.b/c', ghiChu: null }], thoiDiemKiemDuyet: null, thoiDiemXuLy: null, thoiDiemGui: new Date(),
});

describe('GetReportUseCase', () => {
  const repo: jest.Mocked<IViolationReportRepository> = {
    create: jest.fn(), findById: jest.fn(), listByReporter: jest.fn(), listByStatus: jest.fn(),
    markUnderReview: jest.fn(), markResolved: jest.fn(), applyModerationOutcome: jest.fn(), listViolationReportIds: jest.fn(),
  };
  const useCase = new GetReportUseCase(repo);

  it('lets the reporter see their own report', async () => {
    repo.findById.mockResolvedValue(report);
    const dto = await useCase.forReporter('r1', 'u1');
    expect(dto.soMinhChung).toBe(1);
  });

  it('hides other people\'s reports behind 404', async () => {
    repo.findById.mockResolvedValue(report);
    await expect(useCase.forReporter('r1', 'other')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('gives reviewers the reporter id', async () => {
    repo.findById.mockResolvedValue(report);
    expect((await useCase.forReview('r1')).maNguoiBaoCao).toBe('u1');
  });
});
