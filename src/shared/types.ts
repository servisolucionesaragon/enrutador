// Tipos compartidos entre el Worker (servidor) y la app (navegador).

export type Platform = "rappi" | "pos" | "otro";

export interface LatLng {
  lat: number;
  lng: number;
}

/** Datos que Claude extrae de la foto de una comanda. */
export interface ExtractedOrder {
  platform: Platform;
  order_id: string | null;
  customer_name: string | null;
  phone: string | null;
  address_raw: string;
  address_street: string | null;
  city: string | null;
  neighborhood: string | null;
  place_name: string | null;
  unit_details: string | null;
  delivery_notes: string | null;
  payment_method: string | null;
  amount_to_collect: number;
  items_summary: string | null;
  handwritten_note: string | null;
  confidence: number;
}

export interface OcrImage {
  data: string; // base64 sin prefijo data:
  mediaType: "image/jpeg" | "image/png" | "image/webp";
}

export interface OcrRequest {
  images: OcrImage[];
}

export type OcrResult = { orders: ExtractedOrder[]; warnings: string[] } | { error: string };

export interface OcrResponse {
  results: OcrResult[];
  model: string;
}

export type Precision = "exacta" | "aproximada" | "lugar" | "manual";

export interface GeocodeCandidate {
  formattedAddress: string;
  location: LatLng;
  precision: Precision;
  source: "geocode" | "places";
}

export interface GeocodeRequest {
  street: string | null;
  city: string | null;
  neighborhood: string | null;
  placeName: string | null;
  raw: string;
  /** Busqueda libre (salida o llegada): usa el texto tal cual, sin anadir el municipio de la tienda. */
  free?: boolean;
}

export interface GeocodeResponse {
  candidates: GeocodeCandidate[];
  queries: string[];
}

export interface RouteStopInput {
  id: string;
  location: LatLng;
}

export interface RouteRequest {
  origin: LatLng;
  destination: LatLng;
  stops: RouteStopInput[];
}

export interface RouteLeg {
  fromId: string; // "origin" | stop id
  toId: string; // stop id | "destination"
  durationSec: number;
  staticDurationSec: number;
  distanceM: number;
  polyline: string;
}

export interface RoutePlan {
  orderedStopIds: string[];
  legs: RouteLeg[];
  totalDurationSec: number;
  totalDistanceM: number;
  polyline: string;
  computedAt: string;
  trafficAware: boolean;
}

export interface AppConfig {
  storeName: string;
  storeAddress: string;
  store: LatLng;
  mapsBrowserKey: string;
  maxStops: number;
  model: string;
}

export interface ApiError {
  error: string;
}
