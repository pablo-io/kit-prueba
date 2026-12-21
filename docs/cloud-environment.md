# Entorno cloud (claude.ai/code)

En la nube cada sesión corre en su propia máquina, con un clon limpio del repo: sin `.env`,
sin tus claves SSH y sin tu token de GitHub, y sigue aunque cierres el portátil.
Se configura en claude.ai/code al crear un *environment*. Ajusta los valores a tu stack:

```text
Network access: Limited
  "Allow package managers": desmárcalo si el código es privado y lista solo tus dominios.
  Allowed domains: (ninguno para esta plantilla; p. ej. api.staging.tudominio.com)

Setup script (si tarda más de ~5 minutos, no se cachea):
  curl -fsSL https://bun.sh/install | bash
  ~/.bun/bin/bun install --frozen-lockfile

Environment variables (Claude puede leerlas: solo valores de prueba):
  PORT=3999

Network secrets (Claude las usa sin verlas; alcance mínimo):
  Tipo: Bearer · Sitio: api.staging.tudominio.com · Valor: <clave de staging>
```

## Primer arranque

1. Haz push de la rama (la nube clona desde GitHub).
2. `/remote-env` una vez para elegir el entorno.
3. Primero una sesión que solo prepare el entorno:

   > Install the dependencies and run `bash scripts/check.sh` as is. Only add what is strictly
   > needed to the setup script. If something can't be fixed from here, give me the list.

4. Después, una tarea real: `claude --cloud "$(cat prompt.txt)"`, con el modo **Auto** seleccionado.

## Límites

- `~/.claude/settings.json` (auto mode, sandbox) **no** llega a la nube. Lo que confíes a
  auto mode (repos, hosts) díselo en el prompt.
- Las deny rules y hooks del repo solo llegan si la sesión tiene un repo.
- Protege la rama por defecto antes de la primera tarea real.
- Requiere plan Pro, Max, Ultra, Team o Enterprise; no funciona con API key ni con ZDR.
