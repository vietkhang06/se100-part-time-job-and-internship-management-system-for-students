import { Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { IUserRepository, CreateUserData } from '../../domain/repositories/user.repository.interface';
import { UserEntity } from '../../domain/entities/user.entity';
import { UserRole, UserStatus } from '@campusjob/contracts';

@Injectable()
export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: User): UserEntity {
    return new UserEntity(
      raw.maTaiKhoan,
      raw.email,
      raw.matKhauBam,
      raw.hoTen,
      raw.vaiTro as UserRole,
      raw.trangThai as UserStatus,
      raw.soDienThoai,
      raw.thoiDiemXacMinhEmail,
      raw.thoiDiemTao,
      raw.thoiDiemCapNhat,
      raw.phienBanToken,
    );
  }

  async findById(id: string): Promise<UserEntity | null> {
    const raw = await this.prisma.user.findUnique({ where: { maTaiKhoan: id } });
    return raw ? this.toDomain(raw) : null;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    const raw = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    return raw ? this.toDomain(raw) : null;
  }

  async create(user: CreateUserData): Promise<UserEntity> {
    const raw = await this.prisma.user.create({
      data: {
        email: user.email.toLowerCase().trim(),
        matKhauBam: user.matKhauBam,
        hoTen: user.hoTen,
        soDienThoai: user.soDienThoai ?? null,
        vaiTro: user.vaiTro,
        trangThai: user.trangThai,
        thoiDiemXacMinhEmail: user.thoiDiemXacMinhEmail ?? null,
      },
    });
    return this.toDomain(raw);
  }

  async createWithVerificationToken(
    user: CreateUserData,
    maBamToken: string,
    thoiDiemHetHan: Date,
  ): Promise<{ user: UserEntity; tokenId: string }> {
    return await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: user.email.toLowerCase().trim(),
          matKhauBam: user.matKhauBam,
          hoTen: user.hoTen,
          soDienThoai: user.soDienThoai ?? null,
          vaiTro: user.vaiTro,
          trangThai: user.trangThai,
          thoiDiemXacMinhEmail: user.thoiDiemXacMinhEmail ?? null,
        },
      });

      const tokenRecord = await tx.emailVerificationToken.create({
        data: {
          maTaiKhoan: createdUser.maTaiKhoan,
          maBamToken,
          thoiDiemHetHan,
        },
      });

      await tx.auditLog.create({
        data: {
          maNguoiThucHien: createdUser.maTaiKhoan,
          hanhDong: 'USER_REGISTERED',
          loaiThucThe: 'User',
          maThucThe: createdUser.maTaiKhoan,
          duLieuBoSung: { vaiTro: createdUser.vaiTro },
        },
      });

      return {
        user: this.toDomain(createdUser),
        tokenId: tokenRecord.maToken,
      };
    });
  }

  async updateStatus(id: string, status: UserEntity['trangThai']): Promise<UserEntity> {
    const raw = await this.prisma.user.update({
      where: { maTaiKhoan: id },
      data: { trangThai: status },
    });
    return this.toDomain(raw);
  }

  async updatePassword(id: string, matKhauBam: string): Promise<UserEntity> {
    const raw = await this.prisma.user.update({
      where: { maTaiKhoan: id },
      data: { matKhauBam },
    });
    return this.toDomain(raw);
  }

  async changePasswordAndRevokeSessions(
    maTaiKhoan: string,
    newPasswordHash: string,
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { maTaiKhoan: maTaiKhoan },
        data: { matKhauBam: newPasswordHash },
      });

      await tx.authSession.updateMany({
        where: {
          maTaiKhoan,
          thoiDiemThuHoi: null,
        },
        data: {
          thoiDiemThuHoi: now,
        },
      });

      await tx.auditLog.create({
        data: {
          maNguoiThucHien: maTaiKhoan,
          hanhDong: 'PASSWORD_CHANGED',
          loaiThucThe: 'User',
          maThucThe: maTaiKhoan,
          duLieuBoSung: { ghiChu: 'Password changed by user and existing sessions revoked' },
        },
      });
    });
  }
}
