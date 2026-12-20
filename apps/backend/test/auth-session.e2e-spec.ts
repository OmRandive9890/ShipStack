import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { createHash, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  REFRESH_COOKIE_NAME,
} from '../src/auth/auth.constants.js';
import { PasswordService } from '../src/auth/password.service.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/database.service.js';

const frontendOrigin = 'http://localhost:5173';
const testPassword = 'ShipStack-Login!2026';

describe('Authentication and session APIs (e2e)', () => {
  let app: INestApplication<App>;
  let prismaService: PrismaService;
  let passwordService: PasswordService;
  const registeredEmails: string[] = [];

  beforeAll(async () => {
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
  });

  it('logs in, returns a safe profile, and sets HttpOnly cookies', async () => {
    const account = await createAccount();
    const agent = request.agent(app.getHttpServer());
    const csrfToken = await requestCsrfToken(agent);

    const response = await agent
      .post('/api/auth/login')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({ email: ` ${account.email.toUpperCase()} `, password: testPassword })
      .expect(200);

    expect(response.body).toMatchObject({
      id: account.id,
      email: account.email,
      name: 'ShipStack Login User',
    });
    expect(response.body).not.toHaveProperty('passwordHash');
    expect(response.body).not.toHaveProperty('accessToken');
    expect(response.body).not.toHaveProperty('refreshToken');
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${ACCESS_COOKIE_NAME}=`),
        expect.stringContaining(`${REFRESH_COOKIE_NAME}=`),
      ]),
    );
    for (const cookie of response.headers['set-cookie'] as string[]) {
      if (
        cookie.startsWith(`${ACCESS_COOKIE_NAME}=`) ||
        cookie.startsWith(`${REFRESH_COOKIE_NAME}=`)
      ) {
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('SameSite=Strict');
      }
    }

    await agent
      .get('/api/auth/me')
      .set('Origin', frontendOrigin)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          id: account.id,
          email: account.email,
          name: 'ShipStack Login User',
        });
        expect(body).not.toHaveProperty('passwordHash');
      });
  });

  it('returns the same generic unauthorized response for unknown users and wrong passwords', async () => {
    const account = await createAccount();
    const agent = request.agent(app.getHttpServer());
    const csrfToken = await requestCsrfToken(agent);

    const wrongPassword = await agent
      .post('/api/auth/login')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({ email: account.email, password: 'Incorrect-Password!2026' })
      .expect(401);
    const unknownUser = await agent
      .post('/api/auth/login')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({
        email: `unknown-${randomUUID()}@example.test`,
        password: 'Incorrect-Password!2026',
      })
      .expect(401);

    expect(unknownUser.body).toEqual(wrongPassword.body);
    expect(unknownUser.body.message).toBe('Invalid email or password');
  });

  it('rejects missing credentials and requests without a valid CSRF token', async () => {
    const account = await createAccount();
    const agent = request.agent(app.getHttpServer());
    const csrfToken = await requestCsrfToken(agent);

    await agent
      .post('/api/auth/login')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({})
      .expect(400);

    await agent
      .post('/api/auth/login')
      .set('Origin', frontendOrigin)
      .send({ email: account.email, password: testPassword })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/auth/csrf')
      .set('Origin', 'https://untrusted.example')
      .expect(403);
  });

  it('protects /me and rejects malformed access tokens', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=not-a-jwt`)
      .expect(401);
  });

  it('rotates refresh tokens and rejects the previous token', async () => {
    const account = await createAccount();
    const agent = request.agent(app.getHttpServer());
    const csrfToken = await requestCsrfToken(agent);
    const login = await loginAccount(agent, csrfToken, account.email);
    const oldRefreshToken = getCookieValue(
      login.headers['set-cookie'] as string[],
      REFRESH_COOKIE_NAME,
    );

    const oldTokenRecord = await prismaService.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(oldRefreshToken) },
    });
    const refreshed = await agent
      .post('/api/auth/refresh')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrfToken)
      .expect(200);
    const newRefreshToken = getCookieValue(
      refreshed.headers['set-cookie'] as string[],
      REFRESH_COOKIE_NAME,
    );

    expect(newRefreshToken).not.toBe(oldRefreshToken);
    await expect(
      prismaService.refreshToken.findUniqueOrThrow({
        where: { id: oldTokenRecord.id },
      }),
    ).resolves.toMatchObject({ revokedAt: expect.any(Date) });

    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Origin', frontendOrigin)
      .set(
        'Cookie',
        `${CSRF_COOKIE_NAME}=${csrfToken}; ${REFRESH_COOKIE_NAME}=${oldRefreshToken}`,
      )
      .set(CSRF_HEADER_NAME, csrfToken)
      .expect(401);

    await agent.get('/api/auth/me').set('Origin', frontendOrigin).expect(200);
  });

  it('rejects expired and revoked refresh tokens', async () => {
    for (const state of ['expired', 'revoked'] as const) {
      const account = await createAccount();
      const agent = request.agent(app.getHttpServer());
      const csrfToken = await requestCsrfToken(agent);
      const login = await loginAccount(agent, csrfToken, account.email);
      const refreshToken = getCookieValue(
        login.headers['set-cookie'] as string[],
        REFRESH_COOKIE_NAME,
      );
      const tokenHash = hashToken(refreshToken);

      await prismaService.refreshToken.update({
        where: { tokenHash },
        data:
          state === 'expired'
            ? { expiresAt: new Date(Date.now() - 1000) }
            : { revokedAt: new Date() },
      });

      await agent
        .post('/api/auth/refresh')
        .set('Origin', frontendOrigin)
        .set(CSRF_HEADER_NAME, csrfToken)
        .expect(401);
    }
  });

  it('revokes the active session on logout', async () => {
    const account = await createAccount();
    const agent = request.agent(app.getHttpServer());
    const csrfToken = await requestCsrfToken(agent);
    const login = await loginAccount(agent, csrfToken, account.email);
    const accessToken = getCookieValue(
      login.headers['set-cookie'] as string[],
      ACCESS_COOKIE_NAME,
    );
    const refreshToken = getCookieValue(
      login.headers['set-cookie'] as string[],
      REFRESH_COOKIE_NAME,
    );
    const refreshRecord = await prismaService.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(refreshToken) },
    });

    await agent
      .post('/api/auth/logout')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrfToken)
      .expect(200)
      .expect({ status: 'ok' });

    await expect(
      prismaService.refreshToken.findUniqueOrThrow({
        where: { id: refreshRecord.id },
      }),
    ).resolves.toMatchObject({ revokedAt: expect.any(Date) });
    await agent.get('/api/auth/me').set('Origin', frontendOrigin).expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', `${ACCESS_COOKIE_NAME}=${accessToken}`)
      .expect(401);
  });

  async function createAccount() {
    const email = `auth-session-${randomUUID()}@example.test`;
    registeredEmails.push(email);
    const passwordHash = await passwordService.hash(testPassword);

    return prismaService.user.create({
      data: {
        name: 'ShipStack Login User',
        email,
        passwordHash,
      },
      select: { id: true, email: true },
    });
  }

  async function requestCsrfToken(
    agent: ReturnType<typeof request.agent>,
  ): Promise<string> {
    const response = await agent
      .get('/api/auth/csrf')
      .set('Origin', frontendOrigin)
      .expect(200);

    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${CSRF_COOKIE_NAME}=`),
      ]),
    );
    return response.body.csrfToken as string;
  }

  function loginAccount(
    agent: ReturnType<typeof request.agent>,
    csrfToken: string,
    email: string,
  ) {
    return agent
      .post('/api/auth/login')
      .set('Origin', frontendOrigin)
      .set(CSRF_HEADER_NAME, csrfToken)
      .send({ email, password: testPassword })
      .expect(200);
  }

  function getCookieValue(cookies: string[], name: string): string {
    const cookie = cookies.find((value) => value.startsWith(`${name}=`));
    if (!cookie) {
      throw new Error(`Expected ${name} cookie`);
    }
    return cookie.split(';', 1)[0].slice(name.length + 1);
  }

  function hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
});
