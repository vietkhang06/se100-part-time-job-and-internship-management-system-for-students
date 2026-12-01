import { BadRequestException, ConflictException } from '@nestjs/common';
import { UserRole, UserStatus } from '@campusjob/contracts';
import { RegisterUseCase } from './register.use-case';
import { IUserRepository } from '../../../users/domain/repositories/user.repository.interface';
import { IMailService } from '../../../../shared/mail/mail.service.interface';
import { UserEntity } from '../../../users/domain/entities/user.entity';
import { PasswordHasher } from '../../infrastructure/security/password-hasher';

describe('RegisterUseCase', () => {
  let useCase: RegisterUseCase;
  let userRepository: jest.Mocked<IUserRepository>;
  let mailService: jest.Mocked<IMailService>;

  beforeEach(() => {
    userRepository = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
      create: jest.fn(),
      createWithVerificationToken: jest.fn(),
      updateStatus: jest.fn(),
      updatePassword: jest.fn(),
      changePasswordAndRevokeSessions: jest.fn(),
    };

    mailService = {
      sendMail: jest.fn(),
      sendVerificationEmail: jest.fn(),
      sendPasswordResetEmail: jest.fn(),
    };

    useCase = new RegisterUseCase(userRepository, mailService);
  });

  it('should successfully register a student account', async () => {
    userRepository.findByEmail.mockResolvedValue(null);
    userRepository.createWithVerificationToken.mockImplementation(async (userData) => ({
      user: new UserEntity(
        'user-uuid-1',
        userData.email,
        userData.matKhauBam,
        userData.hoTen,
        userData.vaiTro,
        userData.trangThai,
        userData.soDienThoai,
        userData.thoiDiemXacMinhEmail,
      ),
      tokenId: 'token-uuid-1',
    }));

    const result = await useCase.execute({
      email: ' Student@example.com ',
      hoTen: 'Nguyen Van Sinh Vien',
      password: 'StrongPassword123!',
      vaiTro: UserRole.STUDENT,
      soDienThoai: '0901234567',
    });

    expect(result).toHaveProperty('message');
    expect(result.user.email).toBe('student@example.com');
    expect(result.user.vaiTro).toBe(UserRole.STUDENT);
    expect(result.user.daXacMinhEmail).toBe(false);
    expect('matKhauBam' in result.user).toBe(false);
    expect('token' in result).toBe(false);

    expect(userRepository.findByEmail).toHaveBeenCalledWith('student@example.com');
    expect(userRepository.createWithVerificationToken).toHaveBeenCalled();
    expect(mailService.sendVerificationEmail).toHaveBeenCalledWith(
      'student@example.com',
      expect.any(String),
    );
  });

  it('should successfully register an employer account', async () => {
    userRepository.findByEmail.mockResolvedValue(null);
    userRepository.createWithVerificationToken.mockImplementation(async (userData) => ({
      user: new UserEntity(
        'user-uuid-2',
        userData.email,
        userData.matKhauBam,
        userData.hoTen,
        userData.vaiTro,
        userData.trangThai,
      ),
      tokenId: 'token-uuid-2',
    }));

    const result = await useCase.execute({
      email: 'HR@company.com',
      hoTen: 'Tran Thi Nhat Tuyen Dung',
      password: 'StrongPassword123!',
      vaiTro: UserRole.EMPLOYER,
    });

    expect(result.user.email).toBe('hr@company.com');
    expect(result.user.vaiTro).toBe(UserRole.EMPLOYER);
  });

  it('should reject registration with ADMIN or MODERATOR role', async () => {
    const adminRegistration: Parameters<RegisterUseCase['execute']>[0] = {
        email: 'admin@campusjob.local',
        hoTen: 'Fake Admin',
        password: 'StrongPassword123!',
        vaiTro: UserRole.STUDENT,
      };
    Object.assign(adminRegistration, { vaiTro: UserRole.ADMIN });
    await expect(useCase.execute(adminRegistration)).rejects.toThrow(BadRequestException);

    const moderatorRegistration: Parameters<RegisterUseCase['execute']>[0] = {
        email: 'mod@campusjob.local',
        hoTen: 'Fake Mod',
        password: 'StrongPassword123!',
        vaiTro: UserRole.STUDENT,
      };
    Object.assign(moderatorRegistration, { vaiTro: UserRole.MODERATOR });
    await expect(useCase.execute(moderatorRegistration)).rejects.toThrow(BadRequestException);

    expect(userRepository.createWithVerificationToken).not.toHaveBeenCalled();
  });

  it('should reject registration when email already exists', async () => {
    userRepository.findByEmail.mockResolvedValue(
      new UserEntity(
        'existing-id',
        'student@example.com',
        'hash',
        'Existing',
        UserRole.STUDENT,
        UserStatus.ACTIVE,
      ),
    );

    await expect(
      useCase.execute({
        email: 'student@example.com',
        hoTen: 'Nguyen Van A',
        password: 'StrongPassword123!',
        vaiTro: UserRole.STUDENT,
      }),
    ).rejects.toThrow(ConflictException);

    expect(userRepository.createWithVerificationToken).not.toHaveBeenCalled();
    expect(mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('should reject password that does not satisfy policy', async () => {
    userRepository.findByEmail.mockResolvedValue(null);

    // Missing special character and uppercase
    await expect(
      useCase.execute({
        email: 'student@example.com',
        hoTen: 'Nguyen Van A',
        password: 'simplepassword1',
        vaiTro: UserRole.STUDENT,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(userRepository.createWithVerificationToken).not.toHaveBeenCalled();
  });

  it('should hash password using Argon2id', async () => {
    userRepository.findByEmail.mockResolvedValue(null);
    let capturedPasswordHash = '';
    userRepository.createWithVerificationToken.mockImplementation(async (userData) => {
      capturedPasswordHash = userData.matKhauBam;
      return {
        user: new UserEntity(
          'user-uuid',
          userData.email,
          userData.matKhauBam,
          userData.hoTen,
          userData.vaiTro,
          userData.trangThai,
        ),
        tokenId: 'token-uuid',
      };
    });

    await useCase.execute({
      email: 'student@example.com',
      hoTen: 'Nguyen Van A',
      password: 'StrongPassword123!',
      vaiTro: UserRole.STUDENT,
    });

    expect(capturedPasswordHash).not.toBe('StrongPassword123!');
    const isMatch = await PasswordHasher.verify(
      capturedPasswordHash,
      'StrongPassword123!',
    );
    expect(isMatch).toBe(true);
  });
});
