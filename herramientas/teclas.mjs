// Jugador simulado con teclado (todo o nada): node herramientas/teclas.mjs <circuito> <vehículo> [segundos]
import { circuitoPorId } from '../src/mundo/circuitos.js';
import { mundo } from './cache.mjs';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
import { trazada, velocidades } from '../src/ia/linea.js';
import { limitar } from '../src/util.js';
const [id = 'canon', veh = 'coloso', seg = '125'] = process.argv.slice(2); await iniciarFisica();
const c = circuitoPorId(id), car = new Carrera(c, mundo(c), { rivales: 1, jugador: veh, dificultad: 'facil' }), j = car.jugador, v = car.vehiculos[j], p = car.caminos.principal, vel = velocidades(p, v.f, car.mundo), lin = trazada(p);
let g = 0, obj = 0, m = {}, lat = 0, n = 0, vueltas = [], fuera = 0;
for (let i = 0; i < seg * 60; i++) {
  const s = car.seguimiento[j], q = p.idx(s.i + Math.round(8 + v.rapidez * 0.55)), dx = p.x[q] + p.tz[q] * lin.d[q] - v.com[0], dz = p.z[q] - p.tx[q] * lin.d[q] - v.com[2], a = Math.atan2(dx * v.lz[2] - dz * v.lz[0], dx * v.lz[0] + dz * v.lz[2]);
  if (i % 7 === 0) obj = Math.abs(a) < 0.045 ? 0 : Math.sign(a); // reacciona cada 117 ms
  const r = (obj === 0 ? 10 : obj * g < 0 ? 12 : 6.5) / 60; g += limitar(obj - g, -r, r);
  const d = vel[s.i] * 0.95 - v.vel; Object.assign(v.entrada, { giro: g, gas: d > 0 ? 1 : 0, freno: d < -3 ? 1 : 0, turbo: false, mano: 0, cabeceo: 0 });
  car.paso(); car.paso(); if (process.env.VER && i % 20 === 0) console.log((i / 60).toFixed(1), 'v', v.vel.toFixed(1), 'obj', (vel[s.i] * 0.95).toFixed(0), 'g', g.toFixed(2), 'incl', v.lx[1].toFixed(2), 'lat', v.lat.toFixed(1), 'rpm', v.rpm.toFixed(0), 'm', v.marcha, 'cab', v.lz[1].toFixed(2), 'air', v.tAire.toFixed(2), 'sx', v.ruedas[1].sx.toFixed(2), 'N', v.ruedas.map((r) => (r.N | 0)).join('/'), 'd', s.d.toFixed(1)); lat += Math.abs(v.lat); n++; if (s.exceso > 0) fuera++;
  for (const e of car.sucesos.splice(0)) if (e.id === j) { if (e.tipo === 'vuelta') vueltas.push(e.tiempo.toFixed(1)); else m[e.tipo] = (m[e.tipo] ?? 0) + 1; }
}
if (process.env.VER) {} 
console.log(id.padEnd(8), veh.padEnd(7), 'vuelta', vueltas.join(' ') || '-', 'avance', (car.seguimiento[j].total / p.n).toFixed(2), 'fuera', (100 * fuera / n).toFixed(1) + '%', 'deriva', (lat / n).toFixed(2), JSON.stringify(m));
