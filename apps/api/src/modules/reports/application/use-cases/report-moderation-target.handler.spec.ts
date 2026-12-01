import {
  ModerationDecisionType as D,
  ModerationStatus as S,
  ModerationTargetType as T,
  ViolationReportStatus,
} from '@campusjob/contracts';
import { ReportModerationTargetHandler } from './report-moderation-target.handler';
import { IViolationReportRepository } from '../../domain/repositories/violation-report.repository.interface';

const ctx = (ketQua: D) => ({
  maMucKiemDuyet: 'i1', maLuotDuyet: 'd1', loaiDoiTuong: T.REPORT, maDoiTuong: 'r1', ketQua: ketQua,
  trangThaiMoi: S.SUBSTANTIATED, lyDo: 'x', hanhDongDeXuat: null, maNguoiDuyet: 'mod1',
});

describe('ReportModerationTargetHandler', () => {
  let repo: jest.Mocked<IViolationReportRepository>;
  let handler: ReportModerationTargetHandler;

  beforeEach(() => {
    repo = {
      create: jest.fn(), findById: jest.fn(), listByReporter: jest.fn(), listByStatus: jest.fn(),
      markUnderReview: jest.fn(), markResolved: jest.fn(), applyModerationOutcome: jest.fn().mockResolvedValue(true), listViolationReportIds: jest.fn(),
    };
    handler = new ReportModerationTargetHandler(repo);
  });

  it('marks the report substantiated or dismissed', async () => {
    await handler.applyDecision(ctx(D.SUBSTANTIATE));
    expect(repo.applyModerationOutcome).toHaveBeenCalledWith('r1', ViolationReportStatus.SUBSTANTIATED, expect.any(Date));
    await handler.applyDecision(ctx(D.DISMISS));
    expect(repo.applyModerationOutcome).toHaveBeenCalledWith('r1', ViolationReportStatus.DISMISSED, expect.any(Date));
  });

  it('throws for unsupported decisions and for missing reports', async () => {
    await expect(handler.applyDecision(ctx(D.APPROVE))).rejects.toThrow();
    repo.applyModerationOutcome.mockResolvedValue(false);
    await expect(handler.applyDecision(ctx(D.DISMISS))).rejects.toThrow('not found');
  });
});
