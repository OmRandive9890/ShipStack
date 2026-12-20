import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/database.service.js';

describe('Health endpoint (e2e)', () => {
  let app: INestApplication<App>;
  let prismaService: PrismaService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prismaService = app.get(PrismaService);
  });

  it('reports application and database status', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual({
          status: 'ok',
          database: 'connected',
          timestamp: expect.any(String),
        });
        expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
      });
  });

  it('returns 503 when the database health query fails', () => {
    vi.spyOn(prismaService, '$queryRaw').mockRejectedValue(
      new Error('Database unavailable'),
    );

    return request(app.getHttpServer())
      .get('/api/health')
      .expect(503)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          status: 'error',
          database: 'unavailable',
          timestamp: expect.any(String),
        });
      });
  });

  afterEach(async () => {
    await app.close();
    vi.restoreAllMocks();
  });
});
