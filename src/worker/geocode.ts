import { num, type Env } from "./env";
import { HttpError } from "./http";
import type { GeocodeCandidate, GeocodeRequest, GeocodeResponse, LatLng, Precision } from "../shared/types";

interface GeocodeApiResult {
  formatted_address: string;
  geometry: { location: LatLng; location_type: "ROOFTOP" | "RANGE_INTERPOLATED" | "GEOMETRIC_CENTER" | "APPROXIMATE" };
  partial_match?: boolean;
  types: string[];
}

interface PlacesApiResult {
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  displayName?: { text: string };
}

function area(env: Env): { center: LatLng; radiusM: number } {
  return {
    center: { lat: num(env.AREA_LAT, 6.17), lng: num(env.AREA_LNG, -75.59) },
    radiusM: num(env.AREA_RADIUS_M, 12000),
  };
}

function distanceM(a: LatLng, b: LatLng): number {
  const r = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

function boundsParam(center: LatLng, radiusM: number): string {
  const dLat = radiusM / 111_000;
  const dLng = radiusM / (111_000 * Math.cos((center.lat * Math.PI) / 180));
  return `${center.lat - dLat},${center.lng - dLng}|${center.lat + dLat},${center.lng + dLng}`;
}

async function geocodeQuery(env: Env, query: string): Promise<GeocodeCandidate[]> {
  const { center, radiusM } = area(env);
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", query);
  url.searchParams.set("region", "co");
  url.searchParams.set("language", "es");
  url.searchParams.set("components", "country:CO");
  url.searchParams.set("bounds", boundsParam(center, radiusM));
  url.searchParams.set("key", env.GOOGLE_MAPS_SERVER_KEY);
  const res = await fetch(url);
  if (!res.ok) throw new HttpError(`Geocoding respondio ${res.status}.`, 502);
  const body = (await res.json()) as { status: string; error_message?: string; results: GeocodeApiResult[] };
  if (body.status === "REQUEST_DENIED" || body.status === "OVER_QUERY_LIMIT") {
    throw new HttpError(`Google Geocoding: ${body.status}. ${body.error_message ?? ""}`.trim(), 502);
  }
  if (body.status !== "OK") return [];
  return body.results
    .filter((r) => distanceM(r.geometry.location, center) <= radiusM * 2)
    .map((r) => {
      const t = r.geometry.location_type;
      const precision: Precision = t === "ROOFTOP" || t === "RANGE_INTERPOLATED" ? "exacta" : "aproximada";
      return {
        formattedAddress: r.formatted_address,
        location: r.geometry.location,
        precision: r.partial_match ? "aproximada" : precision,
        source: "geocode" as const,
      };
    });
}

async function placesQuery(env: Env, query: string): Promise<GeocodeCandidate[]> {
  const { center, radiusM } = area(env);
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_SERVER_KEY,
      "X-Goog-FieldMask": "places.formattedAddress,places.location,places.displayName",
    },
    body: JSON.stringify({
      textQuery: query,
      languageCode: "es",
      regionCode: "CO",
      maxResultCount: 3,
      locationBias: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius: radiusM } },
    }),
  });
  if (!res.ok) return []; // Places API (New) puede no estar habilitada: no es fatal.
  const body = (await res.json()) as { places?: PlacesApiResult[] };
  return (body.places ?? [])
    .filter((p) => p.location)
    .map((p) => ({
      formattedAddress: [p.displayName?.text, p.formattedAddress].filter(Boolean).join(" · "),
      location: { lat: p.location!.latitude, lng: p.location!.longitude },
      precision: "lugar" as const,
      source: "places" as const,
    }))
    .filter((c) => distanceM(c.location, center) <= radiusM * 2);
}

function dedupe(candidates: GeocodeCandidate[]): GeocodeCandidate[] {
  const out: GeocodeCandidate[] = [];
  for (const c of candidates) {
    if (!out.some((o) => distanceM(o.location, c.location) < 25)) out.push(c);
  }
  return out;
}

export async function geocode(env: Env, req: GeocodeRequest): Promise<GeocodeResponse> {
  if (!env.GOOGLE_MAPS_SERVER_KEY) throw new HttpError("Falta configurar GOOGLE_MAPS_SERVER_KEY en el servidor.", 500);
  if (req.free) {
    const text = req.raw.trim();
    const q = /colombia/i.test(text) ? text : `${text}, Colombia`;
    const found = await geocodeQuery(env, q);
    return { candidates: dedupe(found).slice(0, 5), queries: [q] };
  }
  const city = (req.city || env.STORE_CITY || "Envigado").trim();
  const queries: string[] = [];
  const candidates: GeocodeCandidate[] = [];

  if (req.street) {
    const q = `${req.street.trim()}, ${city}, Antioquia, Colombia`;
    queries.push(q);
    candidates.push(...(await geocodeQuery(env, q)));
  }

  // Si la via no dio un punto exacto, busca el edificio o unidad por nombre.
  const exact = candidates.some((c) => c.precision === "exacta");
  if (!exact && req.placeName) {
    const q = [req.placeName, req.neighborhood, city].filter(Boolean).join(" ");
    queries.push(`[lugar] ${q}`);
    candidates.push(...(await placesQuery(env, q)));
  }

  // Ultimo recurso: la direccion cruda tal como esta impresa.
  if (candidates.length === 0 && req.raw) {
    const q = `${req.raw}, ${city}, Colombia`;
    queries.push(q);
    candidates.push(...(await geocodeQuery(env, q)));
  }

  const order: Record<Precision, number> = { exacta: 0, lugar: 1, aproximada: 2, manual: 3 };
  return {
    candidates: dedupe(candidates)
      .sort((a, b) => order[a.precision] - order[b.precision])
      .slice(0, 5),
    queries,
  };
}
