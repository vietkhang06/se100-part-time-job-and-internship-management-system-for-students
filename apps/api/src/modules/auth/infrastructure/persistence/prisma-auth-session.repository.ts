import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthSession, Prisma, UserStatus } from '@prisma/client';
import { AuthErrorCode } from '@campusjob/contracts';
import { lockUserRow } from '../../../../shared/database/lock-user-row';
import { PrismaService } from '../../../../shared/database/prisma.service';
import {
  IAuthSessionRepository,
  CreateAuthSessionData,
} from '../../domain/repositories/auth-session.repository.interface';
import { AuthSessionEntity } from '../../domain/entities/auth-session.entity';

@Injectable()
export class PrismaAuthSessionRepository implements IAuthSessionRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: AuthSession): AuthSessionEntity {
    return new AuthSessionEntity(
      raw.maPhien,
      raw.maTaiKhoan,
      raw.maBamToken,
      raw.nhomToken,
      raw.thoiDiemHetHan,
      raw.thoiDiemThuHoi,
      raw.trinhDuyet,
      raw.diaChiIP,
      raw.thoiDiemTao,
    );
  }

  private async requireCurrentAccount(tx: Prisma.TransactionClient, data: CreateAuthSessionData) {
    await lockUserRow(tx, data.maTaiKhoan);
    const account = await tx.user.findUnique({
      where: { maTaiKhoan: data.maTaiKhoan },
      select: { trangThai: true, phienBanToken: true },
    });
    if (account?.trangThai !== UserStatus.ACTIVE || account.phienBanToken !== data.phienBanToken) {
      throw new UnauthorizedException({
        message: 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.',
        code: AuthErrorCode.UNAUTHORIZED,
      });
    }
  }

  private createSession(tx: Prisma.TransactionClient, data: CreateAuthSessionData) {
    return tx.authSession.create({
      data: {
        maTaiKhoan: data.maTaiKhoan,
        maBamToken: data.maBamToken,
        nhomToken: data.nhomToken,
        thoiDiemHetHan: data.thoiDiemHetHan,
        trinhDuyet: data.trinhDuyet ?? null,
        diaChiIP: data.diaChiIP ?? null,
      },
    });
  }

  async create(data: CreateAuthSessionData): Promise<AuthSessionEntity> {
    return this.prisma.$transaction(async (tx) => {
      await this.requireCurrentAccount(tx, data);
      return this.toDomain(await this.createSession(tx, data));
    });
  }

  async findByTokenHash(maBamToken: string): Promise<AuthSessionEntity | null> {
    const raw = await this.prisma.authSession.findFirst({
      where: { maBamToken },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async findById(id: string): Promise<AuthSessionEntity | null> {
    const raw = await this.prisma.authSession.findUnique({
      where: { maPhien: id },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async revokeById(id: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { maPhien: id, thoiDiemThuHoi: null },
      data: { thoiDiemThuHoi: new Date() },
    });
  }

  async revokeFamily(nhomToken: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { nhomToken, thoiDiemThuHoi: null },
      data: { thoiDiemThuHoi: new Date() },
    });
  }

  async revokeAllForUser(maTaiKhoan: string): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { maTaiKhoan, thoiDiemThuHoi: null },
      data: { thoiDiemThuHoi: new Date() },
    });
  }

  async rotateSession(
    oldSessionId: string,
    newSessionData: CreateAuthSessionData,
  ): Promise<AuthSessionEntity> {
    return this.prisma.$transaction(async (tx) => {
      await this.requireCurrentAccount(tx, newSessionData);
      const now = new Date();
      const revoked = await tx.authSession.updateMany({
        where: { maPhien: oldSessionId, maTaiKhoan: newSessionData.maTaiKhoan, thoiDiemThuHoi: null, thoiDiemHetHan: { gt: now } },
        data: { thoiDiemThuHoi: now },
      });
      if (revoked.count !== 1) {
        throw new UnauthorizedException({
          message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          code: AuthErrorCode.REFRESH_TOKEN_INVALID,
        });
      }

      return this.toDomain(await this.createSession(tx, newSessionData));
    });
  }
}
