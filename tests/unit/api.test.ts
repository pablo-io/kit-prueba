import { describe, expect, test } from "bun:test";
import { createApi } from "../../src/api.ts";
import { REFRESH_TTL_MS } from "../../src/session.ts";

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
