import { describe, expect, test } from "bun:test";
import { ACCESS_TTL_MS, REFRESH_TTL_MS, createSession, isExpired, refresh } from "../../src/session.ts";

describe("session", () => {
  test("una sesión nueva no está caducada", () => {
    const clock = { now: () => 0 };
    expect(isExpired(createSession("u1", clock), clock)).toBe(false);
  });

  test("caduca a los 15 minutos", () => {
    let t = 0;
    const clock = { now: () => t };
    const s = createSession("u1", clock);
    t = ACCESS_TTL_MS;
    expect(isExpired(s, clock)).toBe(true);
  });

  test("refresh conserva el usuario y cambia los dos tokens", () => {
    let t = 0;
    const clock = { now: () => t };
    const s = createSession("u1", clock);
    t = ACCESS_TTL_MS + 1;
    const next = refresh(s, clock)!;
    expect(next.userId).toBe("u1");
    expect(next.accessToken).not.toBe(s.accessToken);
    expect(next.refreshToken).not.toBe(s.refreshToken);
    expect(isExpired(next, clock)).toBe(false);
  });

  test("refresh falla con el refresh token caducado", () => {
    let t = 0;
    const clock = { now: () => t };
    const s = createSession("u1", clock);
    t = REFRESH_TTL_MS;
    expect(refresh(s, clock)).toBeUndefined();
  });

  test("rechaza userId vacío", () => {
    expect(() => createSession("  ", { now: () => 0 })).toThrow("empty");
  });
});
