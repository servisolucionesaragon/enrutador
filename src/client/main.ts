import "./styles/app.css";
import { api } from "./api";
import { prepareImage } from "./image";
import { clock, cop, esc, km, minutes, uid, whatsappLink } from "./format";
import {
  commit,
  createTrip,
  deleteTrip,
  emptyOrder,
  openTrip,
  persist,
  pendingWithoutLocation,
  routableStops,
  state,
  stopById,
  subscribe,
  type Place,
  type Stop,
  type StopStatus,
} from "./state";
import { PinMap, RouteMap, currentPosition, fullRouteLink, navigateLink, wazeLink } from "./maps";
import { renderDriver } from "./driver";
import { buildShare, fetchLink, linkIdFromPath, readShared, sharedKey, shareUrl } from "./share";
import type { ExtractedOrder, GeocodeCandidate, LatLng, OcrImage } from "../shared/types";

const app = document.getElementById("app")!;
const toastEl = document.getElementById("toast")!;
const routeMap = new RouteMap();
const pinMap = new PinMap();
const OCR_BATCH = 6;

/** Busqueda en curso de un punto de salida o llegada (no se guarda hasta confirmar). */
const placeDraft: { query: string; candidates: GeocodeCandidate[]; selected: number; gps?: LatLng } = {
  query: "",
  candidates: [],
  selected: -1,
};

function sameSpot(a: LatLng, b: LatLng): boolean {
  return a.lat === b.lat && a.lng === b.lng;
}

/** Punto de salida actual: el elegido para el viaje o la tienda. */
function startPoint(): LatLng {
  return state.trip.origin?.location ?? state.config!.store;
}

function startLabel(): string {
  return state.trip.origin?.label ?? "la tienda";
}

function chosenPlace(): Place | undefined {
  if (placeDraft.gps) return { label: "Mi ubicacion", location: placeDraft.gps };
  const c = placeDraft.candidates[placeDraft.selected];
  return c ? { label: c.formattedAddress, location: c.location } : undefined;
}

// ---------- Utilidades de UI ----------

let toastTimer = 0;
function toast(message: string, ms = 4500): void {
  toastEl.textContent = message;
  toastEl.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), ms);
}

function setBusy(message: string | null): void {
  state.busy = message;
  commit();
}

const PLATFORM: Record<ExtractedOrder["platform"], string> = { rappi: "Rappi", pos: "Tienda", otro: "Otro" };

const STATUS: Record<StopStatus, { label: string; cls: string }> = {
  leyendo: { label: "Leyendo", cls: "chip-accent chip-busy" },
  ubicando: { label: "Ubicando", cls: "chip-accent chip-busy" },
  revisar: { label: "Revisar", cls: "chip-warn" },
  lista: { label: "Lista", cls: "chip-ok" },
  entregada: { label: "Entregada", cls: "chip-ok" },
  error: { label: "Error", cls: "chip-bad" },
};

const PRECISION = { exacta: "Ubicacion exacta", aproximada: "Ubicacion aproximada", lugar: "Por nombre del lugar", manual: "Pin ajustado a mano" };

function statusChip(stop: Stop): string {
  const s = STATUS[stop.status];
  return `<span class="chip ${s.cls}">${s.label}</span>`;
}

function addressLine(o: ExtractedOrder): string {
  const main = o.address_street || o.address_raw || "Sin direccion";
  const where = [o.place_name, o.neighborhood, o.city].filter(Boolean).join(" · ");
  return `<p class="addr"><strong>${esc(main)}</strong>${o.unit_details ? ` · ${esc(o.unit_details)}` : ""}${
    where ? `<br><span class="dim">${esc(where)}</span>` : ""
  }</p>`;
}

// ---------- Pantalla: viaje ----------

function renderStopCard(stop: Stop, index: number): string {
  const o = stop.order;
  const meta = [PLATFORM[o.platform], o.order_id ? `#${o.order_id}` : "", o.handwritten_note ? `✎ ${o.handwritten_note}` : ""]
    .filter(Boolean)
    .join(" · ");
  return `
<article class="card ${stop.status === "entregada" ? "is-done" : ""}" data-stop="${stop.id}">
  <div class="card-head">
    ${stop.thumb ? `<img class="thumb" src="${stop.thumb}" alt="">` : `<div class="num">${index + 1}</div>`}
    <div class="card-title">
      <h3>${esc(o.customer_name || "Sin nombre")}</h3>
      <div class="meta">${esc(meta)}</div>
    </div>
    ${statusChip(stop)}
  </div>
  ${addressLine(o)}
  ${o.delivery_notes ? `<p class="notes">${esc(o.delivery_notes)}</p>` : ""}
  ${o.items_summary ? `<p class="notes">${esc(o.items_summary)}</p>` : ""}
  ${stop.error ? `<p class="notice notice-bad">${esc(stop.error)}</p>` : ""}
  <div class="chips">
    ${o.amount_to_collect > 0 ? `<span class="cobrar">Cobrar ${cop(o.amount_to_collect)}</span>` : `<span class="chip chip-ok">Pagado</span>`}
    ${stop.precision ? `<span class="chip">${PRECISION[stop.precision]}</span>` : ""}
  </div>
  <div class="row">
    ${o.phone ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(o.phone)}">Llamar</a>` : ""}
    <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${stop.id}">Editar</button>
    <button class="btn btn-ghost btn-sm" data-action="remove" data-id="${stop.id}">Quitar</button>
  </div>
