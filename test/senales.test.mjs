// Pantallas y carriles de aceleración: bien puestos y con efecto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUITOS } from '../src/mundo/circuitos.js';
import { mundo } from '../herramientas/cache.mjs';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
import { asentar, DIBUJOS, pantallas } from '../src/mundo/senales.js';
await iniciarFisica();
for (const c of CIRCUITOS) test(`${c.id}: las pantallas guían y los carriles aceleran`, () => {
  const car = new Carrera(c, mundo(c), { rivales: 0, jugador: 'coloso' }), v = car.vehiculos[0], k = car.caminos, l = pantallas(k); car.estado = 'carrera';
  assert.equal(l.filter((p) => p.tipo === 'portico').length, k.alternos.length, 'un pórtico por desvío'); assert.ok(l.length >= 20); assert.ok(l.every((p) => DIBUJOS.includes(p.dibujo)));
  for (const p of l) if (p.tipo === 'lateral') { const q = asentar(p, (x, z) => car.mundo.altura(x, z)); if (q) assert.ok(Math.hypot(q.x - p.cam.x[p.i], q.z - p.cam.z[p.i]) > p.cam.ancho[p.i] + 2, 'fuera de la pista'); }
  // La flecha apunta hacia donde gira la pista.
  for (const p of l) if (/izquierda|derecha/.test(p.dibujo)) { let k2 = 0; for (let j = 0; j < 75; j++) { const q = p.cam.k[p.cam.idx(p.i + j)]; if (Math.abs(q) > Math.abs(k2)) k2 = q; } assert.equal(/izquierda/.test(p.dibujo), k2 > 0, `${p.dibujo} en ${p.i}`); }
  const r = car.mundo.carriles; assert.ok(r.length >= 4);
  const correr = (d) => { const q = r.find((x) => x.cam === k.principal), p = k.principal, i = p.idx(q.i - 12), dd = q.d + d; v.colocar(p.x[i] + p.tz[i] * dd, p.z[i] - p.tx[i] * dd, Math.atan2(p.tx[i], p.tz[i]), 20); Object.assign(car.seguimiento[0], { camino: p, i, total: i, vuelve: 0 }); for (let n = 0; n < 240; n++) { Object.assign(v.entrada, { gas: 1, freno: 0, giro: 0, turbo: false, mano: 0 }); car.paso(); } return [v.vel, v.temp]; };
  const [con, calor] = correr(0), [sin] = correr(-Math.sign(r[0].d || 1) * 7); assert.ok(con > sin + 4, `con carril ${con.toFixed(1)}, sin ${sin.toFixed(1)}`); assert.equal(calor, 0, 'no calienta el nitro'); car.destruir();
});
