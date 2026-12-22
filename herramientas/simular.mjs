// Simula una carrera sin gráficos: node herramientas/simular.mjs <circuito> [segundos] [vehículo único]
import { circuitoPorId } from '../src/mundo/circuitos.js';
import { mundo } from './cache.mjs';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
const [id = 'canon', seg = '150', solo] = process.argv.slice(2), c = circuitoPorId(id);
await iniciarFisica();
const m = mundo(c), t0 = performance.now(), car = new Carrera(c, m, { rivales: solo ? 1 : 10, dificultad: 'normal', jugador: solo, lluvia: !!process.env.LLUVIA });
if (solo) car.auto = true;
const est = car.vehiculos.map(() => ({ vmax: 0, vuelo: 0, vuelos: 0, dist: 0, t: 0, muertes: {}, reap: [], vueltas: [], ater: 0 }));
const M = car.caminos.principal.n;
for (let i = 0; i < Number(seg) * 120; i++) {
  car.paso();
  if (process.env.TRAZA && i % 30 === 0) { const [a, b] = process.env.TRAZA.split('-').map(Number), v = car.vehiculos[car.vehiculos.length - 1], g = car.seguimiento[v.id], t = car.tiempo; if (t > a && t < b) console.log(t.toFixed(2), 's', (g.total / M).toFixed(4), 'd', g.d.toFixed(1), 'v', v.vel.toFixed(1), 'lat', v.lat.toFixed(1), 'aire', v.enAire.toFixed(2), 'incl', v.lx[1].toFixed(2), 'cab', v.lz[1].toFixed(2), 'giro', v.entrada.giro.toFixed(2), 'gas', v.entrada.gas.toFixed(2), 'fr', v.entrada.freno.toFixed(2), 'm', v.marcha, 'rpm', v.rpm.toFixed(0), 'imp', v.impacto.toFixed(1), v.roto ? 'ROTO' : ''); }
  for (const s of car.sucesos.splice(0)) {
    const e = est[s.id], v = car.vehiculos[s.id], pos = s.id >= 0 && ((((car.seguimiento[s.id].total % M) + M) % M) / M).toFixed(3) + (car.seguimiento[s.id].camino !== car.caminos.principal ? 'A' : '');
    if (s.tipo === 'explota') (e.muertes[s.boca ? 'boca' : s.lava ? 'lava' : 'golpe'] ??= []).push(pos);
    if (s.tipo === 'explota' && process.env.CHOQUES) { const c = v.com, o = m.decorado.filter((q) => q.radio && Math.hypot(q.x - c[0], q.z - c[2]) < 5).map((q) => q.tipo + ' ' + q.radio.toFixed(1)), w = car.vehiculos.filter((q) => q !== v && Math.hypot(q.com[0] - c[0], q.com[2] - c[2]) < 6).map((q) => q.f.id); console.log('choque', v.f.id, pos, 'd', car.seguimiento[s.id].d.toFixed(1), 'aire', v.tAire.toFixed(2), 'v', v.rapidez.toFixed(0), 'ater', v.aterrizaje.toFixed(1), o.join(','), '| cerca', w.join(',')); }
    if (s.tipo === 'reaparece') e.reap.push(pos);
    if ((s.tipo === 'cae' || s.tipo === 'explota') && process.env.DONDE) { const c = v.com, p = car.caminos.principal, q = car.seguimiento[s.id], cam = q.camino, S = q.i * cam.paso; let k = 0; while (k < cam.control.length - 2 && cam.control[k + 1] < S) k++; const al = car.caminos.alternos.map((a) => { const j = a.cercanoGlobal(c[0], c[2]); return `${j}/${a.n} ${(Math.hypot(c[0] - a.x[j], c[2] - a.z[j]) - a.ancho[j]).toFixed(0)}`; }); console.log(s.tipo, v.f.id, cam === p ? 'P' : 'A' + car.caminos.alternos.indexOf(cam), 'ctl', (k + (S - cam.control[k]) / (cam.control[k + 1] - cam.control[k])).toFixed(2), 'exc', q.exceso.toFixed(0), 'd', q.d.toFixed(0), 'dy', (c[1] - cam.y[q.i]).toFixed(0), 'v', v.rapidez.toFixed(0), 'plan', car.pilotos[s.id].ruta, 'alt', al.join(' | ')); }
    if (s.tipo === 'cae') (e.muertes.cae ??= []).push(pos + '/' + (car.caminos.alternos.indexOf(car.seguimiento[s.id].camino)));
    if (s.tipo === 'vuelta') e.vueltas.push(s.tiempo.toFixed(1));
  }
  if (i % 60 === 0) car.vehiculos.forEach((v, k) => { const q = car.caminos.alternos.indexOf(car.seguimiento[k].camino); if (q >= 0) (est[k].rutas ??= new Set()).add(q); });
  car.vehiculos.forEach((v, k) => { const e = est[k]; e.vmax = Math.max(e.vmax, v.vel); if (v.ultimoVuelo > 0) { if (v.ultimoVuelo > 0.5) e.vuelos++; e.vuelo = Math.max(e.vuelo, v.ultimoVuelo); v.ultimoVuelo = 0; } e.ater = Math.max(e.ater, v.aterrizaje); v.aterrizaje = 0; });
}
const ms = performance.now() - t0;
console.log(id, `${seg}s simulados en ${(ms / 1000).toFixed(1)}s (${(ms / Number(seg) / 120).toFixed(3)} ms/paso)`);
for (const k of car.orden) { const v = car.vehiculos[k], e = est[k]; console.log(v.f.id.padEnd(7), 'total', (car.seguimiento[k].total / M).toFixed(2), 'media', ((car.seguimiento[k].total + 60) * car.caminos.principal.paso / Math.max(1, car.tiempo) * 3.6).toFixed(0), 'vmax', (e.vmax * 3.6).toFixed(0), 'vuelo', e.vuelo.toFixed(2), 'n', e.vuelos, 'ater', e.ater.toFixed(1), 'vueltas', e.vueltas.join(' '), JSON.stringify(e.muertes), 'rutas', [...(e.rutas ?? [])].join(','), 'reap', e.reap.join(' ')); }
