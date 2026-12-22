// La moto gira por el manillar, no por la inclinación del suelo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medir } from '../herramientas/moto.mjs';
for (const m of ['moto125', 'motoraid']) test(`${m}: obedece al manillar en terreno ondulado`, () => {
  const r = medir(m, ['jungla'], 330);
  assert.ok(r.solo90 < 2, `se desvía sola: ${r.sola}`);
  assert.ok(r.giraMin > r.giraMed * 0.8, `gira distinto según el bache: ${r.gira}`); assert.ok(r.giraMed > 60, `gira poco: ${r.gira}`);
});
