# claude-code-kit


Proyecto base mínimo y funcional (Bun + TypeScript: una API de sesiones con tests) que aplica
el artículo [Rethinking Claude Code best practices](https://claude.dev/blog/rethinking-claude-code-best-practices)
(16 dic 2026). La idea central: lo que antes hacías tú en el prompt ahora vive en la configuración.

| Antes lo hacías tú | Ahora lo hace | En este template |
|---|---|---|
| Dirigir | El modelo, con un `CLAUDE.md` corto | `CLAUDE.md` |
| Aprobar | Auto mode | `docs/personal-settings.example.json` → `autoMode` |
| Decir que no | Deny rules y el entorno (sandbox o nube) | `.claude/settings.json`, `sandbox` en tu config personal, `docs/cloud-environment.md` |
| Comprobar | Tests, hooks, CI y un revisor nuevo | `tests/acceptance/`, `scripts/check.sh`, skill `verify`, Stop hook, `.github/`, `REVIEW.md` |
| Lanzar sesiones | Tú o una sesión principal | `prompt.txt`, `docs/projects-instructions.md` |

El kit es independiente de cualquier harness: funciona con Claude Code en terminal, en la nube, en CI
o en [Omnia](#con-omnia). Todo lo que aplica vive en el repo.

## Estructura

```
CLAUDE.md                     Solo lo que no se ve en el código, con su porqué
REVIEW.md                     Qué es un fallo grave aquí; nits limitados a 5
prompt.txt                    Plantilla de tarea larga para claude --cloud
scripts/check.sh              La definición de "terminado" (Stop hook + CI + tú)
tests/acceptance/             Comportamiento del usuario; Claude no puede editarlos
tests/unit/
src/                          Código de ejemplo: sustitúyelo por el tuyo
.claude/settings.json         Deny rules + Stop hook
.claude/hooks/on-stop.sh      Devuelve a Claude al trabajo si check.sh falla
.claude/skills/verify/        Cómo probar de verdad la app desde un clon limpio
.github/workflows/ci.yml      check.sh en cada PR, sin condiciones ni secretos
.github/CODEOWNERS            Protege lo que decide qué se mergea
docs/                         Lo que no se puede versionar: config personal, nube, Projects
```

## Arrancar un proyecto nuevo

```sh
git clone https://github.com/pablo-io/claude-code-kit /ruta/proyecto-nuevo && cd /ruta/proyecto-nuevo
rm -rf .git VERSION CHANGELOG.md PENDIENTES.md   # son del kit, no de tu proyecto
sed -i -e '/^Versión en \[`VERSION`\]/d' -e '/^## Versiones/,$d' README.md   # y lo que los enlaza
git init -b main
bun install
bash scripts/check.sh            # debe acabar en "check.sh: OK"
git add -A && git commit -m "Base del proyecto"
```

**Otro stack:** conserva `.claude/`, `.github/`, `CLAUDE.md`, `REVIEW.md`, `prompt.txt` y `docs/`.
Adapta `scripts/check.sh`, `tests/acceptance/`, la skill `verify` y los ficheros de dependencias
(también la línea de `bun.lock` en CODEOWNERS y `setup-bun` en el CI). Mientras `scripts/check.sh` funcione
en Ubuntu desde un clon limpio, lo demás sigue sirviendo igual.

## Puesta en marcha (en orden)

1. **`CLAUDE.md`**: reescríbelo para tu proyecto. Quita estructura de carpetas, MUST/NEVER en mayúsculas,
   "think hard" y procedimientos paso a paso (van en una skill). Ejecuta `/context` y `/doctor prompt-audit`.
2. **Auto mode** (personal): copia `autoMode` de `docs/personal-settings.example.json` a `~/.claude/settings.json`,
   conservando `"$defaults"`. Revisa `/permissions` y borra reglas allow viejas: `Bash(git push *)` también
   deja pasar `git push --force` sin pasar por el clasificador. Afina con `/auto-mode-setup`
   y `claude auto-mode critique`. Con `claude -p`, usa `--permission-mode auto`.
3. **Deny rules** (repo): ya están en `.claude/settings.json`. Añade los comandos irreversibles propios de
   tu proyecto (deploy, migraciones, borrar datos). Para buscar ficheros ignorados con secretos:
   `git ls-files --others --ignored --exclude-standard --directory`. Arranca siempre Claude desde la raíz
   del repo; si no, estas reglas no se aplican.
4. **Sandbox** (personal, Linux/WSL2): instala `bubblewrap` y `socat` y copia `sandbox` del ejemplo.
   Prueba con `claude --settings '{"sandbox":{"enabled":true,"allowUnsandboxedCommands":false}}'`
   y pide `touch ../hello.txt`: debe fallar. Nunca pongas el test runner ni `docker *` en `excludedCommands`.
5. **Nube**: sigue `docs/cloud-environment.md`.
6. **Tests de aceptación**: antes de cada cambio grande, pide a Claude los tests que dirán que está terminado,
   revísalos, haz commit y entonces el deny `Edit(/tests/acceptance/**)` los protege.
7. **Stop hook**: ya está configurado. Compruébalo con `/hooks`; si falla, usa `claude --debug`.
   La primera vez rompe un test a propósito y confirma que devuelve a Claude al trabajo.
8. **CI + rama protegida** (GitHub): cambia `@your-org/your-team` en CODEOWNERS. En la rama por defecto exige:
   PR, el job `checks` por nombre (fijado a GitHub Actions), revisión de code owners, conversaciones resueltas
   y rama actualizada; descarta aprobaciones con commits nuevos; aplícalo también a admins y quítate del bypass.
   Las claves de despliegue van en un *environment* limitado a la rama por defecto. Prueba con un PR que rompa
   un test: no debe poder mergearse.
9. **Revisión**: `/install-github-app` para el revisor automático; `/code-review` y `/security-review` antes del PR;
   `/ship` para abrir el PR y atender los fallos y comentarios. Cada pocas semanas, pide a Claude que revise con `gh`
   los últimos 50 PRs y convierta los errores repetidos en tests, reglas de lint o líneas de `REVIEW.md`.
10. **Orquestación**: `docs/projects-instructions.md`, o `claude --cloud "$(cat prompt.txt)"` por tarea (haz push antes).

## Comprobar que el template funciona

```sh
bash scripts/check.sh                                                   # check.sh: OK
CLAUDE_PROJECT_DIR="$PWD" bash .claude/hooks/on-stop.sh; echo "exit=$?"   # 0
# Rompe algo (p. ej. quita isExpired de authenticate en src/api.ts) y repite: exit=2 y el fallo en stderr.
```

El Stop hook actúa siempre: en local, en Omnia y en la nube. Para desactivarlo en una máquina,
pon `CLAUDE_STOP_CHECK=off` en su entorno (por ejemplo, en el servicio de Omnia).

Ten en cuenta que los hooks corren **fuera del sandbox**: el hook ejecuta `scripts/check.sh` (y con él los tests,
que el agente pudo modificar) directamente en la máquina. En máquinas dedicadas a desarrollo es razonable;
en tu equipo personal, con repos ajenos, desactívalo.

## Con Omnia

Omnia no contiene el kit: solo deja que un agente de Claude Code cargue lo que hay en el `.claude/` de la carpeta
de la sesión (requiere la versión de Omnia con «Solo lo del proyecto»). Crea una vez un agente Claude Code con:

| Campo | Valor |
|---|---|
| Herramientas | `auto-noweb` (o `auto` si quiere web) |
| Lo propio de Claude Code | Solo lo del proyecto |
| Sandbox de comandos | Activado en tu equipo personal; apagado en máquinas dedicadas (con él no hay red: ni `git push` ni PRs) |

Después, cada sesión es ese agente más la carpeta de un proyecto que tenga el kit. Omnia añade por su cuenta deny rules
sobre `.claude/settings*.json`, `.claude/hooks/**` y `scripts/check.sh`, y deja fuera tus skills, plugins, MCP y memoria.

