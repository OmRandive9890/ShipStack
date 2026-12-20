import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../database/database.service.js';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const GITHUB_OAUTH_STATE_COOKIE = 'shipstack_github_oauth_state';
export const GITHUB_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export type GitHubOAuthErrorCode =
  | 'account_link_conflict'
  | 'authorization_failed'
  | 'cancelled'
  | 'email_unavailable'
  | 'invalid_state'
  | 'not_configured'
  | 'provider_unavailable';

export class GitHubOAuthError extends Error {
  constructor(readonly code: GitHubOAuthErrorCode) {
    super(code);
    this.name = 'GitHubOAuthError';
  }
}

interface OAuthStateData {
  state: string;
  frontendOrigin: string;
  returnPath: '/login' | '/register';
}

interface SignedOAuthStateData extends OAuthStateData {
  issuedAt: number;
  signature: string;
}

interface FrontendTarget {
  frontendOrigin: string;
  returnPath: '/login' | '/register';
}

interface GitHubProfile {
  id: number;
  login: string;
  name: string | null;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

@Injectable()
export class GitHubOAuthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  createAuthorizationRequest(referer?: string): {
    authorizationUrl: string;
    stateCookie: string;
  } {
    const config = this.getGitHubConfiguration();
    const { frontendOrigin, returnPath } = this.getFrontendTarget(referer);
    const state = randomBytes(32).toString('base64url');
    const stateData = {
      state,
      frontendOrigin,
      returnPath,
      issuedAt: Date.now(),
    };
    const signature = this.signState(JSON.stringify(stateData)).toString(
      'base64url',
    );
    const stateCookie = Buffer.from(
      JSON.stringify({
        ...stateData,
        signature,
      } satisfies SignedOAuthStateData),
    ).toString('base64url');
    const authorizationUrl = new URL(
      'https://github.com/login/oauth/authorize',
    );
    authorizationUrl.searchParams.set('client_id', config.clientId);
    authorizationUrl.searchParams.set('redirect_uri', config.callbackUrl);
    authorizationUrl.searchParams.set('scope', 'read:user user:email');
    authorizationUrl.searchParams.set('state', state);

    return { authorizationUrl: authorizationUrl.toString(), stateCookie };
  }

  getErrorRedirect(
    stateCookie: string | undefined,
    code: GitHubOAuthErrorCode,
  ): string {
    const target =
      this.readStateCookie(stateCookie) ?? this.getDefaultFrontendTarget();
    const redirect = new URL(target.returnPath, target.frontendOrigin);
    redirect.searchParams.set('oauth_error', code);
    return redirect.toString();
  }

  getSuccessRedirect(frontendOrigin: string): string {
    return new URL('/', frontendOrigin).toString();
  }

  async authenticateCallback(
    code: string | undefined,
    state: string | undefined,
    stateCookie: string | undefined,
    providerError: string | undefined,
  ): Promise<{ userId: string; frontendOrigin: string }> {
    const stateData = this.readStateCookie(stateCookie);
    if (!state || !stateData || !this.statesMatch(state, stateData.state)) {
      throw new GitHubOAuthError('invalid_state');
    }

    if (providerError) {
      throw new GitHubOAuthError(
        providerError === 'access_denied'
          ? 'cancelled'
          : 'authorization_failed',
      );
    }
    if (!code || code.length > 2048) {
      throw new GitHubOAuthError('authorization_failed');
    }

    const config = this.getGitHubConfiguration();
    const accessToken = await this.exchangeCode(code, config);
    const profile = await this.getGitHubProfile(accessToken);
    const email = await this.getVerifiedEmail(accessToken);
    const userId = await this.resolveUser(profile, email);

    return { userId, frontendOrigin: stateData.frontendOrigin };
  }

  private getGitHubConfiguration(): {
    clientId: string;
    clientSecret: string;
    callbackUrl: string;
  } {
    const clientId = this.configService.get<string>('GITHUB_CLIENT_ID')?.trim();
    const clientSecret = this.configService
      .get<string>('GITHUB_CLIENT_SECRET')
      ?.trim();
    const callbackUrl = this.configService
      .get<string>('GITHUB_CALLBACK_URL')
      ?.trim();

    if (!clientId || !clientSecret || !callbackUrl) {
      throw new GitHubOAuthError('not_configured');
    }

    return { clientId, clientSecret, callbackUrl };
  }

