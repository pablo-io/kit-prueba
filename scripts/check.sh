#!/usr/bin/env bash
# scripts/check.sh — la única definición de "terminado".
# La ejecutan el Stop hook (.claude/hooks/on-stop.sh), el CI en cada PR y tú antes de mergear.
# Reglas: funciona en Ubuntu desde un clon limpio, tarda < 2 min, instala solo si hace falta,
# ejecuta todos los checks aunque uno falle, acaba con una lista corta y sale con error si algo falla.
# Lo que tarde más va al job "slow" de .github/workflows/ci.yml.
set -u
cd "$(dirname "$0")/.." || exit 1

failed=()
run() {
  local name="$1"; shift
  echo "== $name"
  if "$@"; then return 0; fi
  failed+=("$name")
  return 1
}

# Dependencias: solo si faltan o si el lockfile es más nuevo que la instalación.
if [ ! -d node_modules ] || [ bun.lock -nt node_modules ]; then
  # Solo se marca como instalado si la instalación terminó bien.
  run "install" bun install --frozen-lockfile && touch node_modules
fi

# Las herramientas se llaman directamente, no con los scripts de package.json: así cambiar
# package.json no basta para cambiar lo que se comprueba. --no-install: usa el tsc de bun.lock
# y falla si no está, en vez de descargar la última versión.
run "typecheck"        bun x --no-install tsc --noEmit
run "unit tests"       bun test tests/unit
run "acceptance tests" bun test tests/acceptance

echo
if [ "${#failed[@]}" -eq 0 ]; then
  echo "check.sh: OK"
  exit 0
fi
echo "check.sh: FALLOS (${#failed[@]}):"
for f in "${failed[@]}"; do echo "  - $f"; done
exit 1
