import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { UserRole, UserStatus } from '@campusjob/contracts';
import { LoginUseCase } from './login.use-case';
import { IUserRepository } from '../../../users/domain/repositories/user.repository.interface';
import { IAuthSessionRepository } from '../../domain/repositories/auth-session.repository.interface';
import { UserEntity } from '../../../users/domain/entities/user.entity';
import { AuthSessionEntity } from '../../domain/entities/auth-session.entity';
import { PasswordHasher } from '../../infrastructure/security/password-hasher';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

describe('LoginUseCase', () => {
  let useCase: LoginUseCase;
  let userRepository: jest.Mocked<IUserRepository>;
  let authSessionRepository: jest.Mocked<IAuthSessionRepository>;
  let jwtService: JwtService;
  let configService: ConfigService;

  const validPassword = 'SecurePassword123!';
  let matKhauBam: string;

  beforeAll(async () => {
    matKhauBam = await PasswordHasher.hash(validPassword);
  });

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

    authSessionRepository = {
      create: jest.fn(),
      findByTokenHash: jest.fn(),
      findById: jest.fn(),
      revokeById: jest.fn(),
      revokeFamily: jest.fn(),
      revokeAllForUser: jest.fn(),
      rotateSession: jest.fn(),
    };

    jwtService = new JwtService();
    jest.spyOn(jwtService, 'sign').mockReturnValue('mock.jwt.access_token');
    configService = new ConfigService({ REFRESH_TOKEN_TTL_DAYS: 30 });

    useCase = new LoginUseCase(
      userRepository,
      authSessionRepository,
      jwtService,
      configService,
    );
  });

  it('should successfully log in with valid credentials', async () => {
    const user = new UserEntity(
      'user-1',
      'student@example.com',
      matKhauBam,
      'Nguyen Van A',
      UserRole.STUDENT,
      UserStatus.ACTIVE,
      '0901234567',
      new Date(),
    );

    userRepository.findByEmail.mockResolvedValue(user);
    authSessionRepository.create.mockResolvedValue(
      new AuthSessionEntity(
        'session-1',
        'user-1',
        'hashed_token',
        'family-1',
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      ),
    );

    const result = await useCase.execute(
      { email: ' STUDENT@EXAMPLE.COM ', password: validPassword },
      'Chrome/120',
      '127.0.0.1',
    );

    expect(result).toHaveProperty('accessToken', 'mock.jwt.access_token');
    expect(result).toHaveProperty('refreshToken');
    expect(result.user.maTaiKhoan).toBe('user-1');
    expect(result.user.email).toBe('student@example.com');
    expect(result.user.daXacMinhEmail).toBe(true);

    expect(userRepository.findByEmail).toHaveBeenCalledWith('student@example.com');
    expect(authSessionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        maTaiKhoan: 'user-1',
        trinhDuyet: 'Chrome/120',
        diaChiIP: '127.0.0.1',
      }),
    );
    expect(jwtService.sign).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 'user-1',
        email: 'student@example.com',
        vaiTro: UserRole.STUDENT,
        sessionId: 'session-1',
      }),
    );
  });

  it('should throw UnauthorizedException when email does not exist', async () => {
    userRepository.findByEmail.mockResolvedValue(null);

    await expect(
      useCase.execute({ email: 'unknown@example.com', password: validPassword }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException when password is incorrect', async () => {
    const user = new UserEntity(
      'user-1',
      'student@example.com',
      matKhauBam,
      'Nguyen Van A',
      UserRole.STUDENT,
      UserStatus.ACTIVE,
    );
    userRepository.findByEmail.mockResolvedValue(user);

    await expect(
      useCase.execute({ email: 'student@example.com', password: 'WrongPassword123!' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should throw ForbiddenException when user is suspended', async () => {
    const user = new UserEntity(
      'user-1',
      'suspended@example.com',
      matKhauBam,
      'Nguyen Van Suspended',
      UserRole.STUDENT,
      UserStatus.SUSPENDED,
    );
    userRepository.findByEmail.mockResolvedValue(user);

    await expect(
      useCase.execute({ email: 'suspended@example.com', password: validPassword }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException when user is locked', async () => {
    const user = new UserEntity(
      'user-1',
      'locked@example.com',
      matKhauBam,
      'Nguyen Van Locked',
      UserRole.STUDENT,
      UserStatus.LOCKED,
    );
    userRepository.findByEmail.mockResolvedValue(user);

    await expect(
      useCase.execute({ email: 'locked@example.com', password: validPassword }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException when email is pending verification', async () => {
    const user = new UserEntity(
      'user-1',
      'pending@example.com',
      matKhauBam,
      'Nguyen Van Pending',
      UserRole.STUDENT,
      UserStatus.PENDING_VERIFICATION,
    );
    userRepository.findByEmail.mockResolvedValue(user);

    await expect(
      useCase.execute({ email: 'pending@example.com', password: validPassword }),
    ).rejects.toThrow(ForbiddenException);
  });
});
