export const STORAGE_SERVICE_TOKEN = Symbol('STORAGE_SERVICE_TOKEN');

export interface StoredFileResult {
  khoaLuuTru: string;
  byteSize: number;
  maBamSha256: string;
}

export interface StoreFileOptions {
  buffer: Buffer;
  tenGoc?: string;
  loaiMime?: string;
}

export interface IStorageService {
  store(options: StoreFileOptions): Promise<StoredFileResult>;
  read(khoaLuuTru: string): Promise<Buffer>;
  delete(khoaLuuTru: string): Promise<void>;
  exists(khoaLuuTru: string): Promise<boolean>;
  getStorageRoot(): string;
}

export class StorageException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageException';
  }
}

export class StoragePathTraversalException extends StorageException {
  constructor(message: string = 'Potential path traversal detected in storage operation') {
    super(message);
    this.name = 'StoragePathTraversalException';
  }
}

export class InvalidStorageKeyException extends StorageException {
  constructor(message: string = 'Invalid storage key supplied') {
    super(message);
    this.name = 'InvalidStorageKeyException';
  }
}

export class FileNotFoundException extends StorageException {
  constructor(message: string = 'Requested file not found in storage') {
    super(message);
    this.name = 'FileNotFoundException';
  }
}
