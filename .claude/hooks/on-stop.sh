#!/bin/bash
# .claude/hooks/on-stop.sh — Stop hook: Claude no puede terminar mientras scripts/check.sh falle.
#
# Códigos de salida que entiende Claude Code:
#   0      -> el check pasó: Claude puede parar
#   2      -> falló: Claude NO para, lee stderr y vuelve a intentarlo
#   1/otro -> Claude Code cree que el hook está roto y deja terminar (por eso nunca salimos con 1)
#
# Actúa siempre. Para desactivarlo en una máquina: CLAUDE_STOP_CHECK=off en el entorno.
if [ "${CLAUDE_STOP_CHECK:-}" = "off" ]; then
  exit 0
fi
# Sin CLAUDE_PROJECT_DIR (p. ej. al probarlo a mano), la raíz es la del repo que contiene este hook.
project="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
cd "$project" || exit 2

# Claude Code pasa por stdin un JSON con session_id. El contador va por sesión, para que una sesión
# interrumpida no le gaste los intentos a la siguiente ni dos sesiones a la vez se los repartan.
session=""
if [ ! -t 0 ]; then
  # read -t: si stdin es una pipe que nunca se cierra, no se queda colgado.
  input=""; IFS= read -r -d '' -t 2 input || true
  session=$(printf '%s' "$input" | grep -o '"session_id" *: *"[^"]*"' | head -n 1 | sed 's/.*"\([^"]*\)"$/\1/' | tr -cd 'A-Za-z0-9_-')
fi

# Estado por proyecto, para que dos repos no compartan el contador de intentos.
state="${TMPDIR:-/tmp}/claude-check-$(printf '%s' "$project" | cksum | cut -d' ' -f1)"
mkdir -p "$state" || exit 2
find "$state" -name 'check.*' -mtime +1 -delete 2>/dev/null
log="$state/check.log.${session:-manual}"
tries="$state/check.tries.${session:-manual}"

# Los checks pasan: Claude puede parar.
if bash scripts/check.sh > "$log" 2>&1 < /dev/null; then
  rm -f "$tries" "$log"
  exit 0
fi

# Sigue fallando tras tres intentos: dejamos parar para no bloquear la sesión.
# El CI y la rama protegida vuelven a ejecutar los checks antes de mergear.
echo try >> "$tries"
if [ "$(wc -l < "$tries")" -gt 3 ]; then
  rm -f "$tries"
  echo '{"systemMessage": "scripts/check.sh is still failing after three tries"}'
  exit 0
fi

# Enseña a Claude qué falló y devuélvelo al trabajo.
echo "scripts/check.sh failed:" >&2
tail -n 80 "$log" | tail -c 8000 >&2
echo "If a check is wrong or you can't reach something, don't work around it. Say what's blocking you." >&2
# No borrar: con stdout vacío, Claude Code puede creer que el script no existe.
echo "Checks failed"
exit 2
