import { describe, expect, test } from "bun:test";
import { createApi } from "../../src/api.ts";
import { ACCESS_TTL_MS, REFRESH_TTL_MS } from "../../src/session.ts";

async function login(api: ReturnType<typeof createApi>, userId: string): Promise<string> {
  const res = await api.handle(
    new Request("http://test/login", { method: "POST", body: JSON.stringify({ userId }) }),
  );
  return ((await res.json()) as { accessToken: string }).accessToken;
}

function me(api: ReturnType<typeof createApi>, authorization: string) {
  return api.handle(new Request("http://test/me", { headers: { authorization } }));
}

describe("api", () => {
  test("exige el esquema Bearer", async () => {
    const api = createApi({ now: () => 0 });
    const token = await login(api, "u1");
    expect((await me(api, token)).status).toBe(401);
    expect((await me(api, `Basic ${token}`)).status).toBe(401);
    expect((await me(api, `Bearer ${token}`)).status).toBe(200);
    expect((await me(api, `bearer ${token}`)).status).toBe(200);
  });

  test("tras /refresh, el access token viejo deja de valer", async () => {
    const api = createApi({ now: () => 0 });
    const res = await api.handle(
      new Request("http://test/login", { method: "POST", body: JSON.stringify({ userId: "u1" }) }),
    );
    const first = (await res.json()) as { accessToken: string; refreshToken: string };
    const renewed = (await (
      await api.handle(
        new Request("http://test/refresh", {
          method: "POST",
          body: JSON.stringify({ refreshToken: first.refreshToken }),
        }),
      )
    ).json()) as { accessToken: string };
    expect((await me(api, `Bearer ${first.accessToken}`)).status).toBe(401);
    expect((await me(api, `Bearer ${renewed.accessToken}`)).status).toBe(200);
  });

  test("las sesiones con el refresh token caducado se borran de memoria", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    await login(api, "u1");
    await login(api, "u2");
    expect(api.sessionCount()).toBe(2);
    t = REFRESH_TTL_MS;
    await login(api, "u3");
    expect(api.sessionCount()).toBe(1);
  });

  test("/refresh con cuerpo inválido: 401", async () => {
    const api = createApi({ now: () => 0 });
    for (const body of ["", "null", "[]", '{"refreshToken":42}']) {
      const res = await api.handle(new Request("http://test/refresh", { method: "POST", body }));
      expect(res.status).toBe(401);
    }
  });
});

