import type { LatLng, RoutePlan } from "../shared/types";
import type { Trip } from "./state";

/** Paquete que viaja en el enlace del domiciliario. Va en el #hash: el servidor no lo recibe. */
export interface SharedStop {
  n: string;
  a: string;
  u: string | null;
  c: string | null;
  p: string | null;
  amt: number;
  pay: string | null;
  note: string | null;
  lat: number;
  lng: number;
}

export interface SharedRoute {
  v: 1;
  name: string;
  from: { label: string; lat: number; lng: number };
  to: { label: string; lat: number; lng: number };
  durationSec: number;
  distanceM: number;
  stops: SharedStop[];
}

const PREFIX = "#/r/";
const LEGACY_PREFIX = "#/ruta/";

function bytesFromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function fromBase64Url(text: string): string {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Arma el paquete con las paradas en el orden de la ruta calculada. Null si aun no hay ruta. */
export function buildShare(trip: Trip, route: RoutePlan | undefined, store: LatLng): SharedRoute | null {
  if (!route) return null;
  const byId = new Map(trip.stops.map((s) => [s.id, s]));
  const stops: SharedStop[] = [];
  for (const id of route.orderedStopIds) {
    const s = byId.get(id);
    if (!s?.location || s.status === "entregada") continue;
    const o = s.order;
    stops.push({
      n: o.customer_name ?? "",
      a: o.address_street || o.address_raw,
      u: o.unit_details,
      c: [o.neighborhood, o.city].filter(Boolean).join(" · ") || null,
      p: o.phone,
      amt: o.amount_to_collect,
      pay: o.payment_method,
      note: o.delivery_notes,
      lat: s.location.lat,
      lng: s.location.lng,
    });
  }
  return {
    v: 1,
    name: trip.name,
    from: { label: trip.routeFrom ?? "la tienda", ...(trip.routeOrigin ?? store) },
    to: { label: trip.routeTo ?? "la tienda", ...(trip.routeDestination ?? store) },
    durationSec: route.totalDurationSec,
    distanceM: route.totalDistanceM,
    stops,
  };
}

function unpack(a: unknown[]): SharedRoute | null {
  if (a[0] !== 2) return null;
  const [, name, fromLabel, fromLat, fromLng, toLabel, toLat, toLng, durationSec, distanceM, ...rest] = a as [
    number, string, string, number, number, string, number, number, number, number, ...unknown[],
  ];
  const stops: SharedStop[] = rest.map((r) => {
    const [n, addr, u, c, p, amt, pay, note, lat, lng] = r as [string, string, string, string, string, number, string, string, number, number];
    return { n, a: addr, u: u || null, c: c || null, p: p || null, amt, pay: pay || null, note: note || null, lat, lng };
  });
  return {
    v: 1,
    name,
    from: { label: fromLabel, lat: fromLat, lng: fromLng },
    to: { label: toLabel, lat: toLat, lng: toLng },
    durationSec,
    distanceM,
    stops,
  };
}

async function inflate(bytes: Uint8Array): Promise<string> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

/** Guarda la ruta en el servidor y devuelve un enlace corto: /s/<id>. */
export async function shareUrl(route: SharedRoute): Promise<string> {
  const res = await fetch("/api/enlaces", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ route }),
  });
  if (!res.ok) throw new Error("No se pudo crear el enlace.");
  const { id } = (await res.json()) as { id: string };
  return `${location.origin}/s/${id}`;
}

/** Id del enlace corto si la URL es /s/<id>. */
export function linkIdFromPath(path: string): string | null {
  const match = /^\/s\/([A-Za-z0-9]{8})\/?$/.exec(path);
  return match ? match[1]! : null;
}

/** Trae la ruta guardada. Null si el enlace vencio o no existe. */
export async function fetchLink(id: string): Promise<SharedRoute | null> {
  const res = await fetch(`/api/enlaces/${id}`);
  if (!res.ok) return null;
  const route = (await res.json()) as SharedRoute;
  return route.v === 1 ? route : null;
}

/** Lee la ruta desde el enlace. Null si el hash no es un enlace de ruta valido. */
export async function readShared(hash: string): Promise<SharedRoute | null> {
  try {
    if (hash.startsWith(PREFIX)) {
      return unpack(JSON.parse(await inflate(bytesFromBase64Url(hash.slice(PREFIX.length)))) as unknown[]);
    }
    // Enlaces de la version anterior (sin comprimir).
    if (hash.startsWith(LEGACY_PREFIX)) {
      const route = JSON.parse(fromBase64Url(hash.slice(LEGACY_PREFIX.length))) as SharedRoute;
      return route.v === 1 && Array.isArray(route.stops) ? route : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** Clave local para marcar las paradas entregadas en el telefono del domiciliario. */
export function sharedKey(id: string): string {
  return `mega-enrutador:entregas:${id.slice(0, 60)}`;
}
