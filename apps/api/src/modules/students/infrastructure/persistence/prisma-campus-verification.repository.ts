import { Injectable } from '@nestjs/common';
import { Prisma, type CampusEmailVerificationToken } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  ConsumeCampusOtpResult,
  ICampusVerificationRepository,
} from '../../domain/repositories/campus-verification.repository.interface';
import { CampusEmailVerificationTokenEntity } from '../../domain/entities/campus-email-verification-token.entity';

@Injectable()
export class PrismaCampusVerificationRepository
  implements ICampusVerificationRepository
{
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(
    raw: CampusEmailVerificationToken,
  ): CampusEmailVerificationTokenEntity {
    return new CampusEmailVerificationTokenEntity(
      raw.maToken,
      raw.maHoSo,
      raw.emailTruong,
      raw.maBamOTP,
      raw.soLanThu,
      raw.soLanThuToiDa,
      raw.thoiDiemHetHan,
      raw.thoiDiemSuDung,
      raw.thoiDiemTao,
    );
  }

  async findLatestByProfileId(
    maHoSo: string,
  ): Promise<CampusEmailVerificationTokenEntity | null> {
    const raw = await this.prisma.campusEmailVerificationToken.findFirst({
      where: { maHoSo },
      orderBy: { thoiDiemTao: 'desc' },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findLatestByProfileAndEmail(
    maHoSo: string,
    emailTruong: string,
  ): Promise<CampusEmailVerificationTokenEntity | null> {
    const raw = await this.prisma.campusEmailVerificationToken.findFirst({
      where: { maHoSo, emailTruong },
      orderBy: { thoiDiemTao: 'desc' },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async countRequestsSince(
    maHoSo: string,
    since: Date,
  ): Promise<number> {
    return this.prisma.campusEmailVerificationToken.count({
      where: {
        maHoSo,
        thoiDiemTao: { gte: since },
      },
    });
  }

  async createOtpAndInvalidatePending(data: {
    maHoSo: string;
    emailTruong: string;
    maBamOTP: string;
    thoiDiemHetHan: Date;
    soLanThuToiDa: number;
  }): Promise<CampusEmailVerificationTokenEntity> {
    const now = new Date();
    const raw = await this.prisma.$transaction(async (tx) => {
      await tx.campusEmailVerificationToken.updateMany({
        where: {
          maHoSo: data.maHoSo,
          thoiDiemSuDung: null,
        },
        data: {
          thoiDiemSuDung: now,
        },
      });

      return tx.campusEmailVerificationToken.create({
        data: {
          maHoSo: data.maHoSo,
          emailTruong: data.emailTruong,
          maBamOTP: data.maBamOTP,
          thoiDiemHetHan: data.thoiDiemHetHan,
          soLanThuToiDa: data.soLanThuToiDa,
        },
      });
    });

    return this.toDomain(raw);
  }

  async deleteTokenById(tokenId: string): Promise<void> {
    await this.prisma.campusEmailVerificationToken.deleteMany({
      where: { maToken: tokenId },
    });
  }

  async incrementFailedAttempts(
    tokenId: string,
  ): Promise<CampusEmailVerificationTokenEntity | null> {
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.campusEmailVerificationToken.findUnique({
        where: { maToken: tokenId },
      });
      if (!existing || existing.thoiDiemSuDung !== null) {
        return null;
      }

      const nextAttempts = existing.soLanThu + 1;
      return tx.campusEmailVerificationToken.update({
        where: { maToken: tokenId },
        data: {
          soLanThu: nextAttempts,
          ...(nextAttempts >= existing.soLanThuToiDa ? { thoiDiemSuDung: now } : {}),
        },
      });
    });

    return updated ? this.toDomain(updated) : null;
  }

  async consumeOtpAndVerifyProfile(params: {
    tokenId: string;
    maHoSo: string;
    maTaiKhoan: string;
    emailTruong: string;
    now: Date;
    soLanThuToiDa: number;
  }): Promise<ConsumeCampusOtpResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const consumeResult = await tx.campusEmailVerificationToken.updateMany({
          where: {
            maToken: params.tokenId,
            maHoSo: params.maHoSo,
            emailTruong: params.emailTruong,
            thoiDiemSuDung: null,
            thoiDiemHetHan: { gt: params.now },
            soLanThu: { lt: params.soLanThuToiDa },
          },
          data: {
            thoiDiemSuDung: params.now,
          },
        });

        if (consumeResult.count === 0) {
          return 'TOKEN_INVALID_OR_CONSUMED';
        }

        const existingOwner = await tx.studentProfile.findFirst({
          where: {
            emailTruong: params.emailTruong,
            daXacMinhTruong: true,
            maHoSo: { not: params.maHoSo },
          },
          select: { maHoSo: true },
        });

        if (existingOwner) {
          throw new CampusEmailConflictSignal();
        }

        await tx.studentProfile.update({
          where: { maHoSo: params.maHoSo },
          data: {
            daXacMinhTruong: true,
            emailTruong: params.emailTruong,
            thoiDiemXacMinhTruong: params.now,
          },
        });

        await tx.campusEmailVerificationToken.updateMany({
          where: {
            maHoSo: params.maHoSo,
            thoiDiemSuDung: null,
          },
          data: {
            thoiDiemSuDung: params.now,
          },
        });

        await tx.auditLog.create({
          data: {
            maNguoiThucHien: params.maTaiKhoan,
            hanhDong: 'CAMPUS_EMAIL_VERIFIED',
            loaiThucThe: 'StudentProfile',
            maThucThe: params.maHoSo,
            duLieuBoSung: {
              emailTruong: params.emailTruong,
              verifiedAt: params.now.toISOString(),
            },
          },
        });

        return 'VERIFIED';
      });
    } catch (err: unknown) {
      if (err instanceof CampusEmailConflictSignal) {
        return 'EMAIL_ALREADY_IN_USE';
      }
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        return 'EMAIL_ALREADY_IN_USE';
      }
      throw err;
    }
  }
}

class CampusEmailConflictSignal extends Error {
  constructor() {
    super('CAMPUS_EMAIL_ALREADY_IN_USE');
  }
}

