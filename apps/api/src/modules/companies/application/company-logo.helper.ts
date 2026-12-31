import { BadRequestException } from '@nestjs/common';
import { FileAssetService } from '../../../shared/storage/file-asset.service';

export const COMPANY_LOGO_ASSET_PREFIX = 'campusjob-fileasset:';

const ALLOWED_LOGO_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const PUBLIC_LOGO_PATH_PATTERN = /\/companies\/logo\/([^/?#]+)$/;

export function extractLogoFileAssetId(logoUrl: string): string | null {
  const trimmed = logoUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(COMPANY_LOGO_ASSET_PREFIX)) {
    const id = trimmed.slice(COMPANY_LOGO_ASSET_PREFIX.length).trim();
    if (!id || id.includes('/') || id.includes('\\') || id.includes('..')) {
      throw new BadRequestException('Định dạng mã tài nguyên logo không hợp lệ.');
    }
    return id;
  }

  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  }

  const match = PUBLIC_LOGO_PATH_PATTERN.exec(pathname);
  if (!match) return null;

  let decodedId: string;
  try {
    decodedId = decodeURIComponent(match[1]).trim();
  } catch {
    throw new BadRequestException('Định dạng mã tài nguyên logo không hợp lệ.');
  }
  if (!decodedId || decodedId.includes('/') || decodedId.includes('\\') || decodedId.includes('..')) {
    throw new BadRequestException('Định dạng mã tài nguyên logo không hợp lệ.');
  }
  return decodedId;
}

export async function resolveCompanyLogoForStorage(
  fileAssetService: FileAssetService,
  userId: string,
  logoUrl: string | null | undefined,
  currentStoredLogoUrl?: string | null,
): Promise<string | null | undefined> {
  if (logoUrl === undefined) return undefined;
  if (logoUrl === null) return null;

  const trimmed = logoUrl.trim();
  if (!trimmed) return null;

  const assetId = extractLogoFileAssetId(trimmed);
  if (!assetId) {
    return trimmed;
  }

  const canonical = `${COMPANY_LOGO_ASSET_PREFIX}${assetId}`;
  if (currentStoredLogoUrl === canonical) {
    return canonical;
  }

  const asset = await fileAssetService.verifyOwnership(assetId, userId);
  if (asset?.mimeType && !ALLOWED_LOGO_MIME_TYPES.has(asset.mimeType.toLowerCase())) {
    throw new BadRequestException('Logo phải là ảnh PNG, JPG hoặc WebP hợp lệ.');
  }

  return canonical;
}
