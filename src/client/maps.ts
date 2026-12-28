import type { LatLng } from "../shared/types";

let loading: Promise<typeof google> | null = null;

/** Carga el SDK de Google Maps una sola vez. */
export function loadMaps(key: string): Promise<typeof google> {
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    if (!key) {
      reject(new Error("Falta la key publica de Google Maps (GOOGLE_MAPS_BROWSER_KEY)."));
      return;
    }
    const w = window as unknown as { __mapsReady?: () => void };
    w.__mapsReady = () => resolve(google);
    const script = document.createElement("script");
    const params = new URLSearchParams({ key, v: "weekly", language: "es", region: "CO", loading: "async", callback: "__mapsReady" });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => reject(new Error("No se pudo cargar Google Maps."));
    document.head.appendChild(script);
  });
  return loading;
}

export function decodePolyline(encoded: string): LatLng[] {
  const out: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    out.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return out;
}

const ll = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** Navegacion a una parada desde la posicion actual del celular (Google Maps recalcula con trafico en vivo). */
export function navigateLink(to: LatLng): string {
  const q = new URLSearchParams({ api: "1", destination: ll(to), travelmode: "driving", dir_action: "navigate" });
  return `https://www.google.com/maps/dir/?${q}`;
}

/** Ruta completa, en orden, de la tienda a cada parada y de vuelta a la tienda. */
export function fullRouteLink(origin: LatLng, stops: LatLng[], destination: LatLng): string {
  const q = new URLSearchParams({ api: "1", origin: ll(origin), destination: ll(destination), travelmode: "driving" });
  if (stops.length) q.set("waypoints", stops.map(ll).join("|"));
  return `https://www.google.com/maps/dir/?${q}`;
}

export function wazeLink(to: LatLng): string {
  return `https://waze.com/ul?ll=${ll(to)}&navigate=yes`;
}

export interface RouteMarker {
  position: LatLng;
  label: string;
  done?: boolean;
}

const MAP_OPTIONS: google.maps.MapOptions = {
  disableDefaultUI: true,
  zoomControl: true,
  gestureHandling: "greedy",
  clickableIcons: false,
};

/** Mapa persistente de la ruta: se reutiliza entre renders para no recargar Google Maps. */
export class RouteMap {
  readonly el = document.createElement("div");
  private map: google.maps.Map | null = null;
  private overlays: (google.maps.Marker | google.maps.Polyline)[] = [];

  async mount(host: HTMLElement, key: string): Promise<void> {
    host.appendChild(this.el);
    const g = await loadMaps(key);
    if (!this.map) {
      await Promise.all([g.maps.importLibrary("maps"), g.maps.importLibrary("marker")]);
      this.map = new g.maps.Map(this.el, { ...MAP_OPTIONS, center: { lat: 6.17, lng: -75.59 }, zoom: 13 });
    } else {
      g.maps.event.trigger(this.map, "resize");
    }
  }

  draw(store: LatLng, markers: RouteMarker[], polyline: string, origin?: LatLng, destination?: LatLng): void {
    const map = this.map;
    if (!map) return;
    for (const o of this.overlays) o.setMap(null);
    this.overlays = [];
    const bounds = new google.maps.LatLngBounds();

    const path = polyline ? decodePolyline(polyline) : [];
    if (path.length) {
      const line = new google.maps.Polyline({ path, strokeColor: "#e8562a", strokeOpacity: 0.9, strokeWeight: 5, map });
      this.overlays.push(line);
      for (const p of path) bounds.extend(p);
    }

    const storeMarker = new google.maps.Marker({
      position: store,
      map,
      title: "Tienda",
      label: { text: "T", color: "#fff", fontWeight: "700" },
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 14, fillColor: "#1b1b1b", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
      zIndex: 1,
    });
    this.overlays.push(storeMarker);
    bounds.extend(store);

    if (origin) {
      const me = new google.maps.Marker({
        position: origin,
        map,
        title: "Tu posicion",
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#2563eb", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
      });
      this.overlays.push(me);
      bounds.extend(origin);
    }

    if (destination) {
      const end = new google.maps.Marker({
        position: destination,
        map,
        title: "Llegada",
        label: { text: "F", color: "#fff", fontWeight: "700" },
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 14, fillColor: "#2563eb", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
        zIndex: 1,
      });
      this.overlays.push(end);
      bounds.extend(destination);
    }

    markers.forEach((m, i) => {
      const marker = new google.maps.Marker({
        position: m.position,
        map,
        title: m.label,
        label: { text: String(i + 1), color: "#fff", fontWeight: "700" },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 15,
          fillColor: m.done ? "#3f9b5f" : "#e8562a",
          fillOpacity: 1,
          strokeColor: "#fff",
          strokeWeight: 2,
        },
        zIndex: 2,
      });
      this.overlays.push(marker);
      bounds.extend(m.position);
    });

    if (!bounds.isEmpty()) map.fitBounds(bounds, 48);
  }
}

/** Mapa pequeno con un pin arrastrable para corregir la ubicacion de una parada. */
export class PinMap {
  readonly el = document.createElement("div");
  private map: google.maps.Map | null = null;
  private marker: google.maps.Marker | null = null;
  onMove: ((p: LatLng) => void) | null = null;

  async mount(host: HTMLElement, key: string, position: LatLng): Promise<void> {
    host.appendChild(this.el);
    const g = await loadMaps(key);
    if (!this.map) {
      await Promise.all([g.maps.importLibrary("maps"), g.maps.importLibrary("marker")]);
      this.map = new g.maps.Map(this.el, { ...MAP_OPTIONS, center: position, zoom: 17 });
      this.marker = new g.maps.Marker({ position, map: this.map, draggable: true, title: "Arrastra para ajustar" });
      this.marker.addListener("dragend", () => {
        const p = this.marker?.getPosition();
        if (p) this.onMove?.({ lat: p.lat(), lng: p.lng() });
      });
      this.map.addListener("click", (e: google.maps.MapMouseEvent) => {
        if (!e.latLng) return;
        this.marker?.setPosition(e.latLng);
        this.onMove?.({ lat: e.latLng.lat(), lng: e.latLng.lng() });
      });
    } else {
      g.maps.event.trigger(this.map, "resize");
      this.setPosition(position);
    }
  }

  setPosition(position: LatLng): void {
    this.marker?.setPosition(position);
    this.map?.panTo(position);
  }
}

export function currentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Este navegador no tiene GPS."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => reject(new Error("No se pudo obtener tu ubicacion. Activa el GPS y da permiso al navegador.")),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 15_000 },
    );
  });
}
