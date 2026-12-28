# Contexto del proyecto Mega Enrutador

App web (PWA para celular) que lee las fotos de las comandas de domicilio con Claude, ubica cada direccion con Google Maps y calcula la ruta mas rapida con trafico, desde la tienda y hasta el destino que se elija. Se publica en Cloudflare Workers.

Esta carpeta existe para retomar el proyecto desde cualquier computador sin depender de la memoria de una sola maquina.

| Archivo | Que tiene |
| --- | --- |
| [estado-actual.md](estado-actual.md) | Que funciona hoy, cambios recientes y decisiones tomadas |
| [arquitectura.md](arquitectura.md) | Piezas del sistema, archivos, rutas de la API y enlaces |
| [operacion.md](operacion.md) | Como instalar, correr, desplegar y respaldar en otro computador |
| [cuentas-y-costos.md](cuentas-y-costos.md) | Cuentas, identificadores (sin claves), cuotas y costos |
| [pendientes.md](pendientes.md) | Lo que falta, y lo que debe hacer el usuario |
| [memoria/](memoria/) | Copias de las notas de memoria de Claude sobre el proyecto |

El archivo `.dev.vars` con las claves secretas (`ANTHROPIC_API_KEY`, `GOOGLE_MAPS_SERVER_KEY`) esta en la raiz del proyecto, tanto en la copia local como en el espejo Z:. Nunca va a git y no se muestra en chat. Las claves tambien estan en Cloudflare como secretos del Worker.
