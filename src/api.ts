// Rutas de la API como una función pura (Request -> Response), para probarla sin abrir puertos.
import { createSession, isExpired, refresh, systemClock, type Clock, type Session } from "./session.ts";

export interface Api {
  handle(req: Request): Promise<Response>;
  /** Sesiones guardadas en memoria (para tests). */
  sessionCount(): number;
}

const SWEEP_EVERY_MS = 60 * 1000;

export function createApi(clock: Clock = systemClock): Api {
  // Almacén en memoria con dos índices, para buscar en O(1) por cualquiera de los dos tokens.
  const byAccess = new Map<string, Session>();
  const byRefresh = new Map<string, Session>();
  // Sesiones vivas de cada persona, para cerrarlas todas con /logout-all sin recorrer todo el almacén.
  const byUser = new Map<string, Set<Session>>();

  // Borra las sesiones con el refresh token caducado (nadie puede volver a usarlas),
  // como mucho una vez por minuto, para que la memoria no crezca sin límite.
  let lastSweep = clock.now();
  function sweep(): void {
    const now = clock.now();
    if (now - lastSweep < SWEEP_EVERY_MS) return;
    lastSweep = now;
    for (const s of byRefresh.values()) if (now >= s.refreshExpiresAt) forget(s);
  }

  function save(session: Session): void {
    byAccess.set(session.accessToken, session);
    byRefresh.set(session.refreshToken, session);
    let sessions = byUser.get(session.userId);
    if (!sessions) byUser.set(session.userId, (sessions = new Set()));
    sessions.add(session);
  }

  function forget(session: Session): void {
    byAccess.delete(session.accessToken);
    byRefresh.delete(session.refreshToken);
    const sessions = byUser.get(session.userId);
    sessions?.delete(session);
    if (sessions?.size === 0) byUser.delete(session.userId);
  }

  // Solo "Authorization: Bearer <token>" (el esquema no distingue mayúsculas, RFC 6750).
  function bearerToken(req: Request): string | undefined {
    const match = /^Bearer[ ]+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
    return match?.[1];
  }

  /**
   * Sesión del access token de la petición, o undefined si falta, es desconocido o ha caducado.
   * Todas las rutas protegidas pasan por aquí.
   */
  function authenticate(req: Request): Session | undefined {
    const token = bearerToken(req);
    const session = token === undefined ? undefined : byAccess.get(token);
    if (!session || isExpired(session, clock)) return undefined;
    return session;
  }

  async function readJson(req: Request): Promise<Record<string, unknown> | null> {
    const body: unknown = await req.json().catch(() => null);
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  }

  const unauthorized = () => Response.json({ error: "not logged in" }, { status: 401 });

  async function handle(req: Request): Promise<Response> {
    sweep();
    const url = new URL(req.url);

    if (req.method === "POST" && url.pathname === "/login") {
      const body = await readJson(req);
      const userId = typeof body?.userId === "string" ? body.userId : "";
      if (userId.trim() === "") return Response.json({ error: "userId is required" }, { status: 400 });
      const session = createSession(userId, clock);
      save(session);
      return Response.json(session);
    }

    if (req.method === "POST" && url.pathname === "/refresh") {
      const body = await readJson(req);
      const token = typeof body?.refreshToken === "string" ? body.refreshToken : "";
      const current = byRefresh.get(token);
      if (!current) return unauthorized();
      forget(current);
      const next = refresh(current, clock);
      if (!next) return unauthorized();
      save(next);
      return Response.json(next);
    }

    // Cierra la sesión del access token: el access token y el refresh token dejan de valer.
    // Pasa por authenticate como cualquier ruta protegida; con el access token caducado, el
    // cliente renueva primero con /refresh y luego hace logout. Solo toca esta sesión.
    if (req.method === "POST" && url.pathname === "/logout") {
      const session = authenticate(req);
      if (!session) return unauthorized();
      forget(session);
      return Response.json({ loggedOut: true });
    }

    // Cierra todas las sesiones de quien llama (p. ej. perdió el móvil): todos sus access y refresh
    // tokens dejan de valer, también los de sesiones renovadas con /refresh, porque /refresh mueve
    // la sesión dentro del índice byUser. No toca a otras personas; luego puede volver a hacer login.
    if (req.method === "POST" && url.pathname === "/logout-all") {
      const session = authenticate(req);
      if (!session) return unauthorized();
      for (const s of [...(byUser.get(session.userId) ?? [])]) forget(s);
      return Response.json({ loggedOut: true });
    }

    if (req.method === "GET" && url.pathname === "/me") {
      const session = authenticate(req);
      if (!session) return unauthorized();
      return Response.json({ userId: session.userId, expiresAt: session.expiresAt });
    }

    return Response.json({ error: "not found" }, { status: 404 });
  }

  return { handle, sessionCount: () => byRefresh.size };
}
