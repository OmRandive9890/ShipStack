import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import {
  ACCESS_COOKIE_NAME,
  ACCESS_TOKEN_TTL_SECONDS,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
  type AuthenticatedUser,
} from './auth.constants.js';
import { AuthService } from './auth.service.js';
import type { AuthResult } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { CsrfGuard } from './guards/csrf.guard.js';
import { FrontendOriginGuard } from './guards/frontend-origin.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import {
  GitHubOAuthError,
  GitHubOAuthService,
  GITHUB_OAUTH_STATE_COOKIE,
  GITHUB_OAUTH_STATE_TTL_MS,
} from './github-oauth.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
    private readonly githubOAuthService: GitHubOAuthService,
  ) {}

  @Post('register')
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Get('csrf')
  @UseGuards(FrontendOriginGuard)
  issueCsrfToken(@Res({ passthrough: true }) response: Response) {
    const csrfToken = randomBytes(32).toString('base64url');
    response.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: true,
      secure: this.isProduction(),
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: REFRESH_TOKEN_TTL_MS,
    });

    return { csrfToken };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(loginDto);
    this.setAuthCookies(response, result);
    return result.user;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = this.getCookie(request, REFRESH_COOKIE_NAME);
    if (!refreshToken) {
      this.clearAuthCookies(response);
      throw new UnauthorizedException('Authentication required');
    }

    try {
      const result = await this.authService.refresh(refreshToken);
      this.setAuthCookies(response, result);
      return result.user;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        this.clearAuthCookies(response);
      }
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, CsrfGuard)
  async logout(
    @Req() request: Request & { user: AuthenticatedUser },
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.logout(request.user.sessionId);
    this.clearAuthCookies(response);
    return { status: 'ok' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getCurrentUser(@Req() request: Request & { user: AuthenticatedUser }) {
    return this.authService.getProfile(request.user.userId);
  }

  @Get('github')
  startGitHubOAuth(@Req() request: Request, @Res() response: Response): void {
    try {
      const authorization = this.githubOAuthService.createAuthorizationRequest(
        request.get('referer'),
      );
      response.cookie(GITHUB_OAUTH_STATE_COOKIE, authorization.stateCookie, {
        httpOnly: true,
        secure: this.isProduction(),
        sameSite: 'lax',
        path: '/api/auth/github',
        maxAge: GITHUB_OAUTH_STATE_TTL_MS,
      });
      response.redirect(302, authorization.authorizationUrl);
    } catch (error) {
      if (!(error instanceof GitHubOAuthError)) {
        throw error;
      }
      response.redirect(
        302,
        this.githubOAuthService.getErrorRedirect(undefined, error.code),
      );
    }
  }

  @Get('github/callback')
  async finishGitHubOAuth(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
    @Res() response: Response,
  ): Promise<void> {
    const stateCookie = request.cookies?.[GITHUB_OAUTH_STATE_COOKIE];
    response.clearCookie(GITHUB_OAUTH_STATE_COOKIE, {
      httpOnly: true,
      secure: this.isProduction(),
      sameSite: 'lax',
      path: '/api/auth/github',
    });

    let result: { userId: string; frontendOrigin: string };
    try {
      result = await this.githubOAuthService.authenticateCallback(
        typeof query['code'] === 'string' ? query['code'] : undefined,
        typeof query['state'] === 'string' ? query['state'] : undefined,
        stateCookie,
        typeof query['error'] === 'string' ? query['error'] : undefined,
      );
    } catch (error) {
      if (!(error instanceof GitHubOAuthError)) {
        throw error;
      }
      response.redirect(
        302,
        this.githubOAuthService.getErrorRedirect(stateCookie, error.code),
      );
      return;
    }

    const session = await this.authService.createAuthenticatedSession(
      result.userId,
    );
    this.setAuthCookies(response, session);
    response.redirect(
      302,
      this.githubOAuthService.getSuccessRedirect(result.frontendOrigin),
    );
  }

  private setAuthCookies(response: Response, tokens: AuthResult): void {
    const secure = this.isProduction();
    response.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api',
      maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
    });
    response.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: REFRESH_TOKEN_TTL_MS,
    });
  }

  private clearAuthCookies(response: Response): void {
    const secure = this.isProduction();
    response.clearCookie(ACCESS_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api',
    });
    response.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api/auth',
    });
    response.clearCookie(CSRF_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api/auth',
    });
  }

  private getCookie(request: Request, name: string): string | undefined {
    return request.cookies?.[name];
  }

  private isProduction(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }
}