</article>`;
}

function renderTrip(): string {
  const { trip, config, busy } = state;
  const ready = routableStops();
  const missing = pendingWithoutLocation();
  const reading = trip.stops.some((s) => s.status === "leyendo" || s.status === "ubicando");
  const canRoute = ready.length > 0 && !reading && !busy;
  const maxStops = config?.maxStops ?? 9;
  return `
<header class="topbar">
  <h1>Mega Enrutador</h1>
  <button class="btn btn-ghost btn-sm" data-action="new-trip">Nueva ruta</button>
</header>
${busy ? `<div class="busybar">${esc(busy)}</div>` : ""}
<main class="main">
  <div class="trip-bar">
    <input id="trip-name" class="trip-name" value="${esc(trip.name)}" aria-label="Nombre de la ruta" autocomplete="off">
    <button class="btn btn-ghost btn-sm" data-action="routes">Mis rutas (${state.trips.length})</button>
  </div>
  <div class="row">
    <label class="btn btn-primary btn-big" style="flex:2">
      <input type="file" accept="image/*" capture="environment" multiple hidden data-action="photos">
      Fotografiar comandas
    </label>
    <label class="btn btn-ghost btn-big">
      <input type="file" accept="image/*" multiple hidden data-action="photos">
      Galeria
    </label>
  </div>
  ${
    trip.stops.length
      ? trip.stops.map(renderStopCard).join("")
      : `<div class="empty">
          <h2>Sin comandas todavia</h2>
          <p>Toma una foto a cada comanda (o varias seguidas). La app lee la direccion, la ubica en el mapa y arma la ruta mas corta ida y vuelta a la tienda.</p>
        </div>`
  }
  ${renderSetup()}
  <button class="btn btn-ghost btn-sm" data-action="add-manual">+ Agregar una direccion a mano</button>
  ${missing.length ? `<p class="notice">${missing.length} parada(s) sin ubicacion. Editalas para incluirlas en la ruta.</p>` : ""}
  ${ready.length > maxStops ? `<p class="notice notice-bad">Maximo ${maxStops} paradas por viaje. Quita ${ready.length - maxStops} o marca algunas como entregadas.</p>` : ""}
</main>
<footer class="bottombar">
  <button class="btn btn-dark btn-block btn-big" data-action="route" ${canRoute && ready.length <= maxStops ? "" : "disabled"}>
    Calcular ruta${ready.length ? ` · ${ready.length} parada${ready.length === 1 ? "" : "s"}` : ""}
  </button>
</footer>`;
}

// ---------- Pantalla: editar parada ----------

function field(name: string, label: string, value: string | number | null, opts: { type?: string; textarea?: boolean; placeholder?: string } = {}): string {
  const v = esc(value ?? "");
  const input = opts.textarea
    ? `<textarea name="${name}" placeholder="${esc(opts.placeholder ?? "")}">${v}</textarea>`
    : `<input name="${name}" type="${opts.type ?? "text"}" value="${v}" placeholder="${esc(opts.placeholder ?? "")}" autocomplete="off">`;
  return `<div class="field"><label for="f-${name}">${label}</label>${input.replace(`name="${name}"`, `id="f-${name}" name="${name}"`)}</div>`;
}

function renderEdit(stopId: string): string {
  const stop = stopById(stopId);
  if (!stop) return renderTrip();
  const o = stop.order;
  const hasKey = Boolean(state.config?.mapsBrowserKey);
  const selected = stop.candidates.findIndex((c) => stop.location && c.location.lat === stop.location.lat && c.location.lng === stop.location.lng);
  return `
<header class="topbar">
  <button class="btn btn-ghost btn-sm" data-action="back">← Volver</button>
  <h1>Editar parada</h1>
