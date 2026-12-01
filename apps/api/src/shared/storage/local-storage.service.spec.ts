import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { LocalStorageService } from './local-storage.service';
import {
  StoragePathTraversalException,
  FileNotFoundException,
  StorageException,
} from './storage.interface';

describe('LocalStorageService (W2-DO-01 Unit Tests)', () => {
  let tempStorageDir: string;
  let service: LocalStorageService;
  let configService: ConfigService;

  beforeEach(() => {
    // Create an isolated temporary test directory for each test
    tempStorageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusjob-storage-test-'));

    configService = new ConfigService({ LOCAL_STORAGE_PATH: tempStorageDir });
    service = new LocalStorageService(configService);
    service.onModuleInit();
  });

  afterEach(() => {
    // Clean up temporary test files
    try {
      if (fs.existsSync(tempStorageDir)) {
        fs.rmSync(tempStorageDir, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup error
    }
  });

  describe('Store, Read, and Exists Operations', () => {
    it('should store file contents and return correct size and sha256 checksum', async () => {
      const noiDung = Buffer.from('Hello CampusJob Storage Engine! Sample CV Document Content');
      const expectedChecksum = crypto.createHash('sha256').update(noiDung).digest('hex');

      const result = await service.store({
        buffer: noiDung,
        tenGoc: 'my-resume.pdf',
        loaiMime: 'application/pdf',
      });

      expect(result.khoaLuuTru).toBeDefined();
      expect(result.khoaLuuTru.endsWith('.pdf')).toBe(true);
      expect(result.byteSize).toBe(noiDung.length);
      expect(result.maBamSha256).toBe(expectedChecksum);

      // Verify file actually exists on disk
      const exists = await service.exists(result.khoaLuuTru);
      expect(exists).toBe(true);

      // Read content back and verify
      const readBuffer = await service.read(result.khoaLuuTru);
      expect(readBuffer.toString('utf-8')).toBe(noiDung.toString('utf-8'));
    });

    it('should generate unpredictable UUID-based keys independently of user filenames', async () => {
      const buffer = Buffer.from('Identical content test');
      const result1 = await service.store({ buffer, tenGoc: 'same-name.pdf' });
      const result2 = await service.store({ buffer, tenGoc: 'same-name.pdf' });

      expect(result1.khoaLuuTru).not.toBe(result2.khoaLuuTru);
      expect(result1.khoaLuuTru).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.pdf$/);
      expect(result2.khoaLuuTru).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.pdf$/);
    });

    it('should handle original filenames without extension safely', async () => {
      const buffer = Buffer.from('No extension file');
      const result = await service.store({ buffer, tenGoc: 'raw-file' });

      expect(result.khoaLuuTru).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
    });

    it('should throw FileNotFoundException when reading a nonexistent file', async () => {
      const randomKey = `${crypto.randomUUID()}.pdf`;
      await expect(service.read(randomKey)).rejects.toThrow(FileNotFoundException);
    });
  });

  describe('Delete Operations & Idempotency', () => {
    it('should delete an existing stored file and make it inaccessible', async () => {
      const buffer = Buffer.from('To be deleted');
      const { khoaLuuTru } = await service.store({ buffer });

      expect(await service.exists(khoaLuuTru)).toBe(true);

      await service.delete(khoaLuuTru);

      expect(await service.exists(khoaLuuTru)).toBe(false);
      await expect(service.read(khoaLuuTru)).rejects.toThrow(FileNotFoundException);
    });

    it('should succeed idempotently when deleting an already absent file', async () => {
      const randomKey = `${crypto.randomUUID()}.pdf`;
      // Should not throw error
      await expect(service.delete(randomKey)).resolves.toBeUndefined();
    });
  });

  describe('Path Traversal Prevention & Security Guards', () => {
    const maliciousKeys = [
      '../etc/passwd',
      '..\\windows\\system32\\cmd.exe',
      '../../secret.key',
      '/etc/shadow',
      'C:\\Windows\\System32\\calc.exe',
      'C:/boot.ini',
      'subfolder/../../secret',
      'key\0nullbyte.pdf',
      'malicious-file-name.exe',
      'not-a-uuid',
      '12345',
    ];

    it.each(maliciousKeys)('should reject illegal storage key: %s', async (key) => {
      await expect(service.read(key)).rejects.toThrow();
      await expect(service.delete(key)).rejects.toThrow();
      expect(await service.exists(key)).toBe(false);
    });

    it('should throw StorageException if storage root is configured inside src directory', () => {
      const srcStorageDir = path.resolve(process.cwd(), 'src', 'fake-uploads');

      const badConfigService = new ConfigService({ LOCAL_STORAGE_PATH: srcStorageDir });

      expect(() => new LocalStorageService(badConfigService)).toThrow(StorageException);
    });

    it('should detect and reject symlink pointing outside storage root', async () => {
      const externalDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusjob-ext-'));
      const secretFile = path.join(externalDir, 'secret.txt');
      fs.writeFileSync(secretFile, 'SUPER_SECRET_PAYLOAD');

      const symlinkKey = `${crypto.randomUUID()}.txt`;
      const symlinkPath = path.join(tempStorageDir, symlinkKey);

      try {
        fs.symlinkSync(secretFile, symlinkPath);
        await expect(service.read(symlinkKey)).rejects.toThrow(StoragePathTraversalException);
      } catch (e: unknown) {
        // On Windows environments where symlink creation requires elevated privileges, skip gracefully
        if (typeof e !== 'object' || e === null || !('code' in e) || e.code !== 'EPERM') throw e;
      } finally {
        fs.rmSync(externalDir, { recursive: true, force: true });
      }
    });
  });
});
