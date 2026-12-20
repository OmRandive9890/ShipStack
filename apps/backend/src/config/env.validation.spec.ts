import { validateEnvironment } from './env.validation.js';

describe('validateEnvironment', () => {
  const jwtSecret = 'test-secret-with-more-than-thirty-two-characters';

  it('requires a valid PostgreSQL URL', () => {
    expect(() => validateEnvironment({ PORT: '3000' })).toThrow(
      'DATABASE_URL is required',
    );
    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'http://localhost/database',
        JWT_SECRET: jwtSecret,
      }),
    ).toThrow('DATABASE_URL must use the postgres or postgresql protocol');
  });

  it('applies validated defaults for port and frontend origins', () => {
    expect(
      validateEnvironment({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/shipstack',
        JWT_SECRET: jwtSecret,
      }),
    ).toMatchObject({
      PORT: 3000,
      NODE_ENV: 'development',
      FRONTEND_ORIGINS: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    });
  });

  it('accepts the previous single-origin setting', () => {
    expect(
      validateEnvironment({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/shipstack',
        JWT_SECRET: jwtSecret,
        FRONTEND_ORIGIN: 'http://localhost:5173',
      }),
    ).toMatchObject({
      FRONTEND_ORIGINS: ['http://localhost:5173'],
    });
  });

  it('rejects invalid ports and frontend origins', () => {
    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/shipstack',
        JWT_SECRET: jwtSecret,
        PORT: '70000',
      }),
    ).toThrow('PORT must be an integer between 1 and 65535');

    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/shipstack',
        JWT_SECRET: jwtSecret,
        FRONTEND_ORIGINS: 'file:///tmp',
      }),
    ).toThrow('FRONTEND_ORIGINS must contain valid HTTP or HTTPS origins');
  });

  it('requires a sufficiently strong JWT secret', () => {
    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/shipstack',
        JWT_SECRET: 'too-short',
      }),
    ).toThrow('JWT_SECRET must be at least 32 characters long');
  });

  it('rejects unknown runtime environments', () => {
    expect(() =>
      validateEnvironment({
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/shipstack',
        JWT_SECRET: jwtSecret,
        NODE_ENV: 'prod',
      }),
    ).toThrow('NODE_ENV must be development, test, or production');
  });

  it('requires GitHub OAuth settings as a valid complete set', () => {
    const baseConfig = {
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/shipstack',
      JWT_SECRET: jwtSecret,
    };

    expect(() =>
      validateEnvironment({
        ...baseConfig,
        GITHUB_CLIENT_ID: 'client-id',
      }),
    ).toThrow(
      'GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, and GITHUB_CALLBACK_URL must all be configured together',
    );

    expect(
      validateEnvironment({
        ...baseConfig,
        GITHUB_CLIENT_ID: 'client-id',
        GITHUB_CLIENT_SECRET: 'client-secret',
        GITHUB_CALLBACK_URL: 'http://localhost:3000/api/auth/github/callback',
      }),
    ).toMatchObject({
      GITHUB_CLIENT_ID: 'client-id',
      GITHUB_CLIENT_SECRET: 'client-secret',
      GITHUB_CALLBACK_URL: 'http://localhost:3000/api/auth/github/callback',
    });

    expect(() =>
      validateEnvironment({
        ...baseConfig,
        NODE_ENV: 'production',
        GITHUB_CLIENT_ID: 'client-id',
        GITHUB_CLIENT_SECRET: 'client-secret',
        GITHUB_CALLBACK_URL:
          'http://api.shipstack.example/api/auth/github/callback',
      }),
    ).toThrow(
      'GITHUB_CALLBACK_URL must use /api/auth/github/callback and HTTPS in production',
    );
  });
});
