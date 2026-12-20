import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

@Injectable()
export class FrontendOriginGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const origin = request.get('origin');
    const allowedOrigins =
      this.configService.getOrThrow<string[]>('FRONTEND_ORIGINS');

    if (!origin || !allowedOrigins.includes(origin)) {
      throw new ForbiddenException('Request origin is not allowed');
    }

    return true;
  }
}
