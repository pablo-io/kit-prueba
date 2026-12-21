// Tests de aceptación: «cerrar sesión en todos los dispositivos».
// Escritos y aprobados ANTES del código. Protegidos por `Edit(/tests/acceptance/**)` y CODEOWNERS.
import { describe, expect, test } from "bun:test";
import { createApi } from "../../src/api.ts";

const MIN = 60 * 1000;

type Api = ReturnType<typeof createApi>;
interface Tokens {
  accessToken: string;
  refreshToken: string;
}

async function post(api: Api, path: string, body: unknown, token?: string) {
  const headers: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};
  const res = await api.handle(
    new Request(`http://test${path}`, { method: "POST", headers, body: JSON.stringify(body) }),
  );
  return { status: res.status, body: (await res.json()) as Tokens };
}

const login = async (api: Api, userId: string) => (await post(api, "/login", { userId })).body;
const refresh = (api: Api, refreshToken: string) => post(api, "/refresh", { refreshToken });
const logoutAll = (api: Api, accessToken?: string) => post(api, "/logout-all", {}, accessToken);

async function meStatus(api: Api, token: string) {
  const res = await api.handle(new Request("http://test/me", { headers: { authorization: `Bearer ${token}` } }));
  return res.status;
}

/** La sesión está muerta: ni su access token ni su refresh token sirven. */
async function expectDead(api: Api, s: Tokens, label: string) {
  expect(await meStatus(api, s.accessToken), `${label}: /me`).toBe(401);
  expect((await refresh(api, s.refreshToken)).status, `${label}: /refresh`).toBe(401);
}

describe("cerrar sesión en todos los dispositivos", () => {
  test("cierra todas las sesiones de esa persona, también las renovadas", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    const portatil = await login(api, "ana");
    let movil = await login(api, "ana");
    const tablet = await login(api, "ana");

    // El móvil renueva antes del cierre: la sesión renovada también debe cerrarse.
    t += 20 * MIN;
    movil = (await refresh(api, movil.refreshToken)).body;
    const portatilRenovado = (await refresh(api, portatil.refreshToken)).body;

    expect((await logoutAll(api, portatilRenovado.accessToken)).status).toBe(200);

    await expectDead(api, portatilRenovado, "portátil");
    await expectDead(api, movil, "móvil");
    await expectDead(api, tablet, "tablet");
  });

  test("no toca las sesiones de otras personas", async () => {
    const api = createApi({ now: () => 0 });
    const ana = await login(api, "ana");
    const bea = await login(api, "bea");
    const bea2 = await login(api, "bea");

    expect((await logoutAll(api, ana.accessToken)).status).toBe(200);

    expect(await meStatus(api, bea.accessToken)).toBe(200);
    expect(await meStatus(api, bea2.accessToken)).toBe(200);
    expect((await refresh(api, bea.refreshToken)).status).toBe(200);
  });

  test("después se puede volver a entrar con normalidad", async () => {
    const api = createApi({ now: () => 0 });
    const antes = await login(api, "ana");
    await logoutAll(api, antes.accessToken);
    const despues = await login(api, "ana");
    expect(await meStatus(api, despues.accessToken)).toBe(200);
    await expectDead(api, antes, "sesión anterior");
  });
});

describe("cerrar todo: lo que debe fallar", () => {
  test("sin token, con token inventado o con token de una sesión ya cerrada: 401", async () => {
    const api = createApi({ now: () => 0 });
    const ana = await login(api, "ana");
    expect((await logoutAll(api)).status).toBe(401);
    expect((await logoutAll(api, "at_inventado")).status).toBe(401);
    expect((await logoutAll(api, ana.accessToken)).status).toBe(200);
    expect((await logoutAll(api, ana.accessToken)).status).toBe(401);
  });

  test("con el access token caducado: 401, y no cierra nada", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    const vieja = await login(api, "ana");
    t += 15 * MIN;
    const otra = await login(api, "ana");
    expect((await logoutAll(api, vieja.accessToken)).status).toBe(401);
    expect(await meStatus(api, otra.accessToken)).toBe(200);
  });

  test("un refresh token no sirve como access token", async () => {
    const api = createApi({ now: () => 0 });
    const ana = await login(api, "ana");
    expect((await logoutAll(api, ana.refreshToken)).status).toBe(401);
    expect(await meStatus(api, ana.accessToken)).toBe(200);
  });
});
