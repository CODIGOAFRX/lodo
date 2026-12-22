// Experiencia y niveles del piloto. Se guarda con el resto de preferencias.
import { MODELOS } from '../fisica/fichas.js';

/** Experiencia total necesaria para alcanzar un nivel. */
export const xpDeNivel = (n) => Math.round(260 * (n - 1) + 95 * (n - 1) * (n - 1));
export function nivelDe(xp) { let n = 1; while (xp >= xpDeNivel(n + 1) && n < 30) n++; return n; }
export const tramo = (xp) => { const n = nivelDe(xp), a = xpDeNivel(n), b = xpDeNivel(n + 1); return { nivel: n, dentro: xp - a, falta: b - a, k: (xp - a) / (b - a) }; };
export const desbloqueados = (a, b) => MODELOS.filter((m) => m.nivel > a && m.nivel <= b);

/** Puntos de una carrera, desglosados para enseñarlos en el resultado. */
export function puntos({ puesto, total, vueltas, dificultad, vuelo, derrape, rutas, limpia, record }) {
  const m = { facil: 0.8, normal: 1, dificil: 1.35 }[dificultad] ?? 1, l = [];
  l.push([`Puesto ${puesto}.º de ${total}`, Math.round((60 + 340 * ((total - puesto) / Math.max(1, total - 1))) * m * Math.min(1, vueltas / 2))]);
  if (vuelo > 1) l.push([`${vuelo.toFixed(0)} s en el aire`, Math.min(160, Math.round(vuelo * 4))]);
  if (derrape > 1) l.push([`${derrape.toFixed(0)} s derrapando`, Math.min(140, Math.round(derrape * 5))]);
  if (rutas > 0) l.push([rutas === 1 ? 'Una ruta alternativa' : `${rutas} rutas alternativas`, rutas * 25]);
  if (limpia) l.push(['Sin romper el vehículo', 60]);
  if (record) l.push(['Récord de vuelta', 80]);
  return l;
}
