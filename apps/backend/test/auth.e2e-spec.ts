import { ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/database.service.js';
import { PasswordService } from '../src/auth/password.service.js';

describe('Registration API (e2e)', () => {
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

  it('normalizes email and stores only an Argon2id password hash', async () => {
    const email = `auth-${randomUUID()}@example.test`;
    registeredEmails.push(email);

    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: '  ShipStack User  ',
        email: ` ${email.toUpperCase()} `,
        password: 'ShipStack-Phase2!2026',
      })
      .expect(201);

    expect(response.body).toMatchObject({
      name: 'ShipStack User',
      email,
    });
    expect(response.body).not.toHaveProperty('passwordHash');
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('authProvider');

    const storedUser = await prismaService.user.findUnique({
      where: { email },
    });
    expect(storedUser?.authProvider).toBe('email');
    expect(storedUser?.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(
      passwordService.verify(
        storedUser!.passwordHash!,
        'ShipStack-Phase2!2026',
      ),
    ).resolves.toBe(true);
  });

  it('returns 409 for duplicate email registrations', async () => {
    const email = `duplicate-${randomUUID()}@example.test`;
    registeredEmails.push(email);
    const body = {
      name: 'ShipStack User',
      email,
      password: 'ShipStack-Phase2!2026',
    };

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(body)
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(body)
      .expect(409)
      .expect(({ body: errorBody }) => {
        expect(errorBody.message).toBe(
          'An account with this email already exists',
        );
      });
  });

  it('rejects invalid fields and privileged fields', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'ShipStack User',
        email: 'not-an-email',
        password: 'weak',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'ShipStack User',
        email: `role-${randomUUID()}@example.test`,
        password: 'ShipStack-Phase2!2026',
        role: 'admin',
      })
      .expect(400);
  });
});