describe("/logout", () => {
  type Api = ReturnType<typeof createApi>;
  async function loginFull(api: Api, userId: string) {
    const res = await api.handle(
      new Request("http://test/login", { method: "POST", body: JSON.stringify({ userId }) }),
    );
    return (await res.json()) as { accessToken: string; refreshToken: string };
  }
  const logout = (api: Api, authorization: string) =>
    api.handle(new Request("http://test/logout", { method: "POST", headers: { authorization } }));
  const refresh = (api: Api, refreshToken: string) =>
    api.handle(
      new Request("http://test/refresh", { method: "POST", body: JSON.stringify({ refreshToken }) }),
    );

  test("invalida el access token y el refresh token de esa sesión", async () => {
    const api = createApi({ now: () => 0 });
    const s = await loginFull(api, "u1");
    expect((await logout(api, `Bearer ${s.accessToken}`)).status).toBe(200);
    expect((await me(api, `Bearer ${s.accessToken}`)).status).toBe(401);
    expect((await refresh(api, s.refreshToken)).status).toBe(401);
    expect(api.sessionCount()).toBe(0);
  });

  test("tras renovar, el logout con el token nuevo cierra la sesión entera", async () => {
    const api = createApi({ now: () => 0 });
    const first = await loginFull(api, "u1");
    const renewed = (await (await refresh(api, first.refreshToken)).json()) as {
      accessToken: string;
      refreshToken: string;
    };
    expect((await logout(api, `Bearer ${renewed.accessToken}`)).status).toBe(200);
    expect((await me(api, `Bearer ${renewed.accessToken}`)).status).toBe(401);
    expect((await refresh(api, renewed.refreshToken)).status).toBe(401);
    expect((await refresh(api, first.refreshToken)).status).toBe(401);
  });

  test("no afecta a otras sesiones, ni del mismo usuario ni de otros", async () => {
    const api = createApi({ now: () => 0 });
    const a1 = await loginFull(api, "ana");
    const a2 = await loginFull(api, "ana");
    const b = await loginFull(api, "bea");
    expect((await logout(api, `Bearer ${a1.accessToken}`)).status).toBe(200);
    expect((await me(api, `Bearer ${a2.accessToken}`)).status).toBe(200);
    expect((await me(api, `Bearer ${b.accessToken}`)).status).toBe(200);
    expect((await refresh(api, b.refreshToken)).status).toBe(200);
    expect(api.sessionCount()).toBe(2);
  });

  test("sin token, token inventado, sin Bearer, repetido o caducado: 401", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    const s = await loginFull(api, "u1");
    expect((await logout(api, "")).status).toBe(401);
    expect((await logout(api, "Bearer at_inventado")).status).toBe(401);
    expect((await logout(api, s.accessToken)).status).toBe(401);
    expect((await logout(api, `Bearer ${s.refreshToken}`)).status).toBe(401);
    expect(api.sessionCount()).toBe(1);

    t = ACCESS_TTL_MS;
    expect((await logout(api, `Bearer ${s.accessToken}`)).status).toBe(401);
    // El cliente renueva y entonces sí puede cerrar la sesión.
    const renewed = (await (await refresh(api, s.refreshToken)).json()) as { accessToken: string };
    expect((await logout(api, `Bearer ${renewed.accessToken}`)).status).toBe(200);
    expect((await logout(api, `Bearer ${renewed.accessToken}`)).status).toBe(401);
    expect(api.sessionCount()).toBe(0);
  });
});

describe("/logout-all", () => {
  type Api = ReturnType<typeof createApi>;
  async function loginFull(api: Api, userId: string) {
    const res = await api.handle(
      new Request("http://test/login", { method: "POST", body: JSON.stringify({ userId }) }),
    );
    return (await res.json()) as { accessToken: string; refreshToken: string };
  }
  const logoutAll = (api: Api, authorization: string, method = "POST") =>
    api.handle(new Request("http://test/logout-all", { method, headers: { authorization } }));
  const refresh = (api: Api, refreshToken: string) =>
    api.handle(
      new Request("http://test/refresh", { method: "POST", body: JSON.stringify({ refreshToken }) }),
    );

  test("cierra también sesiones inactivas con el access token caducado y las borra de memoria", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    const olvidada = await loginFull(api, "ana"); // p. ej. el móvil perdido, sin usarse desde hace días
    await loginFull(api, "bea");
    t = 3 * 24 * 60 * 60 * 1000;
    const actual = await loginFull(api, "ana");
    expect(api.sessionCount()).toBe(3);

    expect((await logoutAll(api, `Bearer ${actual.accessToken}`)).status).toBe(200);
    expect((await refresh(api, olvidada.refreshToken)).status).toBe(401);
    expect(api.sessionCount()).toBe(1);
  });

  test("tras el barrido de sesiones caducadas sigue funcionando", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    await loginFull(api, "ana");
    t = REFRESH_TTL_MS; // la primera sesión caduca y el barrido la borra
    const nueva = await loginFull(api, "ana");
    const otra = await loginFull(api, "ana");
    expect(api.sessionCount()).toBe(2);
    expect((await logoutAll(api, `Bearer ${nueva.accessToken}`)).status).toBe(200);
    expect((await refresh(api, otra.refreshToken)).status).toBe(401);
    expect(api.sessionCount()).toBe(0);
  });

  test("solo con POST y el esquema Bearer", async () => {
    const api = createApi({ now: () => 0 });
    const s = await loginFull(api, "ana");
    expect((await logoutAll(api, `Bearer ${s.accessToken}`, "GET")).status).toBe(404);
    expect((await logoutAll(api, s.accessToken)).status).toBe(401);
    expect(api.sessionCount()).toBe(1);
  });
});
