# Mega Enrutador

App web (PWA, pensada para celular) que enruta los domicilios de la tienda a partir de fotos de las comandas.

Flujo para el domiciliario:

1. Abre la app en el celular y toca **Fotografiar comandas** (una o varias fotos seguidas; sirven las comandas de Rappi y las del POS propio).
2. Claude lee cada foto y extrae cliente, telefono, direccion, barrio, edificio, apartamento, indicaciones y cuanto hay que cobrar en la puerta.
3. Google Maps ubica cada direccion. Si una queda dudosa aparece como **Revisar**: se corrige el texto o se arrastra el pin en el mapa.
4. **Calcular ruta** pide a Google la ruta mas rapida con el trafico actual, saliendo de la tienda, pasando por todas las paradas en el mejor orden y volviendo a la tienda.
5. En cada parada: **Navegar** (abre Google Maps con navegacion por voz y rutas alternas si hay trancon), **Waze**, **Llamar**, y **Entregado**. Al marcar una entrega la ruta se recalcula desde ese punto.

## Arquitectura

| Pieza | Tecnologia | Costo |
| --- | --- | --- |
| Frontend | Vite + TypeScript (sin framework), PWA instalable | Gratis |
| Backend | Cloudflare Worker (`src/worker`), guarda las API keys | Plan gratuito de Workers (100.000 peticiones/dia) |
| Lectura de comandas | API de Claude (vision + salida estructurada) | ~ $0,015 USD por foto con `claude-opus-5-5`; ~ $0,0005 con `claude-haiku-5-5` (modelo actual) |
| Geocodificacion y rutas | Google Geocoding API, Routes API, Places API (New), Maps JavaScript API | Cuota gratuita mensual de Google Maps Platform (10.000 llamadas por API con Essentials) |

Carpetas:

- `src/client/` app del navegador (`main.ts` pantallas, `maps.ts` Google Maps y enlaces de navegacion, `image.ts` reduce las fotos antes de enviarlas).
- `src/worker/` API: `ocr.ts` (Claude), `geocode.ts` (Google Geocoding + Places), `route.ts` (Google Routes con `optimizeWaypointOrder` y trafico), `index.ts` (rutas `/api/*`).
- `src/shared/types.ts` tipos compartidos.
- `cloudflare.config.ts` configuracion del Worker: datos de la tienda, zona de reparto, modelo de Claude.
- `fotos-ejemplo/` comandas de muestra.

## Configuracion inicial (una sola vez)

### 1. Google Maps Platform

1. Entra a <https://console.cloud.google.com/>, crea un proyecto y activa la facturacion (Google exige tarjeta aunque el uso quede dentro de la cuota gratuita).
2. En **APIs y servicios > Biblioteca** habilita: **Geocoding API**, **Routes API**, **Places API (New)** y **Maps JavaScript API**.
3. En **Credenciales** crea dos claves:
   - **Clave de servidor** (`GOOGLE_MAPS_SERVER_KEY`): restriccion de API = Geocoding API, Routes API, Places API (New). Sin restriccion de sitio.
   - **Clave de navegador** (`GOOGLE_MAPS_BROWSER_KEY`): restriccion de API = Maps JavaScript API; restriccion de aplicacion = sitios web, con la URL donde quede la app (por ejemplo `https://mega-enrutador.<tu-subdominio>.workers.dev/*`) y `http://localhost:5173/*` para pruebas.

### 2. API de Claude

Crea una API key en <https://platform.claude.com/> (`ANTHROPIC_API_KEY`). El modelo se cambia en `cloudflare.config.ts` (`CLAUDE_MODEL`).

### 3. Datos de la tienda

En `cloudflare.config.ts` revisa `STORE_NAME`, `STORE_ADDRESS`, `STORE_LAT`, `STORE_LNG` (clic derecho en Google Maps sobre la tienda > copiar coordenadas) y la zona de reparto (`AREA_*`).

## Desarrollo local

> La carpeta de trabajo es `C:\Users\yorbi\Proyectos\mega-enrutador`. La copia en `Z:\SSA\Proyectos SSA\Mega Enrutador` es un espejo del codigo: `node_modules` no funciona en esa unidad de red (es muy lenta), asi que instala y ejecuta siempre desde la copia local.

```powershell
npm install
Copy-Item .dev.vars.example .dev.vars   # y pon las keys reales
npm run dev                             # http://localhost:5173
```

Para probar desde el celular en la misma red Wi-Fi, abre `http://<IP-del-PC>:5173` (la camara solo funciona en `localhost` o HTTPS, asi que en el celular usa **Galeria** o prueba ya desplegado).

Comprobaciones: `npm run check` (tipos) y `npm run build`.

## Despliegue en Cloudflare (gratis)

```powershell
npx cf login
npm run deploy -- --secrets-file .dev.vars
```

El primer comando abre el navegador para autorizar el cf CLI. El segundo compila y publica el Worker junto con la app, subiendo los secretos del archivo `.dev.vars`. Los siguientes despliegues solo necesitan `npm run deploy`. La URL queda como `https://mega-enrutador.<tu-subdominio>.workers.dev`; se puede conectar un dominio propio desde el panel de Cloudflare.

Para cambiar un secreto sin redesplegar: `npx cf workers secrets update`.

## Instalar en el celular

Abre la URL en Chrome (Android) o Safari (iPhone) y usa **Agregar a pantalla de inicio**. Queda como una app con icono propio.

## Limites y decisiones

- El acceso es por link abierto (sin clave): cualquiera con la URL puede gastar cuota de las APIs. Si se filtra la URL, basta con redesplegar con otro nombre de Worker.
- Maximo 9 paradas por viaje (`MAX_STOPS`): es el limite de Google Maps para abrir la ruta completa en la app. Las paradas se calculan en un solo viaje ida y vuelta a la tienda.
- La ruta se calcula con trafico en vivo en el momento de pedirla. Los desvios por trancon durante el recorrido los maneja la app de Google Maps al tocar **Navegar**; con **Recalcular desde mi ubicacion** se vuelve a pedir la mejor ruta para las paradas que faltan.
- Las comandas se guardan solo en el celular (localStorage). **Nuevo viaje** las borra.
