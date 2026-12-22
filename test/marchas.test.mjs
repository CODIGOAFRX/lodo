// La caja de cambios no puede subir y bajar sin parar: cada cambio corta la fuerza y el vehículo se queda clavado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { circuitoPorId } from '../src/mundo/circuitos.js';
import { mundo } from '../herramientas/cache.mjs';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
import { VEHICULOS } from '../src/fisica/fichas.js';
await iniciarFisica();
test('todos aceleran moviendo el volante, sin cambios de marcha de más', () => {
  const c = circuitoPorId('canon'), datos = mundo(c);
  for (const { id } of VEHICULOS) {
    const car = new Carrera(c, datos, { rivales: 0, jugador: id }), v = car.vehiculos[car.jugador]; let cambios = 0, antes = 0, tope = 0, pie = 0;
    for (let i = 0; i < 120 * 9; i++) {
      const t = i / 120; Object.assign(v.entrada, { gas: 1, freno: 0, giro: Math.sin(t * 7) * 0.8, turbo: false, mano: 0, cabeceo: 0 });
      car.paso(); if (v.marcha !== antes) { cambios++; antes = v.marcha; } tope = Math.max(tope, v.vel); pie = Math.max(pie, v.lz[1]);
    }
    car.destruir();
    assert.ok(cambios <= 10, `${id}: ${cambios} cambios`); assert.ok(tope > 12, `${id}: solo ${(tope * 3.6).toFixed(0)} km/h`);
    assert.ok(pie < 0.8, `${id}: se pone de pie (${pie.toFixed(2)})`);
  }
});
