import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  FileAssetStatus,
  ModerationTargetType,
  NotificationEventType,
  UserRole,
  ViolationReason,
  ViolationReportStatus,
  ViolationTargetType,
} from '@campusjob/contracts';
import { CreateViolationReportUseCase } from './create-violation-report.use-case';
import { GetReportUseCase } from './get-report.use-case';
import { ReportTargetResolverRegistry } from '../ports/report-target-resolver.port';
import { ViolationReportEntity } from '../../domain/entities/violation-report.entity';
import { IViolationReportRepository } from '../../domain/repositories/violation-report.repository.interface';
import { IModerationQueue } from '../../../moderation/application/ports/moderation-queue.port';
import { INotificationPublisher } from '../../../notifications/application/ports/notification-publisher.port';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { IStorageService } from '../../../../shared/storage/storage.interface';

describe('S6-M05-01: Report Target Resolvers and Evidence Protection', () => {
  let repo: jest.Mocked<IViolationReportRepository>;
  let resolvers: ReportTargetResolverRegistry;
  let queue: jest.Mocked<IModerationQueue>;
  let notifications: jest.Mocked<INotificationPublisher>;
  let fileAssetService: jest.Mocked<FileAssetService>;
  let storageService: jest.Mocked<IStorageService>;
  let createUseCase: CreateViolationReportUseCase;
  let getUseCase: GetReportUseCase;

  const studentReporter = { id: 'student-reporter-1', role: UserRole.STUDENT };
  const employerReporter = { id: 'employer-reporter-1', role: UserRole.EMPLOYER };
  const bystander = { id: 'bystander-user-99', role: UserRole.STUDENT };
  const moderator = { id: 'moderator-1', role: UserRole.MODERATOR };
  const admin = { id: 'admin-1', role: UserRole.ADMIN };

  const createMockReportEntity = (overrides: Partial<ConstructorParameters<typeof ViolationReportEntity>[0]> = {}) =>
    new ViolationReportEntity({
      id: 'rep-001',
      reporterId: 'student-reporter-1',
      targetType: ViolationTargetType.COMPANY,
      targetId: 'comp-100',
      targetLabel: 'Công ty Công nghệ X',
      reason: ViolationReason.FRAUD,
      description: 'Doanh nghiệp yêu cầu đặt cọc tiền trái phép trước khi nhận việc.',
      status: ViolationReportStatus.SUBMITTED,
      evidence: [
        {
          id: 'evi-file-1',
          kind: 'FILE',
          url: null,
          storageKey: 'evidence/rep-001/screenshot.png',
          fileName: 'screenshot.png',
          note: 'Biên lai chuyển khoản đặt cọc',
        },
        {
          id: 'evi-url-2',
          kind: 'URL',
          url: 'https://example.com/proof.pdf',
          storageKey: null,
          fileName: null,
          note: 'Liên kết bằng chứng bài đăng',
        },
      ],
      moderatedAt: null,
      resolvedAt: null,
      createdAt: new Date(),
      ...overrides,
    });

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      findById: jest.fn(),
      listByReporter: jest.fn(),
      listByStatus: jest.fn(),
      markUnderReview: jest.fn(),
      markResolved: jest.fn(),
      applyModerationOutcome: jest.fn(),
      listViolationReportIds: jest.fn(),
    };

    resolvers = new ReportTargetResolverRegistry();

    queue = {
      enqueue: jest.fn().mockResolvedValue({ itemId: 'mod-item-1', round: 1, outcome: 'CREATED' }),
    };

    notifications = {
      publish: jest.fn().mockResolvedValue({ outcome: 'CREATED' }),
      publishMany: jest.fn(),
    };

    fileAssetService = {
      verifyOwnership: jest.fn(),
      storeFileAsset: jest.fn(),
      deleteFileAsset: jest.fn(),
      getFile: jest.fn(),
      retryPendingDeletions: jest.fn(),
      cleanupAbandonedUploads: jest.fn(),
    } as unknown as jest.Mocked<FileAssetService>;

    storageService = {
      read: jest.fn(),
      store: jest.fn(),
      delete: jest.fn(),
      exists: jest.fn(),
      getStorageRoot: jest.fn().mockReturnValue('/storage/root'),
    };

    createUseCase = new CreateViolationReportUseCase(
      repo,
      resolvers,
      queue,
      notifications,
      fileAssetService,
    );

    getUseCase = new GetReportUseCase(repo, storageService);
  });

  // =====================================================================================
  describe('Tiêu chí 1 & 4: Resolver và kiểm tra target tồn tại', () => {
    it('từ chối 503 khi chưa đăng ký resolver cho loại đối tượng (tiêu chí 4: resolver chỉ đăng ký khi adapter sẵn sàng)', async () => {
      // resolvers chưa đăng ký COMPANY
      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
        }),
      ).rejects.toThrow(ServiceUnavailableException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 404 khi đối tượng COMPANY không tồn tại (tiêu chí 1: target không tồn tại bị từ chối)', async () => {
      resolvers.register(ViolationTargetType.COMPANY, {
        resolve: jest.fn().mockResolvedValue(null),
      });

      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 404 khi đối tượng JOB không tồn tại (tiêu chí 1: target không tồn tại bị từ chối)', async () => {
      resolvers.register(ViolationTargetType.JOB, {
        resolve: jest.fn().mockResolvedValue(null),
      });

      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.JOB,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.SPAM,
          description: 'Tin tuyển dụng spam lừa đảo sinh viên làm thêm',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 404 khi đối tượng REVIEW không tồn tại (tiêu chí 1: target không tồn tại bị từ chối)', async () => {
      resolvers.register(ViolationTargetType.REVIEW, {
        resolve: jest.fn().mockResolvedValue(null),
      });

      await expect(
        createUseCase.execute(employerReporter, {
          targetType: ViolationTargetType.REVIEW,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.INAPPROPRIATE_CONTENT,
          description: 'Đánh giá có ngôn từ bôi nhọ sai sự thật',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 400 khi người báo cáo tự báo cáo chính mình', async () => {
      resolvers.register(ViolationTargetType.COMPANY, {
        resolve: jest.fn().mockResolvedValue({
          ownerUserId: studentReporter.id,
          label: 'Công ty ABC',
        }),
      });

      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('từ chối 400 khi vai trò không được phép báo cáo đối tượng đó', async () => {
      // Student không được phép báo cáo Student
      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.STUDENT,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.HARASSMENT,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =====================================================================================
  describe('Tiêu chí 2: Kiểm tra quyền sở hữu và MIME/size của minh chứng (evidence)', () => {
    beforeEach(() => {
      resolvers.register(ViolationTargetType.COMPANY, {
        resolve: jest.fn().mockResolvedValue({ ownerUserId: 'company-owner-1', label: 'Công ty ABC' }),
      });
    });

    it('chấp nhận minh chứng FILE hợp lệ khi người báo cáo là chủ sở hữu tệp', async () => {
      fileAssetService.verifyOwnership.mockResolvedValue({
        id: 'fa-valid-1',
        ownerUserId: studentReporter.id,
        originalName: 'evidence.png',
        mimeType: 'image/png',
        sizeBytes: 1024 * 500, // 500KB
        checksumSha256: 'sha256-hash',
        storageKey: 'evidence/student-reporter-1/evidence.png',
        status: FileAssetStatus.PERMANENT,
        uploadedAt: new Date(),
        updatedAt: new Date(),
      });

      repo.create.mockResolvedValue({
        report: createMockReportEntity(),
        duplicate: false,
      });

      const res = await createUseCase.execute(studentReporter, {
        targetType: ViolationTargetType.COMPANY,
        targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
        reason: ViolationReason.FRAUD,
        description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
        evidence: [
          {
            fileAssetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
            note: 'Biên lai giao dịch',
          },
        ],
      });

      expect(fileAssetService.verifyOwnership).toHaveBeenCalledWith(
        '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
        studentReporter.id,
      );
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          evidence: [
            expect.objectContaining({
              kind: 'FILE',
              storageKey: 'evidence/student-reporter-1/evidence.png',
              fileName: 'evidence.png',
              note: 'Biên lai giao dịch',
            }),
          ],
        }),
      );
      expect(res.id).toBe('rep-001');
    });

    it('từ chối 403 khi người báo cáo cố tình liên kết FileAsset của người khác (bảo vệ minh chứng riêng tư)', async () => {
      fileAssetService.verifyOwnership.mockRejectedValue(
        new ForbiddenException({
          statusCode: 403,
          message: 'Bạn không có quyền sử dụng hoặc liên kết tệp tài liệu này.',
          code: 'FILE_ASSET_FORBIDDEN',
        }),
      );

      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
          evidence: [
            {
              fileAssetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
            },
          ],
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 400 khi định dạng MIME của tệp minh chứng không hợp lệ (ví dụ: file thực thi)', async () => {
      fileAssetService.verifyOwnership.mockResolvedValue({
        id: 'fa-invalid-mime',
        ownerUserId: studentReporter.id,
        originalName: 'script.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
        checksumSha256: 'sha256-hash',
        storageKey: 'evidence/script.exe',
        status: FileAssetStatus.PERMANENT,
        uploadedAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
          evidence: [
            {
              fileAssetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 400 khi kích thước tệp minh chứng vượt quá giới hạn 10MB', async () => {
      fileAssetService.verifyOwnership.mockResolvedValue({
        id: 'fa-too-large',
        ownerUserId: studentReporter.id,
        originalName: 'large-recording.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 15 * 1024 * 1024, // 15MB > 10MB
        checksumSha256: 'sha256-hash',
        storageKey: 'evidence/large.pdf',
        status: FileAssetStatus.PERMANENT,
        uploadedAt: new Date(),
        updatedAt: new Date(),
      });

      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
          evidence: [
            {
              fileAssetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 400 khi URL minh chứng trỏ đến phần mở rộng nguy hiểm (.exe, .bat)', async () => {
      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
          evidence: [
            {
              url: 'https://malicious-site.com/payload.exe',
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repo.create).not.toHaveBeenCalled();
    });

    it('từ chối 400 khi minh chứng không có cả url lẫn fileAssetId', async () => {
      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
          evidence: [
            {
              note: 'Chỉ có note mà không có url hay file',
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);

      expect(repo.create).not.toHaveBeenCalled();
    });
  });

  // =====================================================================================
  describe('Tiêu chí 3: Bảo vệ quyền xem minh chứng (Reporter không đọc minh chứng người khác)', () => {
    it('cho phép chính người gửi báo cáo xem chi tiết báo cáo và danh sách minh chứng của mình', async () => {
      repo.findById.mockResolvedValue(createMockReportEntity());

      const res = await getUseCase.forReporter('rep-001', studentReporter.id);

      expect(res.id).toBe('rep-001');
      expect(res.evidenceCount).toBe(2);
      expect(res.evidence[0]).toEqual({
        id: 'evi-file-1',
        kind: 'FILE',
        url: null,
        note: 'Biên lai chuyển khoản đặt cọc',
      });
      // storageKey không được để lộ trong ViolationEvidenceDto
      expect((res.evidence[0] as any).storageKey).toBeUndefined();
    });

    it('chặn 404 khi người dùng khác (bystander) cố tình xem báo cáo của người khác (Anti-IDOR)', async () => {
      repo.findById.mockResolvedValue(createMockReportEntity());

      await expect(getUseCase.forReporter('rep-001', bystander.id)).rejects.toThrow(NotFoundException);
    });

    it('cho phép chính người gửi báo cáo tải tệp minh chứng thông qua storage', async () => {
      repo.findById.mockResolvedValue(createMockReportEntity());
      const mockBuffer = Buffer.from('fake-screenshot-content');
      storageService.read.mockResolvedValue(mockBuffer);

      const res = await getUseCase.getEvidenceFile('rep-001', 'evi-file-1', studentReporter);

      expect(res.buffer).toEqual(mockBuffer);
      expect(res.fileName).toBe('screenshot.png');
      expect(res.mimeType).toBe('image/png');
      expect(storageService.read).toHaveBeenCalledWith('evidence/rep-001/screenshot.png');
    });

    it('chặn 404 khi người dùng khác cố tải tệp minh chứng riêng tư của người báo cáo (tiêu chí 3)', async () => {
      repo.findById.mockResolvedValue(createMockReportEntity());

      await expect(
        getUseCase.getEvidenceFile('rep-001', 'evi-file-1', bystander),
      ).rejects.toThrow(NotFoundException);

      expect(storageService.read).not.toHaveBeenCalled();
    });

    it('cho phép Moderator và Admin tải tệp minh chứng phục vụ thẩm tra nội dung', async () => {
      repo.findById.mockResolvedValue(createMockReportEntity());
      const mockBuffer = Buffer.from('fake-screenshot-content');
      storageService.read.mockResolvedValue(mockBuffer);

      const modRes = await getUseCase.getEvidenceFile('rep-001', 'evi-file-1', moderator);
      expect(modRes.buffer).toEqual(mockBuffer);

      const adminRes = await getUseCase.getEvidenceFile('rep-001', 'evi-file-1', admin);
      expect(adminRes.buffer).toEqual(mockBuffer);

      expect(storageService.read).toHaveBeenCalledTimes(2);
    });

    it('từ chối 400 khi cố tải tệp từ một minh chứng dạng URL (không phải tệp lưu trữ)', async () => {
      repo.findById.mockResolvedValue(createMockReportEntity());

      await expect(
        getUseCase.getEvidenceFile('rep-001', 'evi-url-2', studentReporter),
      ).rejects.toThrow(BadRequestException);

      expect(storageService.read).not.toHaveBeenCalled();
    });
  });

  // =====================================================================================
  describe('Xử lý báo cáo trùng và openKey', () => {
    beforeEach(() => {
      resolvers.register(ViolationTargetType.COMPANY, {
        resolve: jest.fn().mockResolvedValue({ ownerUserId: 'company-owner-1', label: 'Công ty ABC' }),
      });
    });

    it('từ chối 409 Conflict khi đã có báo cáo đang mở đối với cùng đối tượng (openKey trùng)', async () => {
      repo.create.mockResolvedValue({
        report: null,
        duplicate: true,
      });

      await expect(
        createUseCase.execute(studentReporter, {
          targetType: ViolationTargetType.COMPANY,
          targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
          reason: ViolationReason.FRAUD,
          description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ',
        }),
      ).rejects.toThrow(ConflictException);

      expect(queue.enqueue).not.toHaveBeenCalled();
      expect(notifications.publish).not.toHaveBeenCalled();
    });

    it('cho phép báo cáo thành công khi báo cáo trước đó đã được giải quyết (openKey đóng)', async () => {
      repo.create.mockResolvedValue({
        report: createMockReportEntity({ id: 'rep-new-002' }),
        duplicate: false,
      });

      const res = await createUseCase.execute(studentReporter, {
        targetType: ViolationTargetType.COMPANY,
        targetId: '3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11',
        reason: ViolationReason.FRAUD,
        description: 'Mô tả báo cáo dài đủ điều kiện nghiệp vụ lần thứ hai',
      });

      expect(res.id).toBe('rep-new-002');
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          openKey: `student-reporter-1:COMPANY:3f9e1c5e-1b6f-4b52-9d52-1d7a0e1f0c11`,
        }),
      );
      expect(queue.enqueue).toHaveBeenCalled();
    });
  });
});
