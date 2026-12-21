// Código de ejemplo: sustitúyelo por tu proyecto.
// Sesiones con access token corto y refresh token, para que los tests de aceptación
// tengan algo real que comprobar ("la gente sigue logueada" sin que un token robado valga para siempre).

export interface Session {
  userId: string;
  accessToken: string;
  refreshToken: string;
  /** Caducidad del access token. */
  expiresAt: number;
  /** Caducidad del refresh token: si la sesión no se usa en este tiempo, hay que volver a hacer login. */
  refreshExpiresAt: number;
}

export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

export const ACCESS_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function newToken(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function createSession(userId: string, clock: Clock): Session {
  if (userId.trim() === "") throw new Error("userId cannot be empty");
  return {
    userId,
    accessToken: newToken("at"),
    refreshToken: newToken("rt"),
    expiresAt: clock.now() + ACCESS_TTL_MS,
    refreshExpiresAt: clock.now() + REFRESH_TTL_MS,
  };
}

export function isExpired(session: Session, clock: Clock): boolean {
  return clock.now() >= session.expiresAt;
}

/**
 * Renueva la sesión con el refresh token: access token y refresh token nuevos (el viejo deja de valer),
 * mismo usuario. Devuelve undefined si el refresh token ha caducado: toca volver a hacer login.
 * Es la única forma de alargar una sesión; un access token caducado nunca se acepta.
 */
export function refresh(session: Session, clock: Clock): Session | undefined {
  if (clock.now() >= session.refreshExpiresAt) return undefined;
  return createSession(session.userId, clock);
}
