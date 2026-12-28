---
name: mega-enrutador-google-cloud
description: Proyecto de Google Cloud, APIs de Maps activas, topes de cuota y alerta de presupuesto de Mega Enrutador
metadata:
  type: project
---

Proyecto de Google Cloud: `project-889e59be-3012-4c98-99c` (nombre "My First Project").
APIs activas (2026-12-13): Geocoding, Routes, Places (New), Maps JavaScript.
Dos claves: "Maps Platform API Key" (servidor; solo en `.dev.vars` y como secreto de Cloudflare) y "navegador (Mega Enrutador)" (restringida a Maps JavaScript API y a los dominios del Worker y de localhost; solo en `.dev.vars` y como secreto de Cloudflare, nunca en el codigo).
Topes diarios: Geocoding v3 300, Routes ComputeRoutes 150, Places SearchText 150, cargas de Maps JS 300.
Alerta de presupuesto "Mega Enrutador - alerta 1 USD", mensual, al 50, 90 y 100 %.
Routes: `TRAFFIC_AWARE_OPTIMAL` no admite `optimizeWaypointOrder`; el Worker usa `TRAFFIC_AWARE`.

**Por que:** el usuario quiere que Google se quede en el plan gratuito; los topes y la alerta son sus barreras.
**Como aplicar:** si el restaurante pasa de unos 70 pedidos al dia, subir primero los topes en la pagina de cuotas de Maps Platform.
