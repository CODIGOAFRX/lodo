// Pinta los datos de carrera tocando el DOM solo cuando cambian.
import { limitar } from '../util.js';
const $ = (s, r = document) => r.querySelector(s);
export const reloj = (t) => { if (!Number.isFinite(t)) return 'Sin tiempo'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${(Math.floor(s * 10) / 10).toFixed(1)}`; };

/** Trazado del circuito normalizado para un SVG de 200 unidades. */
export function trazos({ principal: p, alternos }) {
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < p.n; i += 8) { a = Math.min(a, p.x[i]); b = Math.max(b, p.x[i]); c = Math.min(c, p.z[i]); d = Math.max(d, p.z[i]); }
  const k = 184 / Math.max(b - a, d - c), mx = (a + b) / 2, mz = (c + d) / 2, P = (x, z) => [-(x - mx) * k, -(z - mz) * k]; // visto desde arriba, con el norte hacia +z
  const ruta = (q, fin) => { let s = ''; for (let i = 0; i < q.n; i += 8) { const [x, y] = P(q.x[i], q.z[i]); s += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; } return s + fin; };
  return { principal: ruta(p, 'Z'), alterna: alternos.map((q) => ruta(q, '')).join(''), punto: P, salida: P(p.x[0], p.z[0]) };
}

export class Hud {
  constructor() {
    const h = (this.h = $('#hud')); this.e = { puesto: $('.puesto b', h), de: $('.puesto span', h), vuelta: $('.vuelta', h), actual: $('.actual', h), mejor: $('.mejor', h), kmh: $('.kmh', h), marcha: $('.marcha', h), turbo: $('.turbo', h), barra: $('.turbo i', h), aviso: $('.aviso', h), cuenta: $('.cuenta', h), cerca: $('.cerca', h), nitro: $('.nitro span', h), guia: $('.guia', h), g: $('.mapa g', h) }; this.v = {}; this.finAviso = 0;
  }
  #t(k, x) { if (this.v[k] !== x) { this.v[k] = x; this.e[k].textContent = x; } }
  preparar(c) {
    this.c = c; const t = (this.tr = trazos(c.caminos)), m = $('.mapa', this.h); $('.borde', m).setAttribute('d', t.principal); $('.traza', m).setAttribute('d', t.principal); $('.alterna', m).setAttribute('d', t.alterna);
    this.e.g.replaceChildren(...c.corredores.map((k) => { const o = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); o.setAttribute('r', k.jugador ? 8 : 5.5); if (k.jugador) o.classList.add('yo'); return o; })); this.v = {}; this.#t('de', `de ${c.corredores.length}`); this.aviso(''); this.e.cuenta.textContent = ''; this.n = 0;
  }
  /** Controles de la partida: se ven en la salida y se apartan al arrancar. */
  guia(filas) { const g = this.e.guia; g.hidden = !filas; if (!filas) return; g.classList.remove('fuera'); g.replaceChildren(...filas.map(([t, ks, clave]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = t; b.append(...ks.map((k) => Object.assign(document.createElement('kbd'), { textContent: k }))); d.append(b, a); if (clave) d.className = 'clave'; return d; })); }
  ocultarGuia() { this.e.guia.classList.add('fuera'); }
  aviso(t, s = 2) { this.e.aviso.textContent = t; this.finAviso = performance.now() + s * 1000; this.prio = s; }
  cuenta(n) { const o = this.e.cuenta; o.textContent = n || 'YA'; o.classList.remove('va'); void o.offsetWidth; o.classList.add('va'); if (matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(() => { if (o.textContent === String(n || 'YA')) o.textContent = ''; }, 900); }
  actualizar() {
    const c = this.c, j = c.jugador, v = c.vehiculos[j], k = c.corredores[j]; if (this.finAviso && performance.now() > this.finAviso) { this.finAviso = 0; this.e.aviso.textContent = ''; }
    const kmh = Math.round(Math.abs(v.vel) * 3.6); this.#t('kmh', kmh); const an = Math.round(limitar(58 + kmh * 0.5, 58, 140)); if (an !== this.an) { this.an = an; this.e.kmh.style.setProperty('--ancho', `${an}%`); }
    this.#t('marcha', v.vel < -0.8 ? 'Atrás' : `${v.marcha + 1}ª`); const te = Math.round(v.temp * 100); if (te !== this.te) { this.te = te; this.e.barra.style.transform = `scaleX(${limitar(v.temp, 0, 1)})`; this.e.turbo.dataset.nivel = v.enfriando || v.temp > 0.82 ? 'peligro' : v.temp > 0.45 ? 'alto' : 'bien'; this.e.turbo.setAttribute('aria-valuenow', te); this.#t('nitro', v.enfriando ? 'Enfriando' : v.temp > 0.82 ? '¡Suéltalo!' : v.turboActivo ? 'A tope' : v.temp > 0.45 ? 'Caliente' : ''); }
    this.#t('puesto', k.posicion); this.#t('vuelta', `Vuelta ${Math.min(k.vuelta, c.vueltas)} de ${c.vueltas}`); this.#t('actual', reloj(k.tVuelta)); this.#t('mejor', Number.isFinite(k.mejor) ? `Mejor ${reloj(k.mejor)}` : '');
    if (this.n++ % 12) return;
    c.vehiculos.forEach((o, i) => { const [x, y] = this.tr.punto(o.com[0], o.com[2]), q = this.e.g.children[i]; q.setAttribute('cx', x.toFixed(1)); q.setAttribute('cy', y.toFixed(1)); });
    const p = k.posicion - 1, ini = limitar(p - 1, 0, Math.max(0, c.orden.length - 3)), filas = c.orden.slice(ini, ini + 3).map((id, q) => `${ini + q + 1}|${c.corredores[id].nombre}|${id === j ? 1 : 0}`), cl = filas.join(); if (cl !== this.v.cl) { this.v.cl = cl; this.e.cerca.replaceChildren(...filas.map((f) => { const [a, b, y] = f.split('|'), li = document.createElement('li'); li.append(Object.assign(document.createElement('span'), { textContent: a }), Object.assign(document.createElement('span'), { textContent: b })); if (y === '1') li.className = 'yo'; return li; })); }
  }
}
