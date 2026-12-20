export const ACCESS_COOKIE_NAME = 'shipstack_access';
export const REFRESH_COOKIE_NAME = 'shipstack_refresh';
export const CSRF_COOKIE_NAME = 'shipstack_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const JWT_ISSUER = 'shipstack-api';
export const JWT_AUDIENCE = 'shipstack-web';

export interface AuthenticatedUser {
  userId: string;
  sessionId: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
