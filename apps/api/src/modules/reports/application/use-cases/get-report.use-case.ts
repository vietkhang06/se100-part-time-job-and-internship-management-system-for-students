import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { UserRole, ViolationReportDetailDto, ViolationReportDto } from '@campusjob/contracts';
import {
  IViolationReportRepository,
  VIOLATION_REPORT_REPOSITORY_TOKEN,
} from '../../domain/repositories/violation-report.repository.interface';
import { toReportDetailDto, toReportDto } from '../dto/violation-report.mapper';
import {
  IStorageService,
  STORAGE_SERVICE_TOKEN,
} from '../../../../shared/storage/storage.interface';

const NOT_FOUND = {
  message: 'Không tìm thấy báo cáo.',
  code: 'REPORT_NOT_FOUND',
};

@Injectable()
export class GetReportUseCase {
  constructor(
    @Inject(VIOLATION_REPORT_REPOSITORY_TOKEN)
    private readonly repository: IViolationReportRepository,
    @Optional()
    @Inject(STORAGE_SERVICE_TOKEN)
    private readonly storageService?: IStorageService,
  ) {}

  /** Người gửi chỉ xem được báo cáo của mình; báo cáo người khác trả 404 (Anti-IDOR). */
  async forReporter(id: string, reporterId: string): Promise<ViolationReportDto> {
    const report = await this.repository.findById(id);
    if (!report || report.reporterId !== reporterId) {
      throw new NotFoundException(NOT_FOUND);
    }
    return toReportDto(report);
  }

  /** UC52 — người thẩm tra xem đầy đủ báo cáo và bằng chứng. */
  async forReview(id: string): Promise<ViolationReportDetailDto> {
    const report = await this.repository.findById(id);
    if (!report) {
      throw new NotFoundException(NOT_FOUND);
    }
    return toReportDetailDto(report);
  }

  /**
   * Tải/xem tệp minh chứng an toàn:
   * - Chỉ chính người báo cáo (reporter) hoặc Moderator / Admin mới được phép tải tệp.
   * - Người khác bị chặn 404 (Anti-IDOR: không tiết lộ sự tồn tại của tệp/báo cáo người khác).
   */
  async getEvidenceFile(
    reportId: string,
    evidenceId: string,
    user: { id: string; role: UserRole },
  ): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
    const report = await this.repository.findById(reportId);
    if (!report) {
      throw new NotFoundException(NOT_FOUND);
    }

    const isStaff = user.role === UserRole.ADMIN || user.role === UserRole.MODERATOR;
    if (!isStaff && report.reporterId !== user.id) {
      // Reporter không thể đọc minh chứng riêng tư người khác
      throw new NotFoundException(NOT_FOUND);
    }

    const evidence = report.evidence.find((e) => e.id === evidenceId);
    if (!evidence) {
      throw new NotFoundException({
        message: 'Không tìm thấy minh chứng tương ứng.',
        code: 'EVIDENCE_NOT_FOUND',
      });
    }

    if (!evidence.storageKey) {
      throw new BadRequestException({
        message: 'Minh chứng này là liên kết (URL), không phải tệp lưu trữ nội bộ.',
        code: 'EVIDENCE_NOT_A_FILE',
      });
    }

    if (!this.storageService) {
      throw new NotFoundException('Dịch vụ lưu trữ tệp chưa sẵn sàng.');
    }

    const buffer = await this.storageService.read(evidence.storageKey);
    const fileName = evidence.fileName || 'evidence';
    const mimeType = this.deduceMimeType(fileName);

    return {
      buffer,
      fileName,
      mimeType,
    };
  }

  private deduceMimeType(fileName: string): string {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.gif')) return 'image/gif';
    return 'application/octet-stream';
  }
}