</header>
${state.busy ? `<div class="busybar">${esc(state.busy)}</div>` : ""}
<main class="main">
  <form id="edit-form" data-id="${stop.id}" class="main" style="padding:0">
    ${stop.thumb ? `<img src="${stop.thumb}" alt="Foto de la comanda" style="width:72px;height:72px;object-fit:cover;border-radius:var(--radius-sm)">` : ""}
    <div class="grid-2">
      ${field("customer_name", "Cliente", o.customer_name)}
      ${field("phone", "Telefono", o.phone, { type: "tel" })}
    </div>
    ${field("address_street", "Direccion (via)", o.address_street, { placeholder: "Carrera 27AA # 36 Sur - 200" })}
    <div class="grid-2">
      ${field("city", "Municipio", o.city, { placeholder: state.config?.storeName.includes("Envigado") ? "Envigado" : "" })}
      ${field("neighborhood", "Barrio", o.neighborhood)}
    </div>
    <div class="grid-2">
      ${field("place_name", "Edificio / unidad", o.place_name)}
      ${field("unit_details", "Apto, torre, casa", o.unit_details)}
    </div>
    ${field("delivery_notes", "Indicaciones", o.delivery_notes, { textarea: true })}
    <div class="grid-2">
      ${field("amount_to_collect", "Cobrar en la puerta ($)", o.amount_to_collect, { type: "number" })}
      ${field("order_id", "N° pedido", o.order_id)}
    </div>
    ${o.address_raw ? `<p class="small">Impreso: ${esc(o.address_raw)}</p>` : ""}
    ${stop.error ? `<p class="notice notice-bad">${esc(stop.error)}</p>` : ""}

    <button type="button" class="btn btn-ghost" data-action="geocode">Buscar direccion en el mapa</button>

    ${
      stop.candidates.length
        ? `<div class="candidates" role="radiogroup" aria-label="Resultados">
          ${stop.candidates
            .map(
              (c, i) => `<label class="candidate ${i === selected ? "is-selected" : ""}">
                <input type="radio" name="candidate" value="${i}" ${i === selected ? "checked" : ""}>
                <span><strong>${esc(c.formattedAddress)}</strong><br><span class="small">${PRECISION[c.precision]}</span></span>
              </label>`,
            )
            .join("")}
        </div>`
        : ""
    }

    ${
      stop.location
        ? `<div class="map" id="pin-map"></div>
           <p class="map-hint">${hasKey ? "Arrastra el pin o toca el mapa para corregir la ubicacion." : "Configura GOOGLE_MAPS_BROWSER_KEY para ver el mapa."}</p>
           ${stop.precision ? `<p class="small">${PRECISION[stop.precision]} · <span class="mono">${stop.location.lat.toFixed(5)}, ${stop.location.lng.toFixed(5)}</span></p>` : ""}`
        : `<p class="notice">Esta parada aun no tiene ubicacion. Corrige la direccion y busca de nuevo.</p>`
    }

    <div class="row">
      <button type="button" class="btn btn-ghost" data-action="back">Cancelar</button>
      <button type="submit" class="btn btn-primary">Guardar</button>
    </div>
  </form>
</main>`;
}

function renderSetup(): string {
  const { trip, config } = state;
  const origin = trip.origin?.label ?? "La tienda";
  const destination = trip.destination?.label ?? "Vuelve a la tienda";
  const custom = Boolean(trip.origin || trip.destination);
  return `
<section class="card setup">
  <h3>Ruta del viaje</h3>
  <div class="setup-line">
    <div><span class="small">Sale desde</span><br><b>${esc(origin)}</b></div>
    <button class="btn btn-ghost btn-sm" data-action="place" data-which="origin">Cambiar</button>
  </div>
  <div class="setup-line">
    <div><span class="small">Termina en</span><br><b>${esc(destination)}</b></div>
    <button class="btn btn-ghost btn-sm" data-action="place" data-which="destination">Cambiar</button>
  </div>
  ${custom ? `<button class="btn btn-ghost btn-sm" data-action="reset-places">Volver a la tienda como salida y llegada</button>` : ""}
</section>`;
}

function renderPlace(which: "origin" | "destination"): string {
  const title = which === "origin" ? "Punto de salida" : "Punto de llegada";
  const hint =
    which === "origin"
      ? "Escribe desde donde sale el domiciliario, o usa tu ubicacion actual."
      : "Escribe la direccion final. Si no eliges una, la ruta vuelve a la tienda.";
  const chosen = chosenPlace();
  return `
<header class="topbar">
  <button class="btn btn-ghost btn-sm" data-action="back">← Ruta</button>
  <h1>${title}</h1>
</header>
${state.busy ? `<div class="busybar">${esc(state.busy)}</div>` : ""}
<main class="main">
  <p class="small">${hint}</p>
  <form id="place-form" class="main" style="padding:0">
    <div class="field">
      <label for="place-q">Direccion</label>
      <input id="place-q" name="q" value="${esc(placeDraft.query)}" placeholder="Calle 10 # 43-20, Medellin" autocomplete="off">
    </div>
    <div class="row">
      <button type="button" class="btn btn-ghost" data-action="place-search">Buscar</button>
      ${which === "origin" ? `<button type="button" class="btn btn-ghost" data-action="place-gps">Usar mi ubicacion</button>` : ""}
    </div>
    ${
      placeDraft.candidates.length
        ? `<div class="candidates" role="radiogroup" aria-label="Resultados">
          ${placeDraft.candidates
            .map(
              (c, i) => `<label class="candidate ${i === placeDraft.selected ? "is-selected" : ""}">
                <input type="radio" name="place-candidate" value="${i}" ${i === placeDraft.selected ? "checked" : ""}>
                <span><strong>${esc(c.formattedAddress)}</strong><br><span class="small">${PRECISION[c.precision]}</span></span>
              </label>`,
            )
            .join("")}
        </div>`
        : ""
    }
    ${placeDraft.gps ? `<p class="notice">Se usara tu ubicacion actual del telefono.</p>` : ""}
    <div class="row">
      <button type="button" class="btn btn-ghost" data-action="place-store">Usar la tienda</button>
      <button type="submit" class="btn btn-primary" ${chosen ? "" : "disabled"}>Guardar</button>
    </div>
  </form>
