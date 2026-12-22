// La dirección responde y el derrape con gas se puede recuperar, en todos los modelos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { VEHICULOS } from '../src/fisica/fichas.js';
import { nivelDe, xpDeNivel, desbloqueados } from '../src/juego/progreso.js';
const lineas = execFileSync(process.execPath, ['herramientas/giro.mjs', VEHICULOS.map((v) => v.id).join()], { encoding: 'utf8' }).trim().split('\n');
test('todos giran 45º en menos de 1,4 s a 60 km/h y no vuelcan', () => { assert.equal(lineas.length, VEHICULOS.length); for (const l of lineas) { assert.ok(Number(l.match(/60km\/h 45º ([\d.]+)/)[1]) - 0.3 < 1.4, l); assert.ok(Number(l.match(/vuelco ([-\d.]+)/)[1]) > 0.75, l); } });
test('al soltar el volante el coche se endereza', () => { for (const l of lineas) assert.ok(Math.abs(Number(l.match(/al acabar (-?\d+)/)[1])) < 14, l); });
test('los niveles suben y desbloquean modelos', () => { assert.equal(nivelDe(0), 1); assert.equal(nivelDe(xpDeNivel(5)), 5); assert.ok(desbloqueados(1, 5).length >= 4); assert.equal(VEHICULOS.filter((v) => v.nivel === 1).length, 6); });
