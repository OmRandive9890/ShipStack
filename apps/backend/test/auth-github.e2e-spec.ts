import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { createHash, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import {
  ACCESS_COOKIE_NAME,
  CSRF_HEADER_NAME,
  REFRESH_COOKIE_NAME,
} from '../src/auth/auth.constants.js';
import {
  GITHUB_OAUTH_STATE_COOKIE,
  GITHUB_OAUTH_STATE_TTL_MS,
} from '../src/auth/github-oauth.service.js';
import { PasswordService } from '../src/auth/password.service.js';
import { PrismaService } from '../src/database/database.service.js';

const frontendOrigin = 'http://localhost:5173';
const githubId = 87654321;
const githubAccessToken = 'test-github-access-token';

describe('GitHub OAuth (e2e)', () => {
  let app: INestApplication<App>;
  let prismaService: PrismaService;
  let passwordService: PasswordService;
  const registeredEmails: string[] = [];
  const previousEnvironment = {
    clientId: process.env['GITHUB_CLIENT_ID'],
    clientSecret: process.env['GITHUB_CLIENT_SECRET'],
    callbackUrl: process.env['GITHUB_CALLBACK_URL'],
  };

  beforeAll(async () => {
    process.env['GITHUB_CLIENT_ID'] = 'test-github-client-id';
    process.env['GITHUB_CLIENT_SECRET'] = 'test-github-client-secret';
    process.env['GITHUB_CALLBACK_URL'] =
      'http://localhost:3000/api/auth/github/callback';
    const { AppModule } = await import('../src/app.module.js');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        validationError: { target: false, value: false },
      }),
    );
    await app.init();
    prismaService = app.get(PrismaService);
    passwordService = app.get(PasswordService);
  });

  afterAll(async () => {
    if (registeredEmails.length > 0) {
      await prismaService.user.deleteMany({
        where: { email: { in: registeredEmails } },
      });
    }
    await app.close();
    restoreEnvironment('GITHUB_CLIENT_ID', previousEnvironment.clientId);
    restoreEnvironment(
      'GITHUB_CLIENT_SECRET',
      previousEnvironment.clientSecret,
    );
    restoreEnvironment('GITHUB_CALLBACK_URL', previousEnvironment.callbackUrl);
    vi.unstubAllGlobals();
  });

  it('uses state, minimal scopes, backend token exchange, and shared cookies', async () => {
    const agent = request.agent(app.getHttpServer());
    const flow = await beginOAuth(agent, '/register');
    const fetchMock = mockGitHubResponses();
    const response = await finishOAuth(agent, flow, 'valid-code').expect(302);

    const authorizationUrl = new URL(flow.authorizationUrl);
    expect(authorizationUrl.origin).toBe('https://github.com');
    expect(authorizationUrl.pathname).toBe('/login/oauth/authorize');
    expect(authorizationUrl.searchParams.get('scope')).toBe(
      'read:user user:email',
    );
    expect(authorizationUrl.searchParams.get('client_secret')).toBeNull();
    expect(response.headers.location).toBe(`${frontendOrigin}/`);
    expect(response.headers.location).not.toContain(githubAccessToken);
    expect(JSON.stringify(response.body)).not.toContain(githubAccessToken);
    expect(JSON.stringify(response.headers['set-cookie'])).not.toContain(
      githubAccessToken,
    );
    expect(JSON.stringify(response.body)).not.toContain(
      'test-github-client-secret',
    );
    expect(JSON.stringify(response.headers['set-cookie'])).not.toContain(
      'test-github-client-secret',
    );
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${ACCESS_COOKIE_NAME}=`),
        expect.stringContaining(`${REFRESH_COOKIE_NAME}=`),
      ]),
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const tokenRequest = fetchMock.mock.calls[0]?.[1];
    expect(tokenRequest?.body).toContain('test-github-client-secret');
    expect(response.headers.location).not.toContain(
      'test-github-client-secret',
    );

    const email = `github-${githubId}@example.test`;
    const user = await prismaService.user.findUniqueOrThrow({
      where: { email },
    });
    registeredEmails.push(email);
    expect(user).toMatchObject({
      name: 'GitHub Example User',
      email,
      authProvider: 'github',
      providerAccountId: String(githubId),
      passwordHash: null,
    });

    const refreshToken = getCookieValue(
      response.headers['set-cookie'] as string[],
      REFRESH_COOKIE_NAME,
    );
    await expect(
      prismaService.refreshToken.findUnique({
        where: {
          tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
        },
      }),
    ).resolves.toMatchObject({ userId: user.id });
    expect(
      await prismaService.refreshToken.findUnique({
        where: { tokenHash: githubAccessToken },
      }),
    ).toBeNull();

    await agent
      .get('/api/auth/me')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id: user.id, email });
        expect(body).not.toHaveProperty('passwordHash');
      });

    const repeatAgent = request.agent(app.getHttpServer());
    const repeatFlow = await beginOAuth(repeatAgent, '/login');
    mockGitHubResponses();
    await finishOAuth(repeatAgent, repeatFlow, 'another-valid-code').expect(
      302,
    );
    await expect(
      prismaService.user.count({
        where: {
          authProvider: 'github',
          providerAccountId: String(githubId),
        },
      }),
    ).resolves.toBe(1);
  });

  it('rejects missing or mismatched OAuth state without contacting GitHub', async () => {
    const agent = request.agent(app.getHttpServer());
    const flow = await beginOAuth(agent, '/login');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await agent
      .get(
        `/api/auth/github/callback?code=valid-code&state=${encodeURIComponent(`${flow.state}-wrong`)}`,
      )
      .expect(302);

    expect(
      new URL(response.headers.location).searchParams.get('oauth_error'),
    ).toBe('invalid_state');
    expect(fetchMock).not.toHaveBeenCalled();

    const expiredState = await request(app.getHttpServer())
      .get(
        `/api/auth/github/callback?code=valid-code&state=${encodeURIComponent(flow.state)}`,
      )
      .expect(302);
    expect(
      new URL(expiredState.headers.location).searchParams.get('oauth_error'),
    ).toBe('invalid_state');

    const agedAgent = request.agent(app.getHttpServer());
    const agedFlow = await beginOAuth(agedAgent, '/login');
    const currentTime = Date.now();
    vi.setSystemTime(new Date(currentTime + GITHUB_OAUTH_STATE_TTL_MS + 1));
    try {
      const agedResponse = await request(app.getHttpServer())
        .get(
          `/api/auth/github/callback?code=valid-code&state=${encodeURIComponent(agedFlow.state)}`,
        )
        .set('Cookie', `${GITHUB_OAUTH_STATE_COOKIE}=${agedFlow.stateCookie}`)
        .expect(302);
      expect(
        new URL(agedResponse.headers.location).searchParams.get('oauth_error'),
      ).toBe('invalid_state');
    } finally {
      vi.setSystemTime(new Date(currentTime));
    }
  });

  it('handles GitHub cancellation and invalid authorization codes', async () => {
    const cancelledAgent = request.agent(app.getHttpServer());
    const cancelledFlow = await beginOAuth(cancelledAgent, '/register');
    const cancelled = await cancelledAgent
      .get(
        `/api/auth/github/callback?error=access_denied&state=${encodeURIComponent(cancelledFlow.state)}`,
      )
      .expect(302);
    expect(new URL(cancelled.headers.location).pathname).toBe('/register');
    expect(
      new URL(cancelled.headers.location).searchParams.get('oauth_error'),
    ).toBe('cancelled');

    const invalidAgent = request.agent(app.getHttpServer());
    const invalidFlow = await beginOAuth(invalidAgent, '/login');
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: 'bad_verification_code' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const invalidCode = await finishOAuth(
      invalidAgent,
      invalidFlow,
      'invalid-code',
    ).expect(302);

    expect(
      new URL(invalidCode.headers.location).searchParams.get('oauth_error'),
    ).toBe('authorization_failed');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(invalidCode.body)).not.toContain(
      'test-github-client-secret',
    );
  });

  it('rejects unverified email addresses and does not link an existing account', async () => {
    const email = `unverified-${randomUUID()}@example.test`;
    registeredEmails.push(email);
    const passwordHash = await passwordService.hash('ShipStack-Account!2026');
    const existing = await prismaService.user.create({
      data: { email, name: 'Existing Password Account', passwordHash },
    });
    const agent = request.agent(app.getHttpServer());
    const flow = await beginOAuth(agent, '/login');
    mockGitHubResponses({
      id: githubId + 1,
      email,
      verified: false,
    });

    const response = await finishOAuth(agent, flow, 'valid-code').expect(302);
    expect(
      new URL(response.headers.location).searchParams.get('oauth_error'),
    ).toBe('email_unavailable');
    await expect(
      prismaService.user.findUniqueOrThrow({ where: { id: existing.id } }),
    ).resolves.toMatchObject({
      authProvider: 'email',
      providerAccountId: null,
      passwordHash,
    });
  });

  it('links only a verified matching email and preserves email/password login', async () => {
    const email = `linked-${randomUUID()}@example.test`;
    registeredEmails.push(email);
    const password = 'ShipStack-Preserved!2026';
    const passwordHash = await passwordService.hash(password);
    const existing = await prismaService.user.create({
      data: { email, name: 'Existing User', passwordHash },
    });
    const agent = request.agent(app.getHttpServer());
    const flow = await beginOAuth(agent, '/login');
    mockGitHubResponses({
      id: githubId + 2,
      email,
      verified: true,
    });

    await finishOAuth(agent, flow, 'valid-code').expect(302);
    await expect(
      prismaService.user.findUniqueOrThrow({ where: { id: existing.id } }),
    ).resolves.toMatchObject({
      authProvider: 'github',
      providerAccountId: String(githubId + 2),
      passwordHash,
    });

    const loginAgent = request.agent(app.getHttpServer());
    const csrf = await loginAgent
      .get('/api/auth/csrf')
      .set('Origin', frontendOrigin)
      .expect(200);
    await loginAgent
      .post('/api/auth/login')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrf.body.csrfToken)
      .send({ email, password })
      .expect(200);
  });

  it('rejects linking a different GitHub identity to an already linked email', async () => {
    const email = `conflict-${randomUUID()}@example.test`;
    registeredEmails.push(email);
    const existing = await prismaService.user.create({
      data: {
        email,
        name: 'Already Linked',
        authProvider: 'github',
        providerAccountId: 'another-github-id',
      },
    });
    const agent = request.agent(app.getHttpServer());
    const flow = await beginOAuth(agent, '/login');
    mockGitHubResponses({
      id: githubId + 3,
      email,
      verified: true,
    });

    const response = await finishOAuth(agent, flow, 'valid-code').expect(302);
    expect(
      new URL(response.headers.location).searchParams.get('oauth_error'),
    ).toBe('account_link_conflict');
    await expect(
      prismaService.user.findUniqueOrThrow({ where: { id: existing.id } }),
    ).resolves.toMatchObject({
      providerAccountId: 'another-github-id',
    });
  });

  async function beginOAuth(
    agent: ReturnType<typeof request.agent>,
    path: '/login' | '/register',
  ) {
    const response = await agent
      .get('/api/auth/github')
      .set('Referer', `${frontendOrigin}${path}`)
      .expect(302);
    const authorizationUrl = response.headers.location as string;
    const state = new URL(authorizationUrl).searchParams.get('state');
    if (!state) {
      throw new Error('GitHub authorization redirect did not include state');
    }

    const cookies = response.headers['set-cookie'] as string[];
    expect(cookies.join(';')).toContain(`${GITHUB_OAUTH_STATE_COOKIE}=`);
    expect(cookies.join(';')).toContain('HttpOnly');
    expect(cookies.join(';')).toContain('SameSite=Lax');
    return {
      authorizationUrl,
      state,
      stateCookie: getCookieValue(cookies, GITHUB_OAUTH_STATE_COOKIE),
    };
  }

  function finishOAuth(
    agent: ReturnType<typeof request.agent>,
    flow: { state: string },
    code: string,
  ) {
    return agent.get(
      `/api/auth/github/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(flow.state)}`,
    );
  }

  function mockGitHubResponses(options?: {
    id?: number;
    email?: string;
    verified?: boolean;
  }) {
    const id = options?.id ?? githubId;
    const email = options?.email ?? `github-${id}@example.test`;
    const fetchMock = vi.fn(
      async (input: string | URL | Request, _init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url;
        if (url === 'https://github.com/login/oauth/access_token') {
          return new Response(
            JSON.stringify({
              access_token: githubAccessToken,
              token_type: 'bearer',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === 'https://api.github.com/user') {
          return new Response(
            JSON.stringify({
              id,
              login: `github-${id}`,
              name: 'GitHub Example User',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === 'https://api.github.com/user/emails') {
          return new Response(
            JSON.stringify([
              {
                email,
                primary: true,
                verified: options?.verified ?? true,
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        throw new Error(`Unexpected GitHub API URL: ${url}`);
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  function getCookieValue(cookies: string[], name: string): string {
    const cookie = cookies.find((value) => value.startsWith(`${name}=`));
    if (!cookie) {
      throw new Error(`Expected ${name} cookie`);
    }
    return cookie.split(';', 1)[0].slice(name.length + 1);
  }

  function restoreEnvironment(key: string, value: string | undefined): void {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});