</main>`;
}

// ---------- Pantalla: ruta ----------

function routeIsCurrent(): boolean {
  const route = state.trip.route;
  if (!route) return false;
  const ids = routableStops()
    .map((s) => s.id)
    .sort()
    .join(",");
  return [...route.orderedStopIds].sort().join(",") === ids;
}

function renderRoute(): string {
  const { trip, config, routing } = state;
  const route = trip.route;
  const store = config?.store;
  const ordered = route ? route.orderedStopIds.map((id) => stopById(id)).filter((s): s is Stop => Boolean(s)) : [];
  const delivered = trip.stops.filter((s) => s.status === "entregada");
  const start = route ? new Date(route.computedAt) : new Date();
  let elapsed = 0;
  const legByTo = new Map(route?.legs.map((l) => [l.toId, l]) ?? []);
  const back = legByTo.get("destination");
  const stale = !routing && route && !routeIsCurrent();

  const stopCards = ordered
    .map((stop, i) => {
      const leg = legByTo.get(stop.id);
      elapsed += leg?.durationSec ?? 0;
      const eta = new Date(start.getTime() + elapsed * 1000);
      const o = stop.order;
      return `
<article class="card" data-stop="${stop.id}">
  <div class="card-head">
    <div class="num">${i + 1}</div>
    <div class="card-title">
      <h3>${esc(o.customer_name || "Sin nombre")}</h3>
      <div class="leg">${leg ? `<b>${minutes(leg.durationSec)}</b> · ${km(leg.distanceM)} · llega ~<b>${clock(eta)}</b>` : ""}</div>
    </div>
    ${o.amount_to_collect > 0 ? `<span class="cobrar">${cop(o.amount_to_collect)}</span>` : ""}
    ${o.phone ? `<a class="btn wa-btn" href="${whatsappLink(o.phone)}" target="_blank" rel="noopener" title="WhatsApp" aria-label="Escribir por WhatsApp a ${esc(o.customer_name ?? "el cliente")}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 9.5c0 2.5 2.5 5 5 5l1-1.2-1.8-.9-.7.6c-.8-.4-1.6-1.2-2-2l.6-.7-.9-1.8z" fill="currentColor"/></svg></a>` : ""}
  </div>
  ${addressLine(o)}
  ${o.delivery_notes ? `<p class="notes">${esc(o.delivery_notes)}</p>` : ""}
  <div class="row">
    ${stop.location ? `<a class="btn btn-primary btn-sm" href="${navigateLink(stop.location)}" target="_blank" rel="noopener">Navegar</a>` : ""}
    ${stop.location ? `<a class="btn btn-ghost btn-sm" href="${wazeLink(stop.location)}" target="_blank" rel="noopener">Waze</a>` : ""}
    ${o.phone ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(o.phone)}">Llamar</a>` : ""}
    <button class="btn btn-dark btn-sm" data-action="delivered" data-id="${stop.id}">Entregado</button>
  </div>
</article>`;
    })
    .join("");

  const waypoints = ordered.map((s) => s.location).filter((p): p is LatLng => Boolean(p));

  return `
<header class="topbar">
  <button class="btn btn-ghost btn-sm" data-action="back">← Paradas</button>
  <h1>Ruta <span class="sub">${ordered.length} parada${ordered.length === 1 ? "" : "s"} · desde ${esc(trip.routeFrom ?? "la tienda")} · hasta ${esc(trip.routeTo ?? "la tienda")}</span></h1>
