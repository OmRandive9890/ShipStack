import {
  ConflictException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, createHash } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../database/database.service.js';
import { REFRESH_TOKEN_TTL_MS } from './auth.constants.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { PasswordService } from './password.service.js';

export interface AuthProfile {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthResult {
  user: AuthProfile;
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyPasswordHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly jwtService: JwtService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.getDummyPasswordHash();
  }

  async register(registerDto: RegisterDto): Promise<AuthProfile> {
    const email = registerDto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await this.passwordService.hash(registerDto.password);

    try {
      return await this.prisma.user.create({
        data: {
          name: registerDto.name.trim(),
          email,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }

      throw error;
    }
  }

  async login(loginDto: LoginDto): Promise<AuthResult> {
    const email = loginDto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const usablePasswordHash =
      user?.passwordHash ?? (await this.getDummyPasswordHash());
    const passwordMatches = await this.passwordService.verify(
      usablePasswordHash,
      loginDto.password,
    );

    if (!user || !user.passwordHash || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.createAuthenticatedSession(user.id, user);
  }

  async createAuthenticatedSession(
    userId: string,
    profile?: AuthProfile,
  ): Promise<AuthResult> {
    const user = profile
      ? {
          id: profile.id,
          name: profile.name,
          email: profile.email,
          createdAt: profile.createdAt,
          updatedAt: profile.updatedAt,
        }
      : await this.getProfile(userId);
    const { accessToken, refreshToken } = await this.createSession(userId);
    return { user, accessToken, refreshToken };
  }

  async refresh(rawRefreshToken: string): Promise<AuthResult> {
    const tokenHash = this.hashRefreshToken(rawRefreshToken);
    const currentToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });
    const now = new Date();

    if (
      !currentToken ||
      currentToken.revokedAt ||
      currentToken.expiresAt <= now
    ) {
      throw new UnauthorizedException('Authentication required');
    }

    const refreshToken = randomBytes(64).toString('base64url');
    const nextSession = await this.prisma.$transaction(async (transaction) => {
      const revoked = await transaction.refreshToken.updateMany({
        where: {
          id: currentToken.id,
          tokenHash,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });

      if (revoked.count !== 1) {
        throw new UnauthorizedException('Authentication required');
      }

      return transaction.refreshToken.create({
        data: {
          tokenHash: this.hashRefreshToken(refreshToken),
          userId: currentToken.userId,
          expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
        },
        select: { id: true },
      });
    });

    const accessToken = await this.jwtService.signAsync({
      sub: currentToken.userId,
      sid: nextSession.id,
    });

    return {
      user: currentToken.user,
      accessToken,
      refreshToken,
    };
  }

  async getProfile(userId: string): Promise<AuthProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    return user;
  }

  async logout(sessionId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async createSession(userId: string) {
    const refreshToken = randomBytes(64).toString('base64url');
    const session = await this.prisma.refreshToken.create({
      data: {
        tokenHash: this.hashRefreshToken(refreshToken),
        userId,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
      select: { id: true },
    });
    const accessToken = await this.jwtService.signAsync({
      sub: userId,
      sid: session.id,
    });

    return { accessToken, refreshToken };
  }

  private async getDummyPasswordHash(): Promise<string> {
    this.dummyPasswordHash ??= this.passwordService.hash(
      randomBytes(32).toString('base64url'),
    );
    return this.dummyPasswordHash;
  }

  private hashRefreshToken(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }
}
