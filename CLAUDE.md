# CLAUDE.md

<!-- Mantenlo corto: solo lo que no se deduce leyendo el código, y el porqué de cada regla.
     Lo que deba cumplirse sí o sí no va aquí: va en .claude/settings.json (deny), un hook o CI.
     Revísalo con /context y /doctor prompt-audit cada vez que cambies de modelo. -->

- Checks: `bash scripts/check.sh`. Es lo mismo que ejecutan el Stop hook y el CI, así que si pasa aquí, pasa allí.
- Una tarea está terminada cuando `scripts/check.sh` pasa y has seguido `.claude/skills/verify/SKILL.md`. Incluye la salida al informar.
- Las rutas protegidas de `src/api.ts` deben pasar por `authenticate`, que rechaza access tokens caducados: si una ruta los acepta, un token robado vale para siempre. La sesión solo se alarga con `POST /refresh` y el refresh token.
- Inyecta siempre un `Clock` en vez de usar `Date.now()` directamente, porque los tests de aceptación simulan días enteros de uso moviendo el reloj.
- `tests/acceptance/` describe lo que necesita el usuario. Si crees que un test está mal, dilo y para; no lo cambies para que pase.
