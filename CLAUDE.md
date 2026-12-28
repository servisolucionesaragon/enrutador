# Mega Enrutador: instrucciones para Claude

Antes de tocar el proyecto, lee `docs/contexto/README.md`. Ahi estan el estado actual, la arquitectura, como operar el proyecto en otro computador, las cuentas y los pendientes. Esa carpeta es la memoria del proyecto y viaja con el codigo.

## Reglas de trabajo

- Responde y escribe en espanol.
- No imprimas ni copies valores de API keys. `.dev.vars` esta en la carpeta del proyecto (local y espejo Z:) porque el usuario lo pidio, pero nunca va a git (esta en `.gitignore`). No lo muestres en chat.
- Cloudflare: usa el CLI `cf`. El proyecto no tiene `wrangler.jsonc`. Solo plan gratuito. Pregunta antes de cualquier cosa que cueste dinero o borre algo.
- Google y Anthropic: no cambies claves, topes de cuota ni presupuesto sin preguntar.
- No hagas commit ni push sin que el usuario lo pida. Si haces commit, termina el mensaje con `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Trabaja en una copia local con `node_modules`, no en el share Z: (es muy lento). Z: solo recibe el espejo del codigo. Ver `docs/contexto/operacion.md`.
- Al terminar un cambio importante, actualiza `docs/contexto/estado-actual.md` y `docs/contexto/pendientes.md`.