</header>
${routing ? `<div class="busybar">Calculando la ruta mas rapida con trafico actual…</div>` : ""}
<main class="main">
  ${stale ? `<p class="notice">Las paradas cambiaron desde el ultimo calculo. <button class="btn btn-sm btn-ghost" data-action="recalc">Recalcular</button></p>` : ""}
  ${
    route
      ? `<div class="summary">
          <div class="stat"><b>${minutes(route.totalDurationSec)}</b><span>en total</span></div>
          <div class="stat"><b>${km(route.totalDistanceM)}</b><span>recorrido</span></div>
          <div class="stat"><b>${clock(new Date(start.getTime() + route.totalDurationSec * 1000))}</b><span>en tienda</span></div>
        </div>`
      : ""
  }
  ${
    route
      ? `<section class="card share">
          <h3>Enlace para el domiciliario</h3>
          <button class="btn btn-primary btn-block" data-action="share" ${stale ? "disabled" : ""}>Copiar enlace de la ruta</button>
          <p class="small">${stale ? "Recalcula la ruta antes de copiar el enlace." : "Pegalo en WhatsApp o donde quieras. El enlace muestra las paradas en orden, con direccion, telefono y monto a cobrar. No necesita cuenta."}</p>
        </section>`
      : ""
  }
  <div class="map map-tall" id="route-map"></div>
  ${config && !config.mapsBrowserKey ? `<p class="map-hint">Configura GOOGLE_MAPS_BROWSER_KEY para ver el mapa. Los enlaces de navegacion funcionan igual.</p>` : ""}
  ${
    route && store
      ? `<div class="row row-stack">
          <a class="btn btn-primary" href="${fullRouteLink(trip.routeOrigin ?? store, waypoints, trip.routeDestination ?? store)}" target="_blank" rel="noopener">Abrir toda la ruta en Google Maps</a>
          <button class="btn btn-ghost" data-action="recalc-gps">Recalcular desde mi ubicacion</button>
        </div>`
      : ""
  }
  ${stopCards}
  ${back && route ? `<p class="notice notice-info">${(trip.routeTo ?? "la tienda") === "la tienda" ? "Regreso a la tienda" : `Llegada a ${esc(trip.routeTo ?? "")}`}: <b>${minutes(back.durationSec)}</b> · ${km(back.distanceM)}${route.trafficAware ? " · calculado con trafico en vivo" : ""}</p>` : ""}
  ${delivered.length ? `<p class="small">${delivered.length} entregada${delivered.length === 1 ? "" : "s"} en este viaje.</p>` : ""}
  ${!routing && ordered.length === 0 ? `<div class="empty"><h2>Todo entregado</h2><p>Vuelve a la tienda y empieza un nuevo viaje.</p><button class="btn btn-primary" data-action="new-trip">Nuevo viaje</button></div>` : ""}
</main>`;
}

// ---------- Pantalla: mis rutas ----------

function renderRoutes(): string {
  const trips = [...state.trips].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const cards = trips
    .map((t) => {
      const pending = t.stops.filter((s) => s.status !== "entregada").length;
      const active = t.id === state.trip.id;
      return `
<article class="card${active ? " is-active" : ""}">
  <div class="card-title">
    <h3>${esc(t.name)}${active ? ` <span class="chip">Abierta</span>` : ""}</h3>
    <div class="meta">${t.stops.length} parada${t.stops.length === 1 ? "" : "s"} · ${pending} pendiente${pending === 1 ? "" : "s"}</div>
  </div>
  <div class="row">
    <button class="btn btn-primary btn-sm" data-action="open-trip" data-id="${t.id}">Abrir</button>
    <button class="btn btn-ghost btn-sm" data-action="delete-trip" data-id="${t.id}">Eliminar</button>
  </div>
</article>`;
    })
    .join("");
  return `
<header class="topbar">
  <button class="btn btn-ghost btn-sm" data-action="back">← Viaje</button>
  <h1>Mis rutas</h1>
</header>
<main class="main">
  <button class="btn btn-primary btn-block" data-action="new-trip">+ Nueva ruta</button>
  ${cards}
