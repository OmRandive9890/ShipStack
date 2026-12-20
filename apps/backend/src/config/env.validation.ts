type Environment = Record<string, unknown>;

export function validateEnvironment(config: Environment): Environment {
  const databaseUrl =
    typeof config['DATABASE_URL'] === 'string'
      ? config['DATABASE_URL'].trim()
      : '';

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  let parsedDatabaseUrl: URL;
  try {
    parsedDatabaseUrl = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL');
  }

  if (
    parsedDatabaseUrl.protocol !== 'postgres:' &&
    parsedDatabaseUrl.protocol !== 'postgresql:'
  ) {
    throw new Error('DATABASE_URL must use the postgres or postgresql protocol');
  }

  const jwtSecret =
    typeof config['JWT_SECRET'] === 'string' ? config['JWT_SECRET'] : '';
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }

  const nodeEnv =
    typeof config['NODE_ENV'] === 'string'
      ? config['NODE_ENV'].trim()
      : 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production');
  }

  const port = Number(config['PORT'] ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  const configuredOrigins =
    config['FRONTEND_ORIGINS'] ?? config['FRONTEND_ORIGIN'];
  if (
    configuredOrigins !== undefined &&
    (typeof configuredOrigins !== 'string' || !configuredOrigins.trim())
  ) {
    throw new Error(
      'FRONTEND_ORIGINS must contain one or more valid HTTP or HTTPS origins',
    );
  }
  const frontendOrigins =
    typeof configuredOrigins === 'string'
      ? configuredOrigins.split(',').map((origin) => origin.trim())
      : ['http://localhost:5173', 'http://127.0.0.1:5173'];
  if (frontendOrigins.length === 0 || frontendOrigins.some((origin) => !origin)) {
    throw new Error('FRONTEND_ORIGINS must contain one or more valid HTTP or HTTPS origins');
  }

  const validatedOrigins = frontendOrigins.map((frontendOrigin) => {
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(frontendOrigin);
    } catch {
      throw new Error('FRONTEND_ORIGINS must contain valid HTTP or HTTPS origins');
    }

    if (
      !['http:', 'https:'].includes(parsedOrigin.protocol) ||
      parsedOrigin.origin !== frontendOrigin.replace(/\/$/, '')
    ) {
      throw new Error('FRONTEND_ORIGINS must contain valid HTTP or HTTPS origins');
    }

    return parsedOrigin.origin;
  });

  return {
    ...config,
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    NODE_ENV: nodeEnv,
    PORT: port,
    FRONTEND_ORIGINS: validatedOrigins,
  };
}
