import type { AppConfig, ExtractedOrder, GeocodeCandidate, LatLng, Precision, RoutePlan } from "../shared/types";

export type StopStatus = "leyendo" | "ubicando" | "revisar" | "lista" | "entregada" | "error";

export interface Stop {
  id: string;
  createdAt: string;
  thumb?: string;
  order: ExtractedOrder;
  location?: LatLng;
  precision?: Precision;
  candidates: GeocodeCandidate[];
  status: StopStatus;
  error?: string;
  deliveredAt?: string;
}

/** Punto de salida o llegada fijado por el domiciliario. Si no existe, se usa la tienda. */
export interface Place {
  label: string;
  location: LatLng;
}

export interface Trip {
  id: string;
  /** Nombre que ve el equipo en "Mis rutas" y en el enlace del domiciliario. */
  name: string;
  /** Celular del domiciliario (opcional), para enviarle la ruta por WhatsApp. */
  driverPhone?: string;
  createdAt: string;
  stops: Stop[];
  route?: RoutePlan;
  /** Salida y llegada elegidas para el viaje. Sin valor = la tienda. */
  origin?: Place;
  destination?: Place;
  /** Con que salida, llegada y etiquetas se calculo la ultima ruta (para dibujarla y enlazarla). */
  routeOrigin?: LatLng;
  routeDestination?: LatLng;
  routeFrom?: string;
  routeTo?: string;
}

export type Screen =
  | { name: "trip" }
  | { name: "edit"; stopId: string }
  | { name: "route" }
  | { name: "routes" }
  | { name: "place"; which: "origin" | "destination" };

export interface State {
  trip: Trip;
  /** Todas las rutas guardadas en este equipo. `trip` es una de ellas. */
  trips: Trip[];
  screen: Screen;
  config: AppConfig | null;
  busy: string | null;
  routing: boolean;
}

const KEY_LIB = "mega-enrutador:rutas";
/** Version anterior: una sola ruta. Se migra la primera vez. */
const KEY_OLD = "mega-enrutador:trip";

export function emptyOrder(): ExtractedOrder {
  return {
    platform: "otro",
    order_id: null,
    customer_name: null,
    phone: null,
    address_raw: "",
    address_street: null,
    city: null,
    neighborhood: null,
    place_name: null,
    unit_details: null,
    delivery_notes: null,
    payment_method: null,
    amount_to_collect: 0,
    items_summary: null,
    handwritten_note: null,
    confidence: 0,
  };
}

function defaultName(date = new Date()): string {
  const stamp = date.toLocaleString("es-CO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return `Ruta ${stamp}`;
}

export function newTrip(): Trip {
  const now = new Date();
  return { id: crypto.randomUUID().slice(0, 8), name: defaultName(now), createdAt: now.toISOString(), stops: [] };
}

/** Repara datos guardados: paradas colgadas por una recarga y rutas sin nombre. */
function repair(trips: Trip[]): void {
  for (const trip of trips) {
    trip.name = trip.name || defaultName(new Date(trip.createdAt));
    for (const s of trip.stops) {
      if (s.status === "leyendo" || s.status === "ubicando") {
        s.status = s.location ? "revisar" : "error";
        s.error = s.error ?? "La lectura se interrumpio. Vuelve a tomar la foto.";
      }
    }
  }
}

function loadLibrary(): { rutas: Trip[]; activa: string } {
  try {
    const raw = localStorage.getItem(KEY_LIB);
    if (raw) {
      const lib = JSON.parse(raw) as { activa: string; rutas: Trip[] };
      if (lib.rutas?.length) {
        repair(lib.rutas);
        const activa = lib.rutas.some((t) => t.id === lib.activa) ? lib.activa : lib.rutas[0]!.id;
        return { rutas: lib.rutas, activa };
      }
    }
  } catch {
    // Datos daniados: se empieza con una ruta nueva.
  }
  try {
    const old = localStorage.getItem(KEY_OLD);
    if (old) {
      const trip = JSON.parse(old) as Trip;
      repair([trip]);
      return { rutas: [trip], activa: trip.id };
    }
  } catch {
    // Sin ruta anterior.
  }
  const trip = newTrip();
  return { rutas: [trip], activa: trip.id };
}

const library = loadLibrary();

export const state: State = {
  trip: library.rutas.find((t) => t.id === library.activa) ?? library.rutas[0]!,
  trips: library.rutas,
  screen: { name: "trip" },
  config: null,
  busy: null,
  routing: false,
};

/** Crea una ruta nueva y la deja activa. */
export function createTrip(): Trip {
  const trip = newTrip();
  state.trips.unshift(trip);
  state.trip = trip;
  return trip;
}

export function openTrip(id: string): void {
  const trip = state.trips.find((t) => t.id === id);
  if (trip) state.trip = trip;
}

export function deleteTrip(id: string): void {
  state.trips = state.trips.filter((t) => t.id !== id);
  if (!state.trips.length) state.trips.push(newTrip());
  if (!state.trips.includes(state.trip)) state.trip = state.trips[0]!;
}

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribe(fn: Listener): void {
  listeners.add(fn);
}

/** Guarda todas las rutas sin avisar a la pantalla (para cambios que no requieren repintar). */
export function persist(): void {
  try {
    localStorage.setItem(KEY_LIB, JSON.stringify({ activa: state.trip.id, rutas: state.trips }));
    localStorage.removeItem(KEY_OLD);
  } catch {
    // Sin espacio: la app sigue funcionando en memoria.
  }
}

export function commit(): void {
  persist();
  for (const fn of listeners) fn();
}

export function stopById(id: string): Stop | undefined {
  return state.trip.stops.find((s) => s.id === id);
}

/** Paradas pendientes con ubicacion: las que entran en la ruta. */
export function routableStops(): Stop[] {
  return state.trip.stops.filter((s) => s.status !== "entregada" && s.location);
}

export function pendingWithoutLocation(): Stop[] {
  return state.trip.stops.filter((s) => s.status !== "entregada" && !s.location);
}
