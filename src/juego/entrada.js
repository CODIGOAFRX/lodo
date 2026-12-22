// Teclado, mando y controles táctiles reunidos en una sola lectura por fotograma.
import { limitar } from '../util.js';

const teclas = new Set(), pulsos = new Set();
const tactil = { giro: 0, gas: 0, freno: 0, turbo: 0 };
let giroTecla = 0, botones = [];

const JUEGO = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
let activo = false;
export const activarEntrada = (si) => { activo = si; teclas.clear(); pulsos.clear(); giroTecla = 0; Object.assign(tactil, { giro: 0, gas: 0, freno: 0, turbo: 0 }); };

addEventListener('keydown', (e) => { if (!activo || e.ctrlKey || e.metaKey) return; if (JUEGO.has(e.code)) e.preventDefault(); if (!e.repeat) { teclas.add(e.code); pulsos.add(e.code); } });
addEventListener('keyup', (e) => teclas.delete(e.code));
addEventListener('blur', () => teclas.clear());

export function montarTactil(raiz) {
  const v = raiz.querySelector('.volante'), b = v.querySelector('i'); let id = null;
  const mover = (e) => { const r = v.getBoundingClientRect(), k = limitar((e.clientX - r.left - r.width / 2) / (r.width * 0.36), -1, 1); tactil.giro = -k; b.style.setProperty('--x', `${k * 2.7}rem`); };
  v.addEventListener('pointerdown', (e) => { id = e.pointerId; v.setPointerCapture(id); mover(e); });
  v.addEventListener('pointermove', (e) => e.pointerId === id && mover(e));
  for (const t of ['pointerup', 'pointercancel']) v.addEventListener(t, () => { id = null; tactil.giro = 0; b.style.setProperty('--x', '0'); });
  for (const o of raiz.querySelectorAll('[data-t]')) {
    const k = o.dataset.t, f = (x) => { tactil[k] = x; o.classList.toggle('on', !!x); };
    o.addEventListener('pointerdown', (e) => { o.setPointerCapture(e.pointerId); f(1); });
    for (const t of ['pointerup', 'pointercancel']) o.addEventListener(t, () => f(0));
    o.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

const zona = (x, z = 0.13) => (Math.abs(x) < z ? 0 : (x - Math.sign(x) * z) / (1 - z));

/** Devuelve { gas, freno, giro, mano, turbo, cabeceo, atras, pulsado(nombre) }. */
export function leer(dt) {
  const T = (...c) => c.some((k) => teclas.has(k)), g = navigator.getGamepads?.().find?.((p) => p?.connected && p.mapping === 'standard');
  const izq = T('KeyA', 'ArrowLeft') ? 1 : 0, der = T('KeyD', 'ArrowRight') ? 1 : 0, obj = izq - der;
  // El giro con teclas es progresivo para poder dosificar.
  const v = (obj === 0 ? 10 : obj * giroTecla < 0 ? 12 : 6.5) * dt; giroTecla += limitar(obj - giroTecla, -v, v);
  const s = { gas: T('KeyW', 'ArrowUp') ? 1 : 0, freno: T('KeyS', 'ArrowDown') ? 1 : 0, giro: giroTecla, mano: T('Space') ? 1 : 0, turbo: T('ShiftLeft', 'ShiftRight'), atras: T('KeyQ'), cabeceo: 0 };
  s.cabeceo = s.freno - s.gas * 0.45; const p = new Set();
  if (g) {
    const b = g.buttons.map((x) => x.value), n = g.buttons.map((x) => x.pressed); s.gas = Math.max(s.gas, b[7]); s.freno = Math.max(s.freno, b[6]);
    const x = zona(g.axes[0]), cr = (n[14] ? 1 : 0) - (n[15] ? 1 : 0); if (x) s.giro = -Math.sign(x) * Math.abs(x) ** 1.5; else if (cr) s.giro = cr;
    const y = zona(g.axes[1]); if (y) s.cabeceo = y; s.mano ||= n[2] ? 1 : 0; s.turbo ||= n[0]; s.atras ||= n[4];
    for (const [i, k] of [[3, 'camara'], [1, 'reaparecer'], [9, 'pausa']]) if (n[i] && !botones[i]) p.add(k); botones = n;
  }
  if (tactil.giro) s.giro = Math.sign(tactil.giro) * Math.abs(tactil.giro) ** 1.3; s.gas = Math.max(s.gas, tactil.gas); s.freno = Math.max(s.freno, tactil.freno); s.turbo ||= !!tactil.turbo;
  if (s.turbo && s.gas < 0.2 && !s.freno) s.gas = 1;
  for (const [c, k] of [['KeyC', 'camara'], ['KeyR', 'reaparecer'], ['Escape', 'pausa'], ['KeyP', 'pausa']]) if (pulsos.has(c)) p.add(k); pulsos.clear();
  s.pulsado = (k) => p.has(k); s.mando = g; return s;
}

export function vibrar(g, fuerte, debil, ms) { g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: limitar(fuerte, 0, 1), weakMagnitude: limitar(debil, 0, 1) }).catch(() => {}); }