</main>`;
}

// ---------- Render ----------

function render(): void {
  const { screen } = state;
  app.innerHTML =
    screen.name === "trip"
      ? renderTrip()
      : screen.name === "edit"
        ? renderEdit(screen.stopId)
        : screen.name === "place"
          ? renderPlace(screen.which)
          : screen.name === "routes"
            ? renderRoutes()
            : renderRoute();
  window.scrollTo({ top: screen.name === "trip" ? window.scrollY : 0 });
  void afterRender();
}

async function afterRender(): Promise<void> {
  const { screen, config, trip } = state;
  if (!config?.mapsBrowserKey) return;
  try {
    if (screen.name === "route") {
      const host = document.getElementById("route-map");
      if (!host) return;
      await routeMap.mount(host, config.mapsBrowserKey);
      const route = trip.route;
      const markers = (route ? route.orderedStopIds.map((id) => stopById(id)) : routableStops())
        .filter((s): s is Stop => Boolean(s?.location))
        .map((s) => ({ position: s.location!, label: s.order.customer_name ?? "" }));
      const fromMarker = trip.routeOrigin && !sameSpot(trip.routeOrigin, config.store) ? trip.routeOrigin : undefined;
      const toMarker = trip.routeDestination && !sameSpot(trip.routeDestination, config.store) ? trip.routeDestination : undefined;
      routeMap.draw(config.store, markers, route?.polyline ?? "", fromMarker, toMarker);
    } else if (screen.name === "edit") {
      const stop = stopById(screen.stopId);
      const host = document.getElementById("pin-map");
      if (!stop?.location || !host) return;
      await pinMap.mount(host, config.mapsBrowserKey, stop.location);
      pinMap.onMove = (p) => {
        stop.location = p;
        stop.precision = "manual";
        stop.error = undefined;
        if (stop.status !== "entregada") stop.status = "lista";
        // No se re-renderiza para no perder lo escrito en el formulario; se persiste al guardar.
      };
    }
  } catch (err) {
    toast((err as Error).message);
  }
}

// ---------- Acciones ----------

function go(screen: typeof state.screen): void {
  state.screen = screen;
  commit();
}

async function handlePhotos(files: File[]): Promise<void> {
  if (!files.length) return;
  setBusy(`Preparando ${files.length} foto${files.length === 1 ? "" : "s"}…`);
  let prepared;
  try {
    prepared = await Promise.all(files.map(prepareImage));
  } catch (err) {
    setBusy(null);
    toast((err as Error).message);
    return;
  }
  const stops: Stop[] = prepared.map((p) => ({
    id: uid(),
    createdAt: new Date().toISOString(),
    thumb: p.thumb,
    order: emptyOrder(),
    candidates: [],
    status: "leyendo",
  }));
  state.trip.stops.push(...stops);
  setBusy(`Leyendo ${stops.length} comanda${stops.length === 1 ? "" : "s"} con Claude…`);

  const toLocate: Stop[] = [];
  for (let i = 0; i < stops.length; i += OCR_BATCH) {
    const batchStops = stops.slice(i, i + OCR_BATCH);
    const images: OcrImage[] = prepared.slice(i, i + OCR_BATCH).map((p) => ({ data: p.data, mediaType: p.mediaType }));
    try {
      const res = await api.ocr(images);
      res.results.forEach((result, j) => {
        const stop = batchStops[j]!;
        if ("error" in result) {
          stop.status = "error";
          stop.error = result.error;
          return;
        }
        if (result.orders.length === 0) {
          stop.status = "error";
          stop.error = result.warnings[0] ?? "No se reconocio una comanda en la foto.";
          return;
        }
        result.orders.forEach((order, k) => {
          const target = k === 0 ? stop : { ...stop, id: uid(), candidates: [] };
          target.order = order;
          target.status = "ubicando";
          target.error = undefined;
          if (k > 0) state.trip.stops.push(target);
          toLocate.push(target);
        });
      });
    } catch (err) {
      for (const stop of batchStops) {
        stop.status = "error";
        stop.error = (err as Error).message;
      }
    }
    commit();
  }

  if (toLocate.length) {
    setBusy(`Ubicando ${toLocate.length} direccion${toLocate.length === 1 ? "" : "es"}…`);
    await Promise.all(toLocate.map(geocodeStop));
  }
  setBusy(null);
}

async function geocodeStop(stop: Stop): Promise<void> {
  const o = stop.order;
  if (!o.address_street && !o.place_name && !o.address_raw) {
    stop.status = "revisar";
    stop.error = "No se leyo una direccion. Escribela a mano.";
    return;
  }
  try {
    const res = await api.geocode({
      street: o.address_street,
      city: o.city,
      neighborhood: o.neighborhood,
      placeName: o.place_name,
      raw: o.address_raw,
    });
    stop.candidates = res.candidates;
    const best = res.candidates[0];
    if (best) {
      stop.location = best.location;
      stop.precision = best.precision;
      stop.error = undefined;
      const confident = best.precision === "exacta" && o.confidence >= 0.6 && Boolean(o.address_street);
      stop.status = confident ? "lista" : "revisar";
      if (!confident) stop.error = best.precision === "exacta" ? "Lectura con poca confianza. Confirma la direccion." : "Ubicacion aproximada. Confirma el pin en el mapa.";
    } else {
      stop.status = "revisar";
      stop.error = "No se encontro la direccion en el mapa. Corrigela o ubica el pin a mano.";
    }
  } catch (err) {
    stop.status = "revisar";
    stop.error = (err as Error).message;
  }
}

function readEditForm(form: HTMLFormElement, stop: Stop): void {
  const data = new FormData(form);
  const str = (k: string) => (String(data.get(k) ?? "").trim() || null);
  const o = stop.order;
  o.customer_name = str("customer_name");
  o.phone = str("phone")?.replace(/\D/g, "") || null;
  o.address_street = str("address_street");
  o.city = str("city");
  o.neighborhood = str("neighborhood");
  o.place_name = str("place_name");
  o.unit_details = str("unit_details");
  o.delivery_notes = str("delivery_notes");
  o.order_id = str("order_id");
  o.amount_to_collect = Math.max(0, Number(data.get("amount_to_collect")) || 0);
  if (!o.address_raw) o.address_raw = [o.address_street, o.place_name, o.unit_details].filter(Boolean).join(", ");
}

async function computeRoute(origin: LatLng, from: string): Promise<boolean> {
  const store = state.config?.store;
  const stops = routableStops();
  if (!store) {
    toast("La configuracion de la tienda no cargo. Recarga la pagina.");
    return false;
  }
  if (!stops.length) {
    toast("No hay paradas con ubicacion para enrutar.");
    return false;
  }
  state.routing = true;
  commit();
  try {
    const destination = state.trip.destination?.location ?? store;
    state.trip.route = await api.route({
      origin,
      destination,
      stops: stops.map((s) => ({ id: s.id, location: s.location! })),
    });
    state.trip.routeOrigin = origin;
    state.trip.routeDestination = destination;
    state.trip.routeFrom = from;
    state.trip.routeTo = state.trip.destination?.label ?? "la tienda";
    return true;
  } catch (err) {
    toast((err as Error).message, 7000);
    return false;
  } finally {
    state.routing = false;
    commit();
  }
}

async function recalcFromGps(): Promise<void> {
  setBusy("Buscando tu ubicacion…");
  try {
    const pos = await currentPosition();
    setBusy(null);
    await computeRoute(pos, "tu ubicacion");
  } catch (err) {
    setBusy(null);
    toast((err as Error).message);
  }
}

/** Copia texto al portapapeles. Usa el metodo viejo si el navegador no deja el nuevo. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

async function searchPlace(q: string): Promise<void> {
  placeDraft.query = q;
  setBusy("Buscando la direccion…");
  try {
    const res = await api.geocode({ street: null, city: null, neighborhood: null, placeName: null, raw: q, free: true });
    placeDraft.candidates = res.candidates;
    placeDraft.selected = res.candidates.length ? 0 : -1;
    placeDraft.gps = undefined;
    if (!res.candidates.length) toast("No encontre esa direccion. Escribela con la calle y el numero.", 6000);
  } catch (err) {
    toast((err as Error).message, 7000);
  } finally {
    setBusy(null);
  }
}

async function usePlaceGps(): Promise<void> {
  setBusy("Buscando tu ubicacion…");
  try {
    placeDraft.gps = await currentPosition();
    placeDraft.candidates = [];
    placeDraft.selected = -1;
  } catch (err) {
    toast((err as Error).message);
  } finally {
    setBusy(null);
  }
}

app.addEventListener("click", (event) => {
  const el = (event.target as Element).closest<HTMLElement>("[data-action]");
  if (!el || el.tagName === "INPUT") return;
  const action = el.dataset.action;
  const id = el.dataset.id ?? "";
  switch (action) {
    case "edit":
      go({ name: "edit", stopId: id });
      break;
    case "remove": {
      const stop = stopById(id);
      if (stop && confirm(`¿Quitar la parada de ${stop.order.customer_name ?? "este cliente"}?`)) {
        state.trip.stops = state.trip.stops.filter((s) => s.id !== id);
        commit();
      }
      break;
    }
    case "add-manual": {
      const stop: Stop = { id: uid(), createdAt: new Date().toISOString(), order: emptyOrder(), candidates: [], status: "revisar" };
      state.trip.stops.push(stop);
      go({ name: "edit", stopId: stop.id });
      break;
    }
    case "back":
      go({ name: "trip" });
      break;
    case "new-trip":
      createTrip();
      go({ name: "trip" });
      break;
    case "routes":
      go({ name: "routes" });
      break;
    case "open-trip":
      openTrip(id);
      go({ name: "trip" });
      break;
    case "delete-trip": {
      const trip = state.trips.find((t) => t.id === id);
      if (trip && confirm(`¿Eliminar "${trip.name}" y todas sus paradas? No se puede deshacer.`)) {
        deleteTrip(id);
        commit();
      }
      break;
    }
    case "share": {
      const store = state.config?.store;
      if (!store) return;
      const share = buildShare(state.trip, state.trip.route, store);
      if (!share) {
        toast("Calcula la ruta antes de copiar el enlace.");
        break;
      }
      toast("Creando enlace…", 2000);
      shareUrl(share)
        .then(copyText)
        .then((ok) => toast(ok ? "Enlace copiado. Pegalo en WhatsApp." : "No se pudo copiar el enlace.", 6000))
        .catch((err: Error) => toast(err.message, 6000));
    }
    case "route": {
      const store = state.config?.store;
      if (!store) return;
      go({ name: "route" });
      if (!routeIsCurrent()) void computeRoute(startPoint(), startLabel());
      break;
    }
    case "recalc":
      if (state.config) void computeRoute(startPoint(), startLabel());
      break;
    case "place":
      placeDraft.query = "";
      placeDraft.candidates = [];
      placeDraft.selected = -1;
      placeDraft.gps = undefined;
      go({ name: "place", which: el.dataset.which === "destination" ? "destination" : "origin" });
      break;
    case "place-search": {
      const form = el.closest<HTMLFormElement>("form");
      const q = String(new FormData(form ?? undefined).get("q") ?? "").trim();
      if (!q) {
        toast("Escribe una direccion.");
        break;
      }
      void searchPlace(q);
      break;
    }
    case "place-gps":
      void usePlaceGps();
      break;
    case "place-store": {
      const which = (state.screen as { which?: string }).which === "destination" ? "destination" : "origin";
      if (which === "origin") state.trip.origin = undefined;
      else state.trip.destination = undefined;
      state.trip.route = undefined;
      go({ name: "trip" });
      break;
    }
    case "reset-places":
      state.trip.origin = undefined;
      state.trip.destination = undefined;
      state.trip.route = undefined;
      commit();
      break;
    case "recalc-gps":
      void recalcFromGps();
      break;
    case "delivered": {
      const stop = stopById(id);
      if (!stop) return;
      stop.status = "entregada";
      stop.deliveredAt = new Date().toISOString();
      commit();
      // El domiciliario esta en esta parada: la siguiente ruta sale desde aqui.
      if (routableStops().length && stop.location) void computeRoute(stop.location, "tu ubicacion");
      break;
    }
    case "geocode": {
      const form = el.closest<HTMLFormElement>("form");
      const stop = stopById(form?.dataset.id ?? "");
      if (!form || !stop) return;
      readEditForm(form, stop);
      setBusy("Buscando la direccion…");
      void geocodeStop(stop).then(() => setBusy(null));
      break;
    }
  }
});

app.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.id === "trip-name") {
    // Sin repintar: el campo conserva el foco mientras se escribe.
    state.trip.name = input.value.trim() || state.trip.name;
    persist();
    return;
  }
  if (input.dataset.action === "photos") {
    const files = Array.from(input.files ?? []);
    input.value = "";
    void handlePhotos(files);
  } else if (input.name === "place-candidate") {
    placeDraft.selected = Number(input.value);
    placeDraft.gps = undefined;
    render();
  } else if (input.name === "candidate") {
    const form = input.closest<HTMLFormElement>("form");
    const stop = stopById(form?.dataset.id ?? "");
    const candidate = stop?.candidates[Number(input.value)];
    if (!stop || !candidate) return;
    stop.location = candidate.location;
    stop.precision = candidate.precision;
    stop.error = undefined;
    if (stop.status !== "entregada") stop.status = "lista";
    if (form) readEditForm(form, stop);
    commit();
  }
});

app.addEventListener("submit", (event) => {
  const form = event.target as HTMLFormElement;
  if (form.id === "place-form") {
    event.preventDefault();
    const typed = String(new FormData(form).get("q") ?? "").trim();
    // Enter con texto nuevo busca; con el resultado ya elegido, guarda.
    if (typed !== placeDraft.query) {
      if (typed) void searchPlace(typed);
      return;
    }
    const chosen = chosenPlace();
    const which = (state.screen as { which?: string }).which === "destination" ? "destination" : "origin";
    if (!chosen) return;
    if (which === "origin") state.trip.origin = chosen;
    else state.trip.destination = chosen;
    state.trip.route = undefined;
    go({ name: "trip" });
    return;
  }
  if (form.id !== "edit-form") return;
  event.preventDefault();
  const stop = stopById(form.dataset.id ?? "");
  if (!stop) return;
  readEditForm(form, stop);
  if (stop.status !== "entregada") {
    stop.status = stop.location ? "lista" : "revisar";
    if (stop.location) stop.error = undefined;
  }
  go({ name: "trip" });
});

// ---------- Arranque ----------

const linkId = linkIdFromPath(location.pathname);
void (linkId ? fetchLink(linkId) : readShared(location.hash)).then((shared) => {
if (linkId && !shared) {
  app.innerHTML = `<header class="topbar"><h1>Mega Enrutador</h1></header><main class="main"><div class="empty"><h2>Enlace vencido</h2><p>Este enlace ya no esta disponible. Pidele a quien te lo envio uno nuevo.</p></div></main>`;
} else if (shared) {
  // Vista del domiciliario: solo lectura, sin Google ni Claude, y sin tocar las rutas guardadas aqui.
  const key = sharedKey(linkId ?? location.hash);
  const done = new Set<number>(JSON.parse(localStorage.getItem(key) ?? "[]") as number[]);
  const paint = (): void => {
    app.innerHTML = renderDriver(shared, done);
  };
  app.addEventListener("click", (event) => {
    const el = (event.target as Element).closest<HTMLElement>("[data-action='driver-toggle']");
    if (!el) return;
    const i = Number(el.dataset.i);
    if (done.has(i)) done.delete(i);
    else done.add(i);
    localStorage.setItem(key, JSON.stringify([...done]));
    paint();
  });
  paint();
} else {
  subscribe(render);
  render();
}
});

api
  .config()
  .then((config) => {
    state.config = config;
    commit();
  })
  .catch((err: Error) => toast(`No se pudo cargar la configuracion: ${err.message}`, 8000));

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("/sw.js"));
}
