import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthContext } from '@campusjob/contracts';

/** Authenticate public visitors with the same signature and account checks as protected routes. */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = AuthContext>(
    err: unknown,
    user: TUser | null | false,
    _info: unknown,
    _context: ExecutionContext,
    _status?: number,
  ): TUser {
    // Invalid/expired credentials remain anonymous on this public route. Do not
    // turn infrastructure failures from JwtStrategy.validate into anonymous visits.
    if (err && !(err instanceof UnauthorizedException) && !(err instanceof ForbiddenException)) {
      throw err;
    }
    return (err ? undefined : user || undefined) as TUser;
  }
}
