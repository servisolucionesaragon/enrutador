import { cop, esc, km, minutes, whatsappLink } from "./format";
import { fullRouteLink, navigateLink, wazeLink } from "./maps";
import type { SharedRoute } from "./share";

const WA_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 9.5c0 2.5 2.5 5 5 5l1-1.2-1.8-.9-.7.6c-.8-.4-1.6-1.2-2-2l.6-.7-.9-1.8z" fill="currentColor"/></svg>`;

/** Vista de solo lectura para el domiciliario. No llama a ninguna API de Google ni de Claude. */
export function renderDriver(route: SharedRoute, done: Set<number>): string {
  const pending = route.stops.filter((_, i) => !done.has(i)).length;
  const full = fullRouteLink(route.from, route.stops.map((s) => ({ lat: s.lat, lng: s.lng })), route.to);
  const cards = route.stops
    .map((s, i) => {
      const at = { lat: s.lat, lng: s.lng };
      const isDone = done.has(i);
      return `
<article class="card${isDone ? " is-done" : ""}">
  <div class="card-head">
    <div class="num">${i + 1}</div>
    <div class="card-title">
      <h3>${esc(s.n || "Sin nombre")}</h3>
    </div>
    ${s.amt > 0 ? `<span class="cobrar">${cop(s.amt)}</span>` : ""}
    ${s.p ? `<a class="btn wa-btn" href="${whatsappLink(s.p)}" target="_blank" rel="noopener" title="WhatsApp" aria-label="Escribir por WhatsApp a ${esc(s.n || "el cliente")}">${WA_ICON}</a>` : ""}
  </div>
  <p class="addr">${esc(s.a)}${s.u ? ` · ${esc(s.u)}` : ""}</p>
  ${s.c ? `<p class="small">${esc(s.c)}</p>` : ""}
  ${s.note ? `<p class="notes">${esc(s.note)}</p>` : ""}
  ${s.pay ? `<p class="small">Pago: ${esc(s.pay)}</p>` : ""}
  <div class="row">
    <a class="btn btn-primary btn-sm" href="${navigateLink(at)}" target="_blank" rel="noopener">Navegar</a>
    <a class="btn btn-ghost btn-sm" href="${wazeLink(at)}" target="_blank" rel="noopener">Waze</a>
    ${s.p ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(s.p)}">Llamar</a>` : ""}
    <button class="btn btn-dark btn-sm" data-action="driver-toggle" data-i="${i}">${isDone ? "Deshacer" : "Entregada"}</button>
  </div>
</article>`;
    })
    .join("");

  return `
<header class="topbar">
  <h1>${esc(route.name)}</h1>
</header>
<main class="main">
  <p class="small">Desde ${esc(route.from.label)} · hasta ${esc(route.to.label)}</p>
  <div class="summary">
    <div class="stat"><b>${pending}</b><span>pendientes</span></div>
    <div class="stat"><b>${minutes(route.durationSec)}</b><span>en total</span></div>
    <div class="stat"><b>${km(route.distanceM)}</b><span>recorrido</span></div>
  </div>
  <div class="row row-stack">
    <a class="btn btn-primary" href="${full}" target="_blank" rel="noopener">Abrir toda la ruta en Google Maps</a>
  </div>
  ${cards || `<div class="empty"><h2>Sin paradas</h2><p>Esta ruta ya no tiene paradas pendientes.</p></div>`}
</main>`;
}
