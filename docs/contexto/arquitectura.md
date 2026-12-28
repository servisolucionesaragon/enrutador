# Arquitectura

## Piezas

| Pieza | Donde | Notas |
| --- | --- | --- |
| Frontend | `src/client/` | Vite + TypeScript, sin framework. PWA con `public/sw.js` (red primero). |
| API | `src/worker/` | Cloudflare Worker con assets estaticos. Rutas `/api/*`. |
| Compartidos | `src/shared/types.ts` | Tipos que usan cliente y servidor. |
| Configuracion | `cloudflare.config.ts` | Datos de la tienda, modelo, claves publicas, bindings. |
| Secretos | Cloudflare (produccion) y `.dev.vars` (local) | `ANTHROPIC_API_KEY`, `GOOGLE_MAPS_SERVER_KEY`. |

## Archivos clave

- `src/client/main.ts`: pantallas (viaje, editar parada, lugar, ruta, mis rutas), acciones y arranque. Si la URL es `/s/<id>` o tiene hash de ruta, muestra la vista del domiciliario en vez de la app.
- `src/client/state.ts`: biblioteca de rutas en `localStorage` (`mega-enrutador:rutas`), migracion de la version de una sola ruta (`mega-enrutador:trip`), crear, abrir y eliminar.
- `src/client/share.ts`: arma el paquete de la ruta, crea el enlace corto, lee `/s/<id>` y los enlaces antiguos.
- `src/client/driver.ts`: vista del domiciliario. No llama a Google ni a Claude.
- `src/client/maps.ts`: carga de Google Maps, mapas de ruta y de pin, enlaces de Google Maps y Waze.
- `src/client/image.ts`: reduce las fotos a 1280 px JPEG 0,80 antes de enviarlas.
- `src/worker/ocr.ts`: lectura de comandas con Claude (salida estructurada con zod). Con Haiku, `thinking` va desactivado.
- `src/worker/geocode.ts`: Geocoding, Places por nombre, y busqueda libre para salida o llegada.
- `src/worker/route.ts`: Routes API con `TRAFFIC_AWARE` y `optimizeWaypointOrder`.
- `src/worker/index.ts`: enrutador de la API.

## Rutas de la API

| Metodo | Ruta | Para que |
| --- | --- | --- |
| GET | `/api/config` | Datos de la tienda, clave publica del mapa, modelo, maximo de paradas |
| POST | `/api/ocr` | Lee hasta 6 fotos con Claude |
| POST | `/api/geocode` | Ubica una direccion (`free: true` para busqueda libre) |
| POST | `/api/route` | Calcula la ruta con trafico |
| POST | `/api/enlaces` | Guarda una ruta en KV y devuelve `{ id }` (8 caracteres, vence en 7 dias, maximo 20 paradas y 60 KB) |
| GET | `/api/enlaces/<id>` | Devuelve la ruta guardada, o 404 si vencio |

Las rutas que no empiezan por `/api/` las sirve el asset binding con `single-page-application`, asi que `/s/<id>` llega a la app.

## Enlaces del domiciliario

- Nuevo: `https://<dominio>/s/<id>`. La ruta esta en KV (`ENLACES`).
- Anteriores: `#/r/<base64url de JSON comprimido con deflate-raw>` y `#/ruta/<base64url de JSON>`. Viven solo en el hash, no pasan por el servidor.

## Almacenamiento

- Telefono (cada domiciliario o el equipo): `localStorage`. Tiene las rutas, paradas y fotos en miniatura.
- Cloudflare KV `mega-enrutador-enlaces`: solo las rutas compartidas, 7 dias.
- Las marcas de "Entregada" en la vista del domiciliario: `localStorage` del telefono que abre el enlace.
