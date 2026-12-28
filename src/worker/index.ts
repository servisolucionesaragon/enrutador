import { num, type Env } from "./env";
import { error, HttpError, json, readJson } from "./http";
import { extractOrders } from "./ocr";
import { geocode } from "./geocode";
import { computeRoute } from "./route";
import type { AppConfig, GeocodeRequest, OcrRequest, OcrResponse, RouteRequest } from "../shared/types";

const MAX_IMAGES_PER_REQUEST = 6;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;

  if (request.method === "GET" && path === "/api/config") {
    const config: AppConfig = {
      storeName: env.STORE_NAME || "Tienda",
      storeAddress: env.STORE_ADDRESS || "",
      store: { lat: num(env.STORE_LAT, 6.1645), lng: num(env.STORE_LNG, -75.5905) },
      mapsBrowserKey: env.GOOGLE_MAPS_BROWSER_KEY || "",
      maxStops: num(env.MAX_STOPS, 9),
      model: env.CLAUDE_MODEL || "claude-opus-5-5",
    };
    return json(config);
  }

  if (request.method === "POST" && path === "/api/ocr") {
    const body = await readJson<OcrRequest>(request);
    if (!Array.isArray(body.images) || body.images.length === 0) throw new HttpError("No llegaron imagenes.");
    if (body.images.length > MAX_IMAGES_PER_REQUEST) throw new HttpError(`Maximo ${MAX_IMAGES_PER_REQUEST} fotos por peticion.`);
    for (const img of body.images) {
      if (typeof img.data !== "string" || img.data.length * 0.75 > MAX_IMAGE_BYTES) throw new HttpError("Una imagen es demasiado grande (max 5 MB).");
      if (!["image/jpeg", "image/png", "image/webp"].includes(img.mediaType)) throw new HttpError("Formato de imagen no soportado.");
    }
    const results = await Promise.all(body.images.map((img) => extractOrders(env, img)));
    const response: OcrResponse = { results, model: env.CLAUDE_MODEL || "claude-opus-5-5" };
    return json(response);
  }

  if (request.method === "POST" && path === "/api/geocode") {
    const body = await readJson<GeocodeRequest>(request);
    if (!body.street && !body.placeName && !body.raw) throw new HttpError("No hay direccion para buscar.");
    return json(await geocode(env, body));
  }

  if (request.method === "POST" && path === "/api/route") {
    const body = await readJson<RouteRequest>(request);
    if (!body.origin || !body.destination || !Array.isArray(body.stops)) throw new HttpError("Peticion de ruta incompleta.");
    return json(await computeRoute(env, body));
  }

  if (request.method === "POST" && path === "/api/enlaces") {
    const body = await readJson<{ route?: { v?: number; stops?: unknown[] } }>(request);
    const route = body.route;
    if (!route || route.v !== 1 || !Array.isArray(route.stops) || route.stops.length > MAX_LINK_STOPS) {
      throw new HttpError("La ruta no es valida.");
    }
    const text = JSON.stringify(route);
    if (text.length > MAX_LINK_BYTES) throw new HttpError("La ruta es demasiado grande para un enlace.");
    const id = await newLinkId(env);
    await env.ENLACES.put(id, text, { expirationTtl: LINK_TTL_SECONDS });
    return json({ id });
  }

  const link = /^\/api\/enlaces\/([A-Za-z0-9]{8})$/.exec(path);
  if (request.method === "GET" && link) {
    const text = await env.ENLACES.get(link[1]!);
    if (!text) return error("El enlace vencio o no existe.", 404);
    return new Response(text, {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }

  return error("Ruta no encontrada.", 404);
}

const LINK_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const LINK_TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_LINK_STOPS = 20;
const MAX_LINK_BYTES = 60 * 1024;

/** Id corto y dificil de adivinar (8 caracteres, unos 47 bits). Evita colisiones con una lectura previa. */
async function newLinkId(env: Env): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const id = Array.from(bytes, (b) => LINK_ALPHABET[b % LINK_ALPHABET.length]).join("");
    if (!(await env.ENLACES.get(id))) return id;
  }
  throw new HttpError("No se pudo crear el enlace. Intenta de nuevo.", 500);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await handleApi(request, env, url);
    } catch (err) {
      if (err instanceof HttpError) return error(err.message, err.status);
      console.error(err);
      return error(`Error interno: ${(err as Error).message}`, 500);
    }
  },
} satisfies ExportedHandler<Env>;
