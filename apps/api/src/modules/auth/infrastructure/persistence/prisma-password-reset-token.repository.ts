import { Injectable } from '@nestjs/common';
import type { PasswordResetToken } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { IPasswordResetTokenRepository } from '../../domain/repositories/password-reset-token.repository.interface';
import { PasswordResetTokenEntity } from '../../domain/entities/password-reset-token.entity';

@Injectable()
export class PrismaPasswordResetTokenRepository implements IPasswordResetTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: PasswordResetToken): PasswordResetTokenEntity {
    return new PasswordResetTokenEntity(
      raw.maToken,
      raw.maTaiKhoan,
      raw.maBamToken,
      raw.thoiDiemHetHan,
      raw.thoiDiemSuDung,
      raw.thoiDiemTao,
    );
  }

  async create(data: {
    maTaiKhoan: string;
    maBamToken: string;
    thoiDiemHetHan: Date;
  }): Promise<PasswordResetTokenEntity> {
    const raw = await this.prisma.passwordResetToken.create({
      data: {
        maTaiKhoan: data.maTaiKhoan,
        maBamToken: data.maBamToken,
        thoiDiemHetHan: data.thoiDiemHetHan,
      },
    });
    return this.toDomain(raw);
  }

  async findByTokenHash(maBamToken: string): Promise<PasswordResetTokenEntity | null> {
    const raw = await this.prisma.passwordResetToken.findUnique({
      where: { maBamToken },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findLatestByUserId(maTaiKhoan: string): Promise<PasswordResetTokenEntity | null> {
    const raw = await this.prisma.passwordResetToken.findFirst({
      where: { maTaiKhoan },
      orderBy: { thoiDiemTao: 'desc' },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async invalidatePendingTokensForUser(maTaiKhoan: string): Promise<void> {
    await this.prisma.passwordResetToken.updateMany({
      where: {
        maTaiKhoan,
        thoiDiemSuDung: null,
      },
      data: {
        thoiDiemSuDung: new Date(),
      },
    });
  }

  async resetPasswordAndRevokeSessions(
    maBamToken: string,
    maTaiKhoan: string,
    newPasswordHash: string,
  ): Promise<boolean> {
    const now = new Date();
    return await this.prisma.$transaction(async (tx) => {
      const updateResult = await tx.passwordResetToken.updateMany({
        where: {
          maBamToken,
          maTaiKhoan,
          thoiDiemSuDung: null,
          thoiDiemHetHan: { gt: now },
        },
        data: {
          thoiDiemSuDung: now,
        },
      });

      if (updateResult.count === 0) {
        return false;
      }

      // Invalidate any other pending reset tokens for this user
      await tx.passwordResetToken.updateMany({
        where: {
          maTaiKhoan,
          thoiDiemSuDung: null,
        },
        data: {
          thoiDiemSuDung: now,
        },
      });

      // Update user password
      await tx.user.update({
        where: { maTaiKhoan: maTaiKhoan },
        data: {
          matKhauBam: newPasswordHash,
        },
      });

      // Revoke all existing sessions for this user
      await tx.authSession.updateMany({
        where: {
          maTaiKhoan,
          thoiDiemThuHoi: null,
        },
        data: {
          thoiDiemThuHoi: now,
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          maNguoiThucHien: maTaiKhoan,
          hanhDong: 'PASSWORD_RESET',
          loaiThucThe: 'User',
          maThucThe: maTaiKhoan,
          duLieuBoSung: { ghiChu: 'Password reset completed and existing sessions revoked' },
        },
      });

      return true;
    });
  }
}
