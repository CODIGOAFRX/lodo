// Coger un atajo no recoloca a nadie, y volver a la carrera tarda siempre lo mismo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cortar } from '../herramientas/atajos.mjs';
import { circuitoPorId } from '../src/mundo/circuitos.js';
import { mundo } from '../herramientas/cache.mjs';
import { Carrera } from '../src/juego/carrera.js';
for (const id of ['canon', 'playa', 'valle']) test(`${id}: cortar hacia un atajo no te devuelve atrás`, () => { const r = cortar(id, false, 'coloso', [[0, 30], [100, 150]]); assert.equal(r.injustas, 0, 'recolocado sin haberse caído'); assert.ok(!r.haciaAtras, 'pierde progreso al volver'); });
test('explotar, caer al vacío y caer al mar tardan lo mismo, también a cámara lenta', () => {
  const espera = (id, ritmo, provocar) => {
    const c = circuitoPorId(id), car = new Carrera(c, mundo(c), { rivales: 0, jugador: 'coloso' }), v = car.vehiculos[0]; car.estado = 'carrera'; car.ritmo = ritmo; for (let i = 0; i < 60; i++) car.paso(); car.sucesos.length = 0; provocar(car, v);
    let t0 = null; for (let i = 0; i < 120 * 12; i++) { car.paso(); for (const e of car.sucesos.splice(0)) { if (['explota', 'cae', 'agua'].includes(e.tipo)) t0 ??= i; if (e.tipo === 'reaparece') { car.destruir(); return (i - t0) / 120 / ritmo; } } } throw new Error('no vuelve');
  };
  const p = (car, v, i, d, y) => { const c = car.caminos.principal; Object.assign(car.seguimiento[0], { i, total: i }); v.cuerpo.setTranslation({ x: c.x[i] + c.tz[i] * d, y: c.y[i] + y, z: c.z[i] - c.tx[i] * d }, true); v.leer(); v.prev = null; };
  const l = [espera('canon', 1, (car, v) => { v.roto = true; }), espera('canon', 0.4, (car, v) => { v.roto = true; }), espera('canon', 0.6, (car, v) => p(car, v, Math.round(car.caminos.principal.metros(4.6) / car.caminos.principal.paso), -26, 1)), espera('playa', 1, (car, v) => p(car, v, 40, -60, 1))];
  for (const t of l) assert.ok(t > 1.2 && t < 1.7, `tarda ${l.map((x) => x.toFixed(2)).join(' / ')} s`);
});
