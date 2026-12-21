---
name: verify
description: Cómo probar de verdad este proyecto desde un clon limpio, sin pantalla y solo con datos de prueba. Úsala antes de dar por terminado un cambio.
---

# Verificar un cambio

`scripts/check.sh` dice si los checks pasan; esta skill dice si el cambio **funciona**.
Los unit tests pueden pasar con la funcionalidad rota, así que aquí se usa la API como lo haría un cliente.

## Preparar (clon limpio, sin pantalla)

```sh
bun install --frozen-lockfile
```

No hace falta `.env` ni servicios externos. Usa solo datos de prueba, nunca credenciales reales.

## Probar

Los pasos 1 a 3 van en la misma shell: el servidor sigue vivo hasta el paso 3.

1. **Arranca la API y prueba la parte que cambió**, con un puerto libre:

   ```sh
   PORT=3999 bun src/server.ts & pid=$!; sleep 1
   token=$(curl -s -X POST localhost:3999/login -d '{"userId":"demo"}' | bun -e 'console.log((await Bun.stdin.json()).accessToken)')
   curl -s -i localhost:3999/me -H "authorization: Bearer $token"
   ```

   Esperado: `200` y un JSON con `"userId":"demo"`.

   Renovar con el refresh token (como haría el cliente tras un 401):

   ```sh
   refresh=$(curl -s -X POST localhost:3999/login -d '{"userId":"demo"}' | bun -e 'console.log((await Bun.stdin.json()).refreshToken)')
   curl -s -w ' %{http_code}\n' -X POST localhost:3999/refresh -d "{\"refreshToken\":\"$refresh\"}"          # tokens nuevos y 200
   curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3999/refresh -d "{\"refreshToken\":\"$refresh\"}"  # 401: ya usado
   ```

2. **Prueba algo que debería fallar** y enseña el código de estado:

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' localhost:3999/me                                    # 401
   curl -s -o /dev/null -w '%{http_code}\n' localhost:3999/me -H "authorization: $token"         # 401 (sin "Bearer")
   curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3999/login -d '{"userId":""}'     # 400
   ```

   Si sale `000`, el servidor no está escuchando: eso es un fallo, no un 401.

3. **Para el servidor:** `kill $pid`

4. **Ejecuta `bash scripts/check.sh`** y confirma que acaba en `check.sh: OK`.

## Informar

Pega en tu respuesta o en el PR la salida real de los pasos 1, 2 y 4.
Si algo no se puede ejecutar (falta red, un servicio, un puerto), dilo y explica qué te bloquea; no lo des por probado.

<!-- Adapta esta skill a tu proyecto: comandos exactos de instalación, arranque y datos de prueba.
     Síguela tú en un clon limpio y corrige lo que falle. -->
