// Guarda en disco los mundos generados para que las simulaciones arranquen al momento.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { serialize, deserialize } from 'node:v8';
import { generar } from '../src/mundo/generador.js';
const fuentes = ['util.js', 'mundo/generador.js', 'mundo/camino.js'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('');
export function mundo(c) {
  mkdirSync('herramientas/salida', { recursive: true });
  const h = createHash('sha1').update(fuentes + JSON.stringify(c)).digest('hex').slice(0, 10), f = `herramientas/salida/${c.id}-${h}.bin`;
  if (existsSync(f)) return deserialize(readFileSync(f));
  const m = generar(c); writeFileSync(f, serialize(m)); return m;
}