  private getFrontendTarget(referer?: string): FrontendTarget {
    const origins = this.configService.getOrThrow<string[]>('FRONTEND_ORIGINS');
    const defaultTarget = this.getDefaultFrontendTarget();
    if (!referer) {
      return defaultTarget;
    }

    try {
      const refererUrl = new URL(referer);
      if (!origins.includes(refererUrl.origin)) {
        return defaultTarget;
      }

      return {
        frontendOrigin: refererUrl.origin,
        returnPath:
          refererUrl.pathname === '/register' ? '/register' : '/login',
      };
    } catch {
      return defaultTarget;
    }
  }

  private getDefaultFrontendTarget(): FrontendTarget {
    const origins = this.configService.getOrThrow<string[]>('FRONTEND_ORIGINS');
    return {
      frontendOrigin: origins[0],
      returnPath: '/login',
    };
  }

  private readStateCookie(value?: string): OAuthStateData | null {
    if (!value || value.length > 2048) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(
        Buffer.from(value, 'base64url').toString('utf8'),
      );
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        !('state' in parsed) ||
        typeof parsed.state !== 'string' ||
        !('frontendOrigin' in parsed) ||
        typeof parsed.frontendOrigin !== 'string' ||
        !('returnPath' in parsed) ||
        (parsed.returnPath !== '/login' && parsed.returnPath !== '/register') ||
        !('issuedAt' in parsed) ||
        typeof parsed.issuedAt !== 'number' ||
        !Number.isSafeInteger(parsed.issuedAt) ||
        !('signature' in parsed) ||
        typeof parsed.signature !== 'string'
      ) {
        return null;
      }

      const currentTime = Date.now();
      if (
        parsed.issuedAt > currentTime + 30_000 ||
        currentTime - parsed.issuedAt > GITHUB_OAUTH_STATE_TTL_MS
      ) {
        return null;
      }

      const serializedState = JSON.stringify({
        state: parsed.state,
        frontendOrigin: parsed.frontendOrigin,
        returnPath: parsed.returnPath,
        issuedAt: parsed.issuedAt,
      });
      const expectedSignature = this.signState(serializedState);
      const providedSignature = Buffer.from(parsed.signature, 'base64url');
      if (
        expectedSignature.length !== providedSignature.length ||
        !timingSafeEqual(expectedSignature, providedSignature)
      ) {
        return null;
      }

      const allowedOrigins =
        this.configService.getOrThrow<string[]>('FRONTEND_ORIGINS');
      if (!allowedOrigins.includes(parsed.frontendOrigin)) {
        return null;
      }

