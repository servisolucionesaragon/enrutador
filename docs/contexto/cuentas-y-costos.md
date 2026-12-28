# Cuentas, identificadores y costos

Sin claves secretas. Las claves viven en la cuenta de cada servicio y en `.dev.vars`.

## Cloudflare

- Cuenta: Servisolucionesti (el correo no va en el repositorio).
- Account ID: `fd0f690f5092f930047c35d0084cb507`.
- Worker: `mega-enrutador`. URL: https://mega-enrutador.servisolucionesti.workers.dev
- KV: `mega-enrutador-enlaces`, id `4f17eeaabf084d039d7c981ef158c87a`. Gratis: 100.000 lecturas y 1.000 escrituras al dia.
- Plan: gratuito. Los enlaces vencen a los 7 dias; no hay trabajos programados.

## Google Maps Platform

- Proyecto de Google Cloud: `project-889e59be-3012-4c98-99c`.
- APIs activas: Geocoding, Routes, Places (New), Maps JavaScript.
- Claves: tres en total, todas en `.dev.vars` y como secretos de Cloudflare (`ANTHROPIC_API_KEY`, `GOOGLE_MAPS_SERVER_KEY`, `GOOGLE_MAPS_BROWSER_KEY`). La de navegador tiene restricciones de sitio web y de API. Ninguna clave esta en `cloudflare.config.ts` ni en git.
- Topes diarios: Geocoding 300, Routes 150, Places 150, cargas de mapa 300.
- Presupuesto: alerta de 1 USD al mes (50, 90 y 100 %).
- Precios de referencia despues del cupo gratuito: Geocoding 5 USD por 1.000 (cupo 10.000); Routes con trafico 10 USD por 1.000 (cupo 5.000); Places Text Search 32 USD por 1.000 (cupo 5.000); Maps JS 7 USD por 1.000 (cupo a confirmar en la consola: 10.000 o 5.000).

## Anthropic

- Modelo de lectura: `claude-haiku-5-5` (configurado en `cloudflare.config.ts`).
- Precios de referencia: Haiku 5.5 0,10 USD de entrada y 0,50 de salida por millon de tokens. Opus 5.5 4 y 20.
- Costo estimado: unos 2 pesos por foto con Haiku (unos 70 con Opus). Con 3.000 fotos al mes, unos 6.000 pesos con Haiku.
- Hay que cargar saldo en la consola de Anthropic. Conviene poner un limite de gasto mensual.

## Costo mensual estimado con 100 pedidos al dia

- Google: 0 pesos con el uso normal. En el peor caso con los topes, tambien queda en cero si el cupo del mapa es 10.000.
- Anthropic: unos 6.000 pesos con Haiku (la cifra baja un poco con las fotos a 1280 px).
- Cloudflare: 0 pesos en el plan gratuito.
