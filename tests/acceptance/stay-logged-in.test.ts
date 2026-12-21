// Tests de aceptación: comprueban el resultado como lo vería un usuario, a través de la API.
// Se escriben ANTES de tocar el código, se revisan a mano y se protegen con
// `Edit(/tests/acceptance/**)` en .claude/settings.json y con CODEOWNERS,
// para que nadie (tampoco Claude) los cambie para que pasen.
import { describe, expect, test } from "bun:test";
import { createApi } from "../../src/api.ts";

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

type Api = ReturnType<typeof createApi>;
interface Tokens {
  accessToken: string;
  refreshToken: string;
}

async function post(api: Api, path: string, body: unknown) {
  const res = await api.handle(
    new Request(`http://test${path}`, { method: "POST", body: JSON.stringify(body) }),
  );
  return { status: res.status, body: (await res.json()) as Tokens & { userId: string } };
}

const login = (api: Api, userId: string) => post(api, "/login", { userId });
const refresh = (api: Api, refreshToken: string) => post(api, "/refresh", { refreshToken });

async function me(api: Api, token: string) {
  const res = await api.handle(
    new Request("http://test/me", { headers: { authorization: `Bearer ${token}` } }),
  );
  return { status: res.status, body: (await res.json()) as { userId: string; expiresAt: number } };
}

/** Lo que hace un cliente normal: pide /me y, si el access token ha caducado, renueva una vez y repite. */
async function meAsClient(api: Api, tokens: Tokens) {
  let r = await me(api, tokens.accessToken);
  if (r.status === 401) {
    const renewed = await refresh(api, tokens.refreshToken);
    if (renewed.status !== 200) return { ...r, tokens };
    tokens = renewed.body;
    r = await me(api, tokens.accessToken);
  }
  return { ...r, tokens };
}

/** PRNG con semilla (mulberry32). Para reproducir un fallo: TEST_SEED=<semilla del mensaje> bun test tests/acceptance */
function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

describe("la gente sigue logueada", () => {
  test("un día de uso con peticiones cada 10 minutos nunca pierde la sesión", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    let tokens: Tokens = (await login(api, "ana")).body;

    for (let i = 0; i < 144; i++) {
      t += 10 * MIN;
      const r = await meAsClient(api, tokens);
      expect(r.status, `sesión perdida en la petición ${i}`).toBe(200);
      expect(r.body.userId).toBe("ana");
      expect(r.body.expiresAt, `token caducado en la petición ${i}`).toBeGreaterThan(t);
      tokens = r.tokens;
    }
  });

  test("tras una semana sin usarla, la sesión sigue viva", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    const tokens = (await login(api, "ana")).body;
    t += 7 * DAY;
    const r = await meAsClient(api, tokens);
    expect(r.status).toBe(200);
    expect(r.body.userId).toBe("ana");
  });

  test("con uso diario, la sesión no caduca nunca (40 días renovando cada día)", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    let tokens: Tokens = (await login(api, "ana")).body;
    for (let day = 0; day < 40; day++) {
      t += DAY;
      const r = await meAsClient(api, tokens);
      expect(r.status, `sesión perdida el día ${day + 1}`).toBe(200);
      expect(r.body.userId).toBe("ana");
      tokens = r.tokens;
    }
  });

  // Property-based ligero: con varios usuarios y tiempos aleatorios, nadie ve la sesión de otro.
  const extraSeed = Number(process.env.TEST_SEED ?? Date.now() % 1_000_000);
  for (const seed of [1, 2, 3, extraSeed]) {
    test(`nunca se mezclan usuarios (semilla ${seed})`, async () => {
      const random = seededRandom(seed);
      let t = 0;
      const api = createApi({ now: () => t });
      const users = ["ana", "bea", "carlos", "dani"];
      const tokens = new Map<string, Tokens>();
      for (const u of users) tokens.set(u, (await login(api, u)).body);

      for (let step = 0; step < 300; step++) {
        t += Math.floor(random() * 20 * MIN);
        const u = users[Math.floor(random() * users.length)]!;
        const r = await meAsClient(api, tokens.get(u)!);
        expect(r.status, `paso ${step}, semilla ${seed}`).toBe(200);
        expect(r.body.userId).toBe(u);
        expect(r.body.expiresAt).toBeGreaterThan(t);
        tokens.set(u, r.tokens);
      }
    });
  }
});

describe("un token robado no vale para siempre", () => {
  test("un access token caducado da 401, aunque sea de una sesión viva", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    const { accessToken } = (await login(api, "ana")).body;
    t += 15 * MIN;
    expect((await me(api, accessToken)).status).toBe(401);
  });

  test("un refresh token ya usado no vale", async () => {
    const api = createApi({ now: () => 0 });
    const { refreshToken } = (await login(api, "ana")).body;
    expect((await refresh(api, refreshToken)).status).toBe(200);
    expect((await refresh(api, refreshToken)).status).toBe(401);
  });

  test("tras 30 días sin usarla, hay que volver a hacer login", async () => {
    let t = 0;
    const api = createApi({ now: () => t });
    const { refreshToken } = (await login(api, "ana")).body;
    t += 30 * DAY;
    expect((await refresh(api, refreshToken)).status).toBe(401);
  });
});

describe("lo que debe fallar", () => {
  test("sin token o con token inventado: 401", async () => {
    const api = createApi({ now: () => 0 });
    expect((await me(api, "")).status).toBe(401);
    expect((await me(api, "at_inventado")).status).toBe(401);
    expect((await refresh(api, "rt_inventado")).status).toBe(401);
  });

  test("login sin usuario: 400", async () => {
    const api = createApi({ now: () => 0 });
    expect((await login(api, "  ")).status).toBe(400);
  });
});