      return {
        state: parsed.state,
        frontendOrigin: parsed.frontendOrigin,
        returnPath: parsed.returnPath,
      };
    } catch {
      return null;
    }
  }

  private statesMatch(state: string, storedState: string): boolean {
    if (state.length > 256 || storedState.length > 256) {
      return false;
    }
    const stateBytes = Buffer.from(state);
    const storedStateBytes = Buffer.from(storedState);
    return (
      stateBytes.length === storedStateBytes.length &&
      timingSafeEqual(stateBytes, storedStateBytes)
    );
  }

  private signState(serializedState: string): Buffer {
    const secret = this.configService.getOrThrow<string>('JWT_SECRET');
    return createHmac('sha256', secret)
      .update('shipstack-github-oauth-state\0')
      .update(serializedState)
      .digest();
  }

  private async exchangeCode(
    code: string,
    config: { clientId: string; clientSecret: string; callbackUrl: string },
  ): Promise<string> {
    const payload = await this.requestGitHubJson(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.callbackUrl,
        }),
      },
      'authorization_failed',
    );

    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('access_token' in payload) ||
      typeof payload.access_token !== 'string' ||
      'error' in payload
    ) {
      throw new GitHubOAuthError('authorization_failed');
    }

    return payload.access_token;
  }

  private async getGitHubProfile(accessToken: string): Promise<GitHubProfile> {
    const payload = await this.requestGitHubJson(
      'https://api.github.com/user',
      this.githubApiOptions(accessToken),
      'provider_unavailable',
    );

    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('id' in payload) ||
      typeof payload.id !== 'number' ||
      !Number.isSafeInteger(payload.id) ||
      payload.id < 1 ||
      !('login' in payload) ||
      typeof payload.login !== 'string' ||
      !payload.login.trim() ||
      !('name' in payload) ||
      (payload.name !== null && typeof payload.name !== 'string')
    ) {
      throw new GitHubOAuthError('provider_unavailable');
    }

    return {
      id: payload.id,
      login: payload.login.trim(),
      name: payload.name,
    };
  }

  private async getVerifiedEmail(accessToken: string): Promise<string> {
    const payload = await this.requestGitHubJson(
      'https://api.github.com/user/emails',
      this.githubApiOptions(accessToken),
      'provider_unavailable',
    );

    if (!Array.isArray(payload)) {
      throw new GitHubOAuthError('provider_unavailable');
    }

    const emails = payload.filter(
      (email): email is GitHubEmail =>
        typeof email === 'object' &&
        email !== null &&
        'email' in email &&
        typeof email.email === 'string' &&
        'primary' in email &&
        typeof email.primary === 'boolean' &&
        'verified' in email &&
        typeof email.verified === 'boolean',
    );
    const selected =
      emails.find((email) => email.primary && email.verified) ??
      emails.find((email) => email.verified);
    const normalizedEmail = selected?.email.trim().toLowerCase();

    if (
      !normalizedEmail ||
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      throw new GitHubOAuthError('email_unavailable');
    }

    return normalizedEmail;
  }

  private async resolveUser(
    profile: GitHubProfile,
    email: string,
  ): Promise<string> {
    const providerAccountId = String(profile.id);
    const name = (profile.name?.trim() || profile.login).slice(0, 100);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const linkedAccount = await transaction.user.findUnique({
          where: {
            authProvider_providerAccountId: {
              authProvider: 'github',
              providerAccountId,
            },
          },
          select: { id: true },
        });
        if (linkedAccount) {
          return linkedAccount.id;
        }

        const emailAccount = await transaction.user.findUnique({
          where: { email },
          select: {
            id: true,
            providerAccountId: true,
          },
        });
        if (emailAccount) {
          if (emailAccount.providerAccountId) {
            throw new GitHubOAuthError('account_link_conflict');
          }

          const linked = await transaction.user.updateMany({
            where: { id: emailAccount.id, providerAccountId: null },
            data: { authProvider: 'github', providerAccountId },
          });
          if (linked.count === 1) {
            return emailAccount.id;
          }

          const concurrentLink = await transaction.user.findUnique({
            where: {
              authProvider_providerAccountId: {
                authProvider: 'github',
                providerAccountId,
              },
            },
            select: { id: true },
          });
          if (concurrentLink) {
            return concurrentLink.id;
          }
          throw new GitHubOAuthError('account_link_conflict');
        }

        const created = await transaction.user.create({
          data: {
            email,
            name,
            authProvider: 'github',
            providerAccountId,
          },
          select: { id: true },
        });
        return created.id;
      });
    } catch (error) {
      if (error instanceof GitHubOAuthError) {
        throw error;
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const linkedAccount = await this.prisma.user.findUnique({
          where: {
            authProvider_providerAccountId: {
              authProvider: 'github',
              providerAccountId,
            },
          },
          select: { id: true },
        });
        if (linkedAccount) {
          return linkedAccount.id;
        }
        throw new GitHubOAuthError('account_link_conflict');
      }
      throw error;
    }
  }

  private githubApiOptions(accessToken: string): RequestInit {
    return {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': 'ShipStack',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    };
  }

  private async requestGitHubJson(
    url: string,
    options: RequestInit,
    responseError: 'authorization_failed' | 'provider_unavailable',
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new GitHubOAuthError('provider_unavailable');
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new GitHubOAuthError('provider_unavailable');
    }

    if (!response.ok) {
      throw new GitHubOAuthError(responseError);
    }

    return payload;
  }
}
