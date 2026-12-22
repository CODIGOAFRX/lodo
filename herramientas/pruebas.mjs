// Pruebas sin navegador: mundo, física y una carrera completa simulada. Cada circuito tiene su archivo para correr en paralelo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUITOS } from '../src/mundo/circuitos.js';
import { VEHICULOS } from '../src/fisica/fichas.js';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
import { mundo } from './cache.mjs';

export async function probar(id) {
  await iniciarFisica(); const c = CIRCUITOS.find((x) => x.id === id), m = mundo(c);
  test(`${c.id}: el terreno es válido y la pista está despejada`, () => {
    assert.ok(m.H.every(Number.isFinite)); const car = new Carrera(c, m, { rivales: 1 }), p = car.caminos.principal;
    const todos = [p, ...car.caminos.alternos].flatMap((k) => k.elementos), hay = (q) => todos.filter((e) => e.tipo === q).length; assert.ok(hay('salto') >= 6, 'saltos de tierra'); assert.ok(hay('rampa') >= 4, 'rampas construidas'); assert.ok(hay('puente') >= 1, 'puente'); if (c.id !== 'playa') assert.ok(hay('precipicio') >= 3, 'precipicios'); assert.equal(car.caminos.alternos.length, 3, 'tres rutas alternativas');
    for (const o of m.decorado) if (o.radio && !['neumaticos', 'valla', 'roca', 'pino', 'pino2', 'tronco', 'cactus', 'palmera', 'palmera2', 'selva', 'selva2'].includes(o.tipo)) { const i = p.cercanoGlobal(o.x, o.z); assert.ok(Math.hypot(o.x - p.x[i], o.z - p.z[i]) > p.ancho[i] + o.radio * 0.5, `${o.tipo} dentro de la pista`); }
    for (let i = 0; i < p.n; i += 7) { if (p.enPuente(i * p.paso)) assert.ok(Math.abs(car.mundo.piso(p.x[i], p.z[i], p.y[i] + 1) - p.y[i]) < 1.5, 'el puente está en su sitio'); else assert.ok(Math.abs(car.mundo.altura(p.x[i], p.z[i]) - p.y[i]) < 9, 'la pista sigue su perfil'); } // Sin escalones en ningún camino, salvo los saltos y las gargantas.
    for (const cam of [p, ...car.caminos.alternos]) for (let i = 3; i < cam.n - 3; i++) { const s = i * cam.paso; if (cam.elementos.some((e) => ['salto', 'puente', 'baches'].includes(e.tipo) && s > e.s0 - 3 && s < e.fin + 3)) continue; const h = (j) => car.mundo.altura(cam.x[j], cam.z[j]); assert.ok(Math.abs(h(i + 1) - h(i)) < 0.75, `escalón de ${(h(i + 1) - h(i)).toFixed(1)} m en ${cam.nombre ?? 'principal'} ${s.toFixed(0)} m`); } car.destruir();
  });
  test(`${c.id}: un vehículo parado se queda quieto y apoyado`, () => {
    for (const v of VEHICULOS) { const car = new Carrera(c, m, { rivales: 0, jugador: v.id }); for (let i = 0; i < 300; i++) car.paso(); const o = car.vehiculos[0]; assert.ok(o.rapidez < 0.6, `${v.id} se mueve a ${o.rapidez}`); assert.ok(o.ly[1] > 0.9, `${v.id} volcado`); assert.ok(o.ruedas.every((r) => r.toca), `${v.id} sin apoyo`); car.destruir(); }
  });
  test(`${c.id}: la carrera avanza, salta y termina con clasificación`, () => {
    const car = new Carrera(c, m, { rivales: 8, jugador: 'coloso', vueltas: 1, semilla: 5 }); car.auto = true; let vuelo = 0, meta = 0, i = 0; const rutas = new Set();
    for (; i < 175 * 120 && car.corredores[car.jugador].final === null; i++) { car.paso(); for (const v of car.vehiculos) { vuelo = Math.max(vuelo, v.tAire); if (i % 30 === 0) rutas.add(car.caminos.alternos.indexOf(car.seguimiento[v.id].camino)); } for (const s of car.sucesos.splice(0)) if (s.tipo === 'meta') meta++; }
    for (const v of car.vehiculos) assert.ok(v.p.every(Number.isFinite), 'posición válida');
    assert.ok(vuelo > 1.1, `vuelo ${vuelo}`); assert.ok(rutas.size >= 3, `los rivales solo usan ${rutas.size} rutas`); assert.ok(meta >= 1, 'alguien llega a meta'); assert.notEqual(car.corredores[car.jugador].final, null, 'el jugador termina');
    const lejos = car.vehiculos.filter((v) => car.seguimiento[v.id].total > car.caminos.principal.n * 0.6).length; assert.ok(lejos >= 7, `solo ${lejos} siguen en carrera`); assert.deepEqual([...car.orden].sort((a, b) => a - b), car.vehiculos.map((v) => v.id)); car.destruir();
  });
}
