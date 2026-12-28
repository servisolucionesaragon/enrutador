---
name: mega-enrutador-stack
description: Decisiones de proveedores para Mega Enrutador (PWA de rutas de domicilio): Google Maps Platform, Claude para leer comandas, enlace abierto sin login, Cloudflare en plan gratuito
metadata:
  type: project
---

Mega Enrutador es una PWA para celular de uso general para negocios con domicilios. Los domiciliarios fotografian las comandas (Rappi y POS propio) y reciben una ruta optimizada, con trafico, saliendo de la tienda configurada.

Decisiones tomadas (2026-12-13):
- Google Maps Platform (Geocoding, Routes con trafico, Places New, Maps JS) en lugar de OpenStreetMap. Las direcciones colombianas y el trafico en vivo los maneja mejor Google.
- Claude con vision para leer las comandas, en lugar de Tesseract.
- Enlace abierto, sin login.
- Hosting en un Worker de Cloudflare con assets, en plan gratuito. Configuracion en `cloudflare.config.ts` y CLI `cf`. No se usa `wrangler.jsonc`.

Decisiones posteriores (2026-12-13 y 14):
- Modelo de lectura: Haiku 5.5, con `thinking` desactivado y fotos a 1280 px.
- Enlace para el domiciliario: enlace corto en Cloudflare KV, que vence a los 7 dias.

**Por que:** la direccion colombiana y el trafico necesitan Google; el usuario acepta pagar por foto; prefiere simplicidad sobre cuentas.
**Como aplicar:** mantener estos proveedores salvo que el usuario los cambie. Las claves son secretos: van en `.dev.vars` local y en Cloudflare con `--secrets-file`.
