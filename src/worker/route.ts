import { num, type Env } from "./env";
import { HttpError } from "./http";
import type { LatLng, RouteLeg, RoutePlan, RouteRequest } from "../shared/types";

interface RoutesApiLeg {
  duration?: string; // "123s"
  staticDuration?: string;
  distanceMeters?: number;
  polyline?: { encodedPolyline: string };
}

interface RoutesApiRoute {
  optimizedIntermediateWaypointIndex?: number[];
  legs: RoutesApiLeg[];
  duration?: string;
  staticDuration?: string;
  distanceMeters?: number;
  polyline?: { encodedPolyline: string };
}

const seconds = (s: string | undefined): number => (s ? Number(s.replace(/s$/, "")) || 0 : 0);
const waypoint = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });

export async function computeRoute(env: Env, req: RouteRequest): Promise<RoutePlan> {
  if (!env.GOOGLE_MAPS_SERVER_KEY) throw new HttpError("Falta configurar GOOGLE_MAPS_SERVER_KEY en el servidor.", 500);
  const maxStops = num(env.MAX_STOPS, 9);
  if (req.stops.length === 0) throw new HttpError("No hay paradas para enrutar.");
  if (req.stops.length > maxStops) throw new HttpError(`Maximo ${maxStops} paradas por viaje.`);

  const body = {
    origin: waypoint(req.origin),
    destination: waypoint(req.destination),
    intermediates: req.stops.map((s) => waypoint(s.location)),
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_AWARE", // TRAFFIC_AWARE_OPTIMAL no permite optimizeWaypointOrder
    optimizeWaypointOrder: req.stops.length > 1,
    languageCode: "es-CO",
    units: "METRIC",
  };

  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_SERVER_KEY,
      "X-Goog-FieldMask":
        "routes.optimizedIntermediateWaypointIndex,routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.duration,routes.legs.staticDuration,routes.legs.distanceMeters,routes.legs.polyline.encodedPolyline",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))) as { error?: { message?: string; status?: string } };
    throw new HttpError(`Google Routes: ${detail.error?.status ?? res.status}. ${detail.error?.message ?? ""}`.trim(), 502);
  }
  const data = (await res.json()) as { routes?: RoutesApiRoute[] };
  const route = data.routes?.[0];
  if (!route) throw new HttpError("Google no encontro una ruta entre las paradas.", 422);

  const order = route.optimizedIntermediateWaypointIndex ?? req.stops.map((_, i) => i);
  const orderedStopIds = order.map((i) => req.stops[i]!.id);
  const nodes = ["origin", ...orderedStopIds, "destination"];
  const legs: RouteLeg[] = route.legs.map((leg, i) => ({
    fromId: nodes[i]!,
    toId: nodes[i + 1]!,
    durationSec: seconds(leg.duration),
    staticDurationSec: seconds(leg.staticDuration),
    distanceM: leg.distanceMeters ?? 0,
    polyline: leg.polyline?.encodedPolyline ?? "",
  }));

  return {
    orderedStopIds,
    legs,
    totalDurationSec: seconds(route.duration),
    totalDistanceM: route.distanceMeters ?? 0,
    polyline: route.polyline?.encodedPolyline ?? "",
    computedAt: new Date().toISOString(),
    trafficAware: true,
  };
}
