import { Injectable } from '@nestjs/common';
import type { EmailVerificationToken } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { IEmailVerificationTokenRepository } from '../../domain/repositories/email-verification-token.repository.interface';
import { EmailVerificationTokenEntity } from '../../domain/entities/email-verification-token.entity';
import { UserStatus } from '@campusjob/contracts';

@Injectable()
export class PrismaEmailVerificationTokenRepository
  implements IEmailVerificationTokenRepository
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: EmailVerificationToken): EmailVerificationTokenEntity {
    return new EmailVerificationTokenEntity(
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
  }): Promise<EmailVerificationTokenEntity> {
    const raw = await this.prisma.emailVerificationToken.create({
      data: {
        maTaiKhoan: data.maTaiKhoan,
        maBamToken: data.maBamToken,
        thoiDiemHetHan: data.thoiDiemHetHan,
      },
    });
    return this.toDomain(raw);
  }

  async findByTokenHash(maBamToken: string): Promise<EmailVerificationTokenEntity | null> {
    const raw = await this.prisma.emailVerificationToken.findUnique({
      where: { maBamToken },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findLatestByUserId(maTaiKhoan: string): Promise<EmailVerificationTokenEntity | null> {
    const raw = await this.prisma.emailVerificationToken.findFirst({
      where: { maTaiKhoan },
      orderBy: { thoiDiemTao: 'desc' },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async invalidatePendingTokensForUser(maTaiKhoan: string): Promise<void> {
    await this.prisma.emailVerificationToken.updateMany({
      where: {
        maTaiKhoan,
        thoiDiemSuDung: null,
      },
      data: {
        thoiDiemSuDung: new Date(),
      },
    });
  }

  async consumeTokenAndVerifyUser(maBamToken: string, maTaiKhoan: string): Promise<boolean> {
    const now = new Date();
    return await this.prisma.$transaction(async (tx) => {
      const updateResult = await tx.emailVerificationToken.updateMany({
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

      await tx.user.update({
        where: { maTaiKhoan: maTaiKhoan },
        data: {
          thoiDiemXacMinhEmail: now,
          trangThai: UserStatus.ACTIVE,
        },
      });

      await tx.auditLog.create({
        data: {
          maNguoiThucHien: maTaiKhoan,
          hanhDong: 'EMAIL_VERIFIED',
          loaiThucThe: 'User',
          maThucThe: maTaiKhoan,
          duLieuBoSung: { timestamp: now.toISOString() },
        },
      });

      return true;
    });
  }
}
