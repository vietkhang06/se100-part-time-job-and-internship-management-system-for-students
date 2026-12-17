import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { FileAssetDto, FileAssetStatus } from '@campusjob/contracts';
import { unzipSync } from 'fflate';
import { FileAssetService } from '../../../../shared/storage/file-asset.service';
import { hasUnsafeFilenameChars } from '../dto/student-profile-validation.constants';

export const CV_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export interface UploadFileInput {
  buffer: Buffer;
  originalname?: string;
  mimetype?: string;
  size?: number;
}

function hasWordPackageParts(buffer: Buffer): boolean {
  const required = new Set(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  try {
    // Read only the ZIP directory. Do not inflate uploaded entries into memory.
    unzipSync(buffer, {
      filter(entry) {
        if (entry.originalSize > 0 && entry.size > 0) required.delete(entry.name);
        return false;
      },
    });
    return required.size === 0;
  } catch {
    return false;
  }
}

export function validateCvFileContent(buffer: Buffer, originalname?: string): string {
  if (!buffer || buffer.length < 4) {
    throw new BadRequestException('Tệp tải lên quá nhỏ hoặc bị rỗng/hỏng.');
  }

  if (hasUnsafeFilenameChars(originalname)) {
    throw new BadRequestException(
      'Tên tệp không hợp lệ hoặc chứa ký tự đường dẫn bị cấm (path traversal).',
    );
  }

  const ext = (originalname || '').toLowerCase();

  // 1. PDF Verification
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    if (!originalname || ext.endsWith('.pdf')) {
      return 'application/pdf';
    }
  }

  // 2. DOC (OLE2 Compound Document) Verification
  if (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  ) {
    if (ext.endsWith('.doc') && buffer.includes(Buffer.from('WordDocument\0', 'utf16le'))) {
      return 'application/msword';
    }
  }

  // 3. DOCX (Zip Container PK\x03\x04) Verification
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    if (ext.endsWith('.docx') && hasWordPackageParts(buffer)) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
  }

  throw new BadRequestException(
    'Nội dung tệp không hợp lệ hoặc không khớp với định dạng PDF/DOC/DOCX được hỗ trợ.',
  );
}

@Injectable()
export class UploadCvFileUseCase {
  constructor(private readonly fileAssetService: FileAssetService) {}

  async execute(userId: string, file: UploadFileInput): Promise<FileAssetDto> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Vui lòng chọn tệp tài liệu hợp lệ để tải lên.');
    }

    if (Math.max(file.size ?? 0, file.buffer.length) > CV_MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('Dung lượng tệp vượt quá giới hạn cho phép (tối đa 10MB).');
    }

    // Verify true binary content via magic bytes, preventing MIME spoofing
    const verifiedMimeType = validateCvFileContent(file.buffer, file.originalname);
    const mime = file.mimetype?.toLowerCase();
    if (mime && mime !== 'application/octet-stream' && mime !== verifiedMimeType) {
      throw new BadRequestException('Loại tệp không khớp với nội dung CV.');
    }

    const storedAsset = await this.fileAssetService.storeFileAsset({
      buffer: file.buffer,
      originalFilename: file.originalname,
      mimeType: verifiedMimeType,
      ownerUserId: userId,
      status: FileAssetStatus.PENDING_UPLOAD,
    });

    return {
      id: storedAsset.id,
      ownerUserId: storedAsset.ownerUserId,
      originalName: storedAsset.originalName,
      mimeType: storedAsset.mimeType,
      sizeBytes: storedAsset.sizeBytes,
      checksumSha256: storedAsset.checksumSha256,
      storageKey: storedAsset.storageKey,
      status: storedAsset.status as FileAssetStatus,
      uploadedAt: storedAsset.uploadedAt.toISOString(),
      updatedAt: storedAsset.updatedAt.toISOString(),
    };
  }
}
