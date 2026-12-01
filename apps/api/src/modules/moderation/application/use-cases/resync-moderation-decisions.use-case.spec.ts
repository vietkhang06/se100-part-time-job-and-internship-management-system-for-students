import { ModerationDecisionType as D, ModerationStatus as S, ModerationTargetType as T } from '@campusjob/contracts';
import { ResyncModerationDecisionsUseCase } from './resync-moderation-decisions.use-case';
import { ModerationTargetHandlerRegistry } from '../ports/moderation-target-handler.port';
import { ModerationDecisionEntity, ModerationItemEntity } from '../../domain/entities/moderation-item.entity';
import { IModerationRepository } from '../../domain/repositories/moderation.repository.interface';

const pair = (type: T) => ({
  item: new ModerationItemEntity({
    maMucKiemDuyet: 'i1', loaiDoiTuong: type, maDoiTuong: 't1', vongDuyet: 1, trangThai: S.APPROVED, tomTat: null,
    maNguoiGui: null, maNguoiPhuTrach: null, thoiDiemPhanCong: null, thoiDiemXepHang: new Date(), thoiDiemQuyetDinh: new Date(),
  }),
  ketQua: new ModerationDecisionEntity({
    maLuotDuyet: 'd1', maMucKiemDuyet: 'i1', ketQua: D.APPROVE, lyDo: null, hanhDongDeXuat: null, maNguoiDuyet: 'm',
    thoiDiemDongBoDoiTuong: null, loiDongBoDoiTuong: 'NO_HANDLER_REGISTERED', thoiDiem: new Date(),
  }),
});

describe('ResyncModerationDecisionsUseCase', () => {
  it('applies unsynced decisions once a handler exists', async () => {
    const repo: jest.Mocked<IModerationRepository> = {
      enqueue: jest.fn(), findById: jest.fn(), list: jest.fn(), claim: jest.fn(), decide: jest.fn(),
      findUnsyncedDecisions: jest.fn().mockResolvedValue([pair(T.JOB)]),
      markDecisionSynced: jest.fn(),
      markDecisionSyncFailed: jest.fn(),
    };
    const registry = new ModerationTargetHandlerRegistry();
    const handler = { applyDecision: jest.fn().mockResolvedValue(undefined) };
    registry.register(T.JOB, handler);

    const tomTat = await new ResyncModerationDecisionsUseCase(repo, registry).execute();
    expect(tomTat).toEqual({ picked: 1, synced: 1, failed: 0 });
    expect(repo.markDecisionSynced).toHaveBeenCalledWith('d1', expect.any(Date));
  });

  it('keeps failing decisions unsynced when handler is still missing', async () => {
    const repo: jest.Mocked<IModerationRepository> = {
      enqueue: jest.fn(), findById: jest.fn(), list: jest.fn(), claim: jest.fn(), decide: jest.fn(),
      findUnsyncedDecisions: jest.fn().mockResolvedValue([pair(T.JOB)]),
      markDecisionSynced: jest.fn(),
      markDecisionSyncFailed: jest.fn(),
    };
    const tomTat = await new ResyncModerationDecisionsUseCase(repo, new ModerationTargetHandlerRegistry()).execute();
    expect(tomTat).toEqual({ picked: 1, synced: 0, failed: 1 });
    expect(repo.markDecisionSynced).not.toHaveBeenCalled();
  });
});
