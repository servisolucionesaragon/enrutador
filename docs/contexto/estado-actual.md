# Estado actual

Ultima actualizacion: 2026-12-14.

## Que funciona

- **Comandas:** se fotografian una o varias (hasta 6 por peticion). Claude (Haiku 5.5) extrae cliente, telefono, direccion, nomenclatura, barrio, unidad, notas y monto a cobrar. Las fotos se reducen a 1280 px antes de enviarse.
- **Ubicacion:** Google Geocoding; si no hay punto exacto, Places por nombre del lugar. Se puede editar la direccion o arrastrar el pin.
- **Salida y llegada:** por defecto la tienda. Se pueden cambiar por una direccion escrita o por la ubicacion GPS del telefono.
- **Ruta:** Google Routes con trafico (`TRAFFIC_AWARE`), ida y vuelta, en el mejor orden. Mapa con marcadores y "Abrir toda la ruta en Google Maps" (hasta 9 paradas).
- **Navegacion por parada:** Navegar (Google Maps), Waze, Llamar, WhatsApp (icono), Entregado (recalcula desde ese punto).
- **Varias rutas:** "Mis rutas" guarda varios viajes en el telefono, con abrir, nueva y eliminar. Cada ruta tiene nombre editable.
- **Enlace para el domiciliario:** "Copiar enlace de la ruta" guarda la ruta en el servidor (KV) y copia un enlace corto `/s/<id>`. Ese enlace abre una vista de solo lectura: paradas en orden, Navegar, Waze, Llamar, WhatsApp y marcar Entregada (la marca se guarda en el telefono del domiciliario). Vence a los 7 dias.
- Los enlaces de versiones anteriores (`#/ruta/...` y `#/r/...`) siguen abriendo.

## Cambios recientes (en orden)

1. La app ya no menciona ningun restaurante: es de uso general. El nombre de la tienda por defecto es "Tienda" (`STORE_NAME` en `cloudflare.config.ts`).
2. Costos: fotos a 1280 px, Haiku con `thinking` desactivado en la lectura de comandas.
3. Varias rutas guardadas en el telefono, con migracion de la ruta unica anterior.
4. Enlace para el domiciliario: primero como hash comprimido, luego como enlace corto en KV.

## Decisiones

- **Google Maps Platform** para direcciones colombianas y trafico en vivo. Los cupos diarios estan topados para que el cobro sea cero con el uso normal (ver [cuentas-y-costos.md](cuentas-y-costos.md)).
- **Claude Haiku 5.5** para leer comandas: es el modelo mas barato y la lectura sale bien. Opus sirve de respaldo si hace falta, pero cuesta unas 30 veces mas.
- **Sin cuentas de usuario.** El acceso es por el enlace de la app. Los datos de rutas quedan en el telefono; el enlace del domiciliario guarda datos de clientes 7 dias en Cloudflare.
- **Waze** solo admite un destino por enlace. Por eso la ruta completa va a Google Maps y Waze queda por parada.
- **Plan gratuito de Cloudflare.** Cualquier servicio con costo se consulta antes.
