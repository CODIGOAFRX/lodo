// Dibuja una vista cenital de un circuito en PNG: node herramientas/mapa.mjs canon
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { circuitoPorId } from '../src/mundo/circuitos.js';
import { generar, construirCaminos, N, CELDA, MITAD, alturaEn } from '../src/mundo/generador.js';
export function png(w, h, rgb) {
  const f = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(f, y * (w * 3 + 1) + 1);
  const b = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const i = Buffer.alloc(13); i.writeUInt32BE(w); i.writeUInt32BE(h, 4); i[8] = 8; i[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), b('IHDR', i), b('IDAT', deflateSync(f)), b('IEND', Buffer.alloc(0))]);
}
const id = process.argv[2] ?? 'canon', c = circuitoPorId(id);
console.time(id); const m = generar(c); console.timeEnd(id);
const W = 1024, rgb = new Uint8Array(W * W * 3), { principal, alternos } = construirCaminos(c);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
  const a = Math.min(N - 2, Math.round((x / W) * (N - 1))), b = Math.min(N - 2, Math.round((y / W) * (N - 1))), q = b * N + a;
  const h = m.H[q], sx = (m.H[q + 1] - h) / CELDA, sz = (m.H[q + N] - h) / CELDA;
  let l = 0.55 - (sx * 0.5 + sz * 0.5) / Math.sqrt(1 + sx * sx + sz * sz) * 0.8;
  const s = ((b >> 1) * m.S + (a >> 1)); if (m.sombra[s] > h + 0.2) l *= 0.6; l *= m.ao[s] / 255;
  const p = m.control[q * 4 + 1] / 255, ba = m.control[q * 4] / 255, e = m.control[q * 4 + 3] / 255, g = 90 + h * 1.6;
  const o = (y * W + x) * 3;
  rgb[o] = Math.min(255, (g + p * 90 - ba * 70 + (c.tema === 'caldera' ? e * 300 : -e * 90)) * l * 1.5); rgb[o + 1] = Math.min(255, (g + p * 50 - ba * 70 - e * 20) * l * 1.5); rgb[o + 2] = Math.min(255, (g - ba * 60 + (c.tema === 'caldera' ? -e * 80 : e * 120)) * l * 1.5);
}
const punto = (x, z, col, r = 1) => { const u = Math.round(((x + MITAD) / (2 * MITAD)) * W), v = Math.round(((z + MITAD) / (2 * MITAD)) * W); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (u + i >= 0 && v + j >= 0 && u + i < W && v + j < W) rgb.set(col, ((v + j) * W + u + i) * 3); };
for (const p of m.decorado) punto(p.x, p.z, p.tipo === 'roca' ? [60, 60, 60] : p.movil ? [255, 0, 255] : /pino|cactus|tronco|arbusto/.test(p.tipo) ? [20, 90, 20] : [255, 255, 0], 0);
for (const e of principal.elementos) if (e.tipo === 'salto') { const i = principal.idx(Math.round(e.labio)); punto(principal.x[i], principal.z[i], [255, 0, 0], 3); }
punto(principal.x[0], principal.z[0], [0, 255, 0], 6);
console.log('largo', principal.largo.toFixed(0), 'alternos', alternos.map((a) => [a.largo.toFixed(0), a.i1 - a.i0]), 'aguas', m.aguas.length, 'decorado', m.decorado.length);
const dibuja = (cam, col) => { for (let i = 0; i < cam.n; i += 3) punto(cam.x[i], cam.z[i], col, 0); };
for (const a of alternos) dibuja(a, [255, 80, 255]);
for (const e of m.estructuras) for (let u = 0; u <= e.largo; u += 1) punto(e.x + e.sen * u, e.z + e.cos * u, e.tipo === 'puente' ? [0, 255, 255] : [255, 160, 0], 1);
principal.control.slice(0, -1).forEach((s, k) => { const i = principal.idx(Math.round(s / principal.paso)); punto(principal.x[i], principal.z[i], k % 5 ? [0, 0, 255] : [255, 255, 255], 2); });
writeFileSync(`herramientas/salida/${id}.png`, png(W, W, rgb));
// Recorre cada camino comprobando firme, pendientes y rectitud de los saltos.
const alt = (x, z, y) => { let h = alturaEn(m.H, x, z); for (const e of m.estructuras) { const dx = x - e.x, dz = z - e.z, u = dx * e.sen + dz * e.cos, v = dx * e.cos - dz * e.sen; if (u >= 0 && u <= e.largo && Math.abs(v) < e.ancho / 2) { let k = 0; while (k < e.perfil.length - 2 && e.perfil[k + 1][0] < u) k++; const [a, b] = [e.perfil[k], e.perfil[k + 1]], q = a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]); if (q < y + 3) h = Math.max(h, q); } } return h; };
for (const cam of [principal, ...alternos]) {
  console.log('==', cam.nombre ?? 'principal', cam.largo.toFixed(0), 'm', cam.i0 !== undefined ? `(por la principal ${((cam.i1 - cam.i0) * principal.paso).toFixed(0)} m)` : '');
  let hueco = null, sube = 0; const dentro = (s) => cam.elementos.filter((e) => s >= e.s0 - 3 && s <= e.fin + 3 && !['barro', 'precipicio', 'pared'].includes(e.tipo)).map((e) => e.tipo + (e.en).toFixed(1)).join();
  for (let i = 0; i < cam.n; i++) { const s = i * cam.paso, y = alt(cam.x[i], cam.z[i], cam.y[i]), bajo = y < cam.y[i] - 5; if (bajo && !hueco) hueco = i; if (!bajo && hueco) { console.log('  vacío', (hueco * cam.paso).toFixed(0), '→', s.toFixed(0), `(${((i - hueco) * cam.paso).toFixed(0)} m)`, dentro(s)); hueco = null; } sube = Math.max(sube, Math.abs(cam.y[cam.idx(i + 8)] - cam.y[i]) / 8); }
  let min = [1e9, 0]; for (let i = 5; i < cam.n - 5; i++) { const q = 1 / Math.abs(cam.k[i]); if (q < min[0]) min = [q, i]; } const ci = (s) => { let k = 0; while (k < cam.control.length - 2 && cam.control[k + 1] < s) k++; return (k + (s - cam.control[k]) / (cam.control[k + 1] - cam.control[k])).toFixed(2); };
  console.log('  radio mín', min[0].toFixed(0), 'en', ci(min[1] * cam.paso), 'pendiente máx', sube.toFixed(2));
  for (const e of cam.elementos) if (['salto', 'rampa', 'puente'].includes(e.tipo)) { let k = 0; for (let s = e.s0 - 12; s < e.fin; s += 2) k = Math.max(k, Math.abs(cam.k[cam.idx(Math.round(s / cam.paso))])); const otro = cam.elementos.find((o) => o !== e && ['salto', 'rampa', 'puente', 'vado'].includes(o.tipo) && o.s0 < e.fin + 12 && o.fin > e.s0 - 25); console.log('  ', e.tipo, 'en', e.en.toFixed(2), '→', ci(e.fin), 'radio', (1 / k).toFixed(0), e.vacio ? `vacío ${(e.hueco + 3.6).toFixed(0)} m` : '', otro ? `¡junto a ${otro.tipo} ${otro.en.toFixed(2)}!` : ''); }
}
