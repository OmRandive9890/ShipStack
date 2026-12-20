import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
} from '../auth.constants.js';

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const origin = request.get('origin');
    const allowedOrigins =
      this.configService.getOrThrow<string[]>('FRONTEND_ORIGINS');
    const headerToken = request.get(CSRF_HEADER_NAME);
    const cookieToken = request.cookies?.[CSRF_COOKIE_NAME];
    const tokensMatch =
      typeof headerToken === 'string' &&
      typeof cookieToken === 'string' &&
      Buffer.byteLength(headerToken) === Buffer.byteLength(cookieToken) &&
      timingSafeEqual(Buffer.from(headerToken), Buffer.from(cookieToken));

    if (
      !origin ||
      !allowedOrigins.includes(origin) ||
      !tokensMatch
    ) {
      throw new ForbiddenException('CSRF validation failed');
    }

    return true;
  }
}
