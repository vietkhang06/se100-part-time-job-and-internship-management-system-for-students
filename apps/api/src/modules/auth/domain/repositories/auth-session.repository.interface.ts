import { AuthSessionEntity } from '../entities/auth-session.entity';

export const AUTH_SESSION_REPOSITORY_TOKEN = Symbol('AUTH_SESSION_REPOSITORY_TOKEN');

export interface CreateAuthSessionData {
  maTaiKhoan: string;
  phienBanToken: number;
  maBamToken: string;
  nhomToken: string;
  thoiDiemHetHan: Date;
  trinhDuyet?: string | null;
  diaChiIP?: string | null;
}

export interface IAuthSessionRepository {
  create(data: CreateAuthSessionData): Promise<AuthSessionEntity>;
  findByTokenHash(maBamToken: string): Promise<AuthSessionEntity | null>;
  findById(id: string): Promise<AuthSessionEntity | null>;
  revokeById(id: string): Promise<void>;
  revokeFamily(nhomToken: string): Promise<void>;
  revokeAllForUser(maTaiKhoan: string): Promise<void>;
  rotateSession(
    oldSessionId: string,
    newSessionData: CreateAuthSessionData,
  ): Promise<AuthSessionEntity>;
}
