import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { JobSeekingStatus } from '@campusjob/contracts';
import { UpdateStudentProfileDto } from './update-student-profile.dto';

describe('UpdateStudentProfileDto (S2-M02-01 Contract & Validation Test)', () => {
  it('giữ năm học tách biệt với năm tốt nghiệp và từ chối tên trường cũ', async () => {
    const dto = plainToInstance(UpdateStudentProfileDto, { namHoc: 3, namTotNghiep: 2028 });
    expect(await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).toHaveLength(0);
    expect(dto.namHoc).toBe(3);
    expect(dto.namTotNghiep).toBe(2028);
    for (const namHoc of [0, -1, 1.5, 32768]) {
      const errors = await validate(plainToInstance(UpdateStudentProfileDto, { namHoc }));
      expect(errors.some((error) => error.property === 'namHoc')).toBe(true);
    }
    const legacy = await validate(plainToInstance(UpdateStudentProfileDto, { graduationYear: 2028 }), {
      whitelist: true, forbidNonWhitelisted: true,
    });
    expect(legacy.some((error) => error.property === 'graduationYear')).toBe(true);
  });
  function toDto(plain: Record<string, unknown>): UpdateStudentProfileDto {
    return plainToInstance(UpdateStudentProfileDto, plain);
  }

  describe('Tiêu chí: Dữ liệu hợp lệ mới lưu', () => {
    it('chấp nhận payload hợp lệ với đầy đủ các trường trong scope', async () => {
      const dto = toDto({
        truong: 'Đại học Công nghệ Thông tin - ĐHQG TP.HCM',
        chuyenNganh: 'Kỹ thuật Phần mềm',
        namTotNghiep: 2025,
        trangThaiTimViec: JobSeekingStatus.ACTIVELY_LOOKING,
        gioiThieu: 'Sinh viên năm cuối mong muốn tìm vị trí thực tập backend.',
        kyNang: ['TypeScript', 'NestJS', 'PostgreSQL'],
      });

      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('chấp nhận payload rỗng (cho phép cập nhật từng phần - partial update)', async () => {
      const dto = toDto({});
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('chấp nhận null hoặc chuỗi rỗng để xóa các trường tùy chọn (university, major, graduationYear, bio)', async () => {
      const dto = toDto({
        truong: '   ',
        chuyenNganh: '',
        namTotNghiep: null,
        gioiThieu: '',
      });
      const errors = await validate(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });
      expect(errors).toHaveLength(0);
      expect(dto.truong).toBeNull();
      expect(dto.chuyenNganh).toBeNull();
      expect(dto.namTotNghiep).toBeNull();
      expect(dto.gioiThieu).toBeNull();
    });

    it('từ chối khi tên trường đại học quá ngắn (< 2 ký tự) hoặc quá dài (> 150 ký tự)', async () => {
      const tooShort = toDto({ truong: 'A' });
      const errorsShort = await validate(tooShort);
      expect(errorsShort.some((e) => e.property === 'truong')).toBe(true);

      const tooLong = toDto({ truong: 'A'.repeat(151) });
      const errorsLong = await validate(tooLong);
      expect(errorsLong.some((e) => e.property === 'truong')).toBe(true);
    });

    it('từ chối khi chuyên ngành quá dài (> 100 ký tự)', async () => {
      const dto = toDto({ chuyenNganh: 'M'.repeat(101) });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'chuyenNganh')).toBe(true);
    });

    it('từ chối khi năm tốt nghiệp không phải số nguyên hoặc ngoài khoảng 2000 - 2035', async () => {
      const belowMin = toDto({ namTotNghiep: 1999 });
      const errorsBelow = await validate(belowMin);
      expect(errorsBelow.some((e) => e.property === 'namTotNghiep')).toBe(true);

      const aboveMax = toDto({ namTotNghiep: 2036 });
      const errorsAbove = await validate(aboveMax);
      expect(errorsAbove.some((e) => e.property === 'namTotNghiep')).toBe(true);

      const notInt = toDto({ namTotNghiep: 2025.5 });
      const errorsNotInt = await validate(notInt);
      expect(errorsNotInt.some((e) => e.property === 'namTotNghiep')).toBe(true);
    });

    it('từ chối khi tiểu sử vượt quá 500 ký tự', async () => {
      const dto = toDto({ gioiThieu: 'B'.repeat(501) });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'gioiThieu')).toBe(true);
    });

    it('từ chối khi danh sách kỹ năng vượt quá 20 mục', async () => {
      const dto = toDto({
        kyNang: Array.from({ length: 21 }, (_, i) => `Skill ${i}`),
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'kyNang')).toBe(true);
    });

    it('từ chối khi có kỹ năng vượt quá 50 ký tự', async () => {
      const dto = toDto({
        kyNang: ['Valid Skill', 'S'.repeat(51)],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'kyNang')).toBe(true);
    });

    it('chấp nhận studentCode (MSSV) hợp lệ, tự trim + uppercase và cho phép xóa về null', async () => {
      const validDto = toDto({ maSinhVien: '  sv-2152_a.1  ' });
      const validErrors = await validate(validDto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      });
      expect(validErrors).toHaveLength(0);
      expect(validDto.maSinhVien).toBe('SV-2152_A.1');

      const blankDto = toDto({ maSinhVien: '   ' });
      const blankErrors = await validate(blankDto);
      expect(blankErrors).toHaveLength(0);
      expect(blankDto.maSinhVien).toBeNull();

      const nullDto = toDto({ maSinhVien: null });
      const nullErrors = await validate(nullDto);
      expect(nullErrors).toHaveLength(0);
      expect(nullDto.maSinhVien).toBeNull();
    });

    it('từ chối studentCode (MSSV) sai độ dài hoặc chứa ký tự không hợp lệ', async () => {
      const tooShort = toDto({ maSinhVien: '123' });
      expect((await validate(tooShort)).some((e) => e.property === 'maSinhVien')).toBe(true);

      const tooLong = toDto({ maSinhVien: 'A'.repeat(33) });
      expect((await validate(tooLong)).some((e) => e.property === 'maSinhVien')).toBe(true);

      const badChars = toDto({ maSinhVien: '2152 0001' });
      expect((await validate(badChars)).some((e) => e.property === 'maSinhVien')).toBe(true);

      const nonString = toDto({ maSinhVien: 21520001 });
      expect((await validate(nonString)).some((e) => e.property === 'maSinhVien')).toBe(true);
    });
  });

  describe('Tiêu chí: Trạng thái tìm việc đúng danh mục', () => {
    it.each([
      JobSeekingStatus.ACTIVELY_LOOKING,
      JobSeekingStatus.OPEN_FOR_OPPORTUNITIES,
      JobSeekingStatus.NOT_LOOKING,
    ])('chấp nhận trạng thái tìm việc hợp lệ: %s', async (status) => {
      const dto = toDto({ trangThaiTimViec: status });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('từ chối trạng thái tìm việc không có trong danh mục quy định', async () => {
      const dto = toDto({ trangThaiTimViec: 'BUSY_STUDYING' });
      const errors = await validate(dto);

      expect(errors.some((e) => e.property === 'trangThaiTimViec')).toBe(true);
      const statusError = errors.find((e) => e.property === 'trangThaiTimViec');
      expect(statusError?.constraints?.isEnum).toContain(
        'Trạng thái tìm việc không hợp lệ',
      );
    });
  });
});
