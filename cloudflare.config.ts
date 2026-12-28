import { bindings, defineConfig } from "cf/config";

// Configuracion del Worker (plan gratuito de Cloudflare Workers).
// Secretos: NO van aqui. En local se leen de .dev.vars (copia .dev.vars.example);
// en produccion se suben con `npm run deploy -- --secrets-file .dev.vars`
// o con `npx cf workers secrets update`.
export default defineConfig({
  // ID de la cuenta de Cloudflare. Cambialo por el tuyo (panel de Cloudflare, pagina de inicio).
  accountId: "fd0f690f5092f930047c35d0084cb507",
  worker: {
    name: "mega-enrutador",
    compatibilityDate: "2026-09-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "./src/worker/index.ts",
    observability: { enabled: true },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      // --- Datos de la tienda: origen y destino de todas las rutas ---
      STORE_NAME: bindings.text("Tienda"),
      STORE_ADDRESS: bindings.text("Diagonal 39 # 33A Sur - 24, Envigado, Antioquia"),
      STORE_CITY: bindings.text("Envigado"),
      // Coordenadas de la tienda. Verificalas en Google Maps (clic derecho > copiar coordenadas).
      STORE_LAT: bindings.text("6.1645"),
      STORE_LNG: bindings.text("-75.5905"),
      // Centro y radio (metros) de la zona de reparto: sesga la busqueda de direcciones.
      AREA_LAT: bindings.text("6.17"),
      AREA_LNG: bindings.text("-75.59"),
      AREA_RADIUS_M: bindings.text("12000"),
      // Maximo de paradas por viaje (Google Maps acepta hasta 9 paradas intermedias al abrir la ruta completa).
      MAX_STOPS: bindings.text("9"),
      // Modelo de Claude para leer las comandas. claude-haiku-5-5 es ~40 veces mas barato si la lectura resulta suficiente.
      CLAUDE_MODEL: bindings.text("claude-haiku-5-5"),
      // Key de Google Maps del navegador: restringida por sitio web (referrer). Es un secreto de Cloudflare para no versionarla.
      GOOGLE_MAPS_BROWSER_KEY: bindings.secret(),

      // --- Secretos ---
      ANTHROPIC_API_KEY: bindings.secret(),
      GOOGLE_MAPS_SERVER_KEY: bindings.secret(),

      // Enlaces cortos para el domiciliario (KV, plan gratuito). Guarda la ruta 7 dias.
      // Namespace de KV para los enlaces cortos. Crea el tuyo con `npx cf kv namespaces create` (ver README).
      ENLACES: bindings.kv({ id: "4f17eeaabf084d039d7c981ef158c87a" }),

      ASSETS: bindings.assets(),
    },
  },
});
