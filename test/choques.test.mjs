// Cuándo explota un vehículo y cuándo no.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { circuitoPorId } from '../src/mundo/circuitos.js';
import { mundo } from '../herramientas/cache.mjs';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
await iniciarFisica();
const c = circuitoPorId('valle'), datos = { ...mundo(c), decorado: [], estructuras: [] };
datos.H = new Float32Array(datos.H.length).fill(10); datos.control = datos.control.slice().fill(0); for (let i = 1; i < datos.control.length; i += 4) datos.control[i] = 255; datos.aguas = [];
const TIPOS = ['moto250', 'quad400', 'coyote', 'lince', 'coloso', 'mamut', 'titan'];
/** Lanza un vehículo en llano. `antes` prepara la escena. Devuelve qué ha reventado. */
function escena(id, vel, { antes = () => {}, seg = 2.5, rivales = 0, gas = 1 } = {}) {
  const car = new Carrera(c, datos, { rivales, jugador: id }), v = car.vehiculos[car.jugador]; car.estado = 'carrera'; for (const o of car.vehiculos) if (o !== v) o.colocar(-300, -300 + o.id * 9, 0, 0);
  v.colocar(0, 0, 0, vel); antes(car, v); let roto = false; const otros = car.vehiculos.filter((o) => o !== v); let suyo = false;
  for (let i = 0; i < seg * 120; i++) { Object.assign(v.entrada, { gas, freno: 0, giro: 0, mano: 0, turbo: false, cabeceo: 0 }); for (const o of car.vehiculos) o.paso(1 / 120); car.mundo.paso(); roto ||= v.roto; suyo ||= otros.some((o) => o.roto); }
  const fin = v.rapidez; car.destruir(); return { roto, suyo, fin };
}
const arbol = (x, z) => (car) => { car.mundo.duros.add(car.mundo.rapier.createCollider(RAPIER.ColliderDesc.cylinder(6, 0.34).setTranslation(x, 14, z).setFriction(0.25)).handle); };
const altura = (y, giro) => (car, v) => { v.cuerpo.setTranslation({ x: 0, y: 10 + y, z: 0 }, true); if (giro) v.cuerpo.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); v.leer(); v.prev = null; };
test('caer sobre las ruedas no revienta, ni desde muy alto', () => { for (const id of TIPOS) for (const y of [4, 10, 18]) assert.equal(escena(id, 30, { antes: altura(y) }).roto, false, `${id} desde ${y} m`); });
test('caer boca abajo revienta', () => { for (const id of TIPOS) assert.equal(escena(id, 25, { antes: altura(6, true), gas: 0 }).roto, true, id); });
test('estamparse de frente a tope contra un árbol revienta; despacio, no', () => { for (const id of TIPOS) { assert.equal(escena(id, 36, { antes: arbol(0, 22) }).roto, true, id); assert.equal(escena(id, 9, { antes: arbol(0, 12), gas: 0 }).roto, false, id + ' despacio'); } });
test('rozar un árbol a tope no revienta', () => { for (const id of TIPOS) { const car = new Carrera(c, datos, { rivales: 0, jugador: id }), a = Math.max(...car.vehiculos[0].f.cajas.map((q) => q[0] + q[3])); car.destruir(); for (const s of [a * 0.12, a * 0.35]) for (const l of [1, -1]) { const r = escena(id, 36, { antes: arbol(l * (a + 0.34 - s), 22) }); assert.equal(r.roto, false, `${id} ${s}`); assert.ok(r.fin > 14, `${id} se queda clavado al rozar (${r.fin.toFixed(0)} m/s)`); } } });
test('entre coches: al parado se le revienta solo si llegas a tope', () => {
  for (const id of ['lince', 'coloso', 'mamut', 'titan']) {
    const poner = (d) => (car) => { const o = car.vehiculos.find((q, k) => k !== car.jugador); o.colocar(0, d, 0, 0); };
    const a = escena(id, 38, { rivales: 1, antes: poner(24) }), b = escena(id, 15, { rivales: 1, antes: poner(12), gas: 0 });
    assert.equal(a.roto, false, id); assert.equal(a.suyo, true, id + ' a tope'); assert.equal(b.roto || b.suyo, false, id + ' despacio');
  }
});
test('el nitro se corta al calentarse, pero no revienta', () => { const car = new Carrera(c, datos, { rivales: 0, jugador: 'lince' }), v = car.vehiculos[0]; v.colocar(0, -300, 0, 20); let corte = false; for (let i = 0; i < 120 * 9; i++) { Object.assign(v.entrada, { gas: 1, freno: 0, giro: 0.4, turbo: true }); v.paso(1 / 120); car.mundo.paso(); corte ||= v.enfriando; } assert.ok(corte); assert.equal(v.roto, false); car.destruir(); });
