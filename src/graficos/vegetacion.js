// Palmeras y árboles de selva modelados por código, con hojas fotografiadas o dibujadas. Solo geometría y texturas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { azar } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Malla a partir de una rejilla de puntos: filas × columnas. */
function rejilla(filas, cols, f) {
  const p = [], u = [], n = [], c = [], idx = [];
  for (let i = 0; i <= filas; i++) for (let j = 0; j <= cols; j++) { const q = f(i / filas, j / cols); p.push(...q.p); u.push(...q.u); n.push(...(q.n ?? [0, 1, 0])); c.push(...(q.c ?? [1, 1, 1])); }
  for (let i = 0; i < filas; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g;
}
const tubo = (curva, radio, filas, cols, rep) => rejilla(filas, cols, (t, k) => { const o = curva(t), a = k * Math.PI * 2, r = radio(t, a), c = Math.cos(a), s = Math.sin(a); return { p: [o.x + c * r, o.y, o.z + s * r], n: [c, 0.05, s], u: [k * rep[0], t * rep[1]] }; });

/** Hoja de palmera dibujada: nervio central y foliolos que se estrechan hacia la punta. */
export function texPalma() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d'), r = azar(11); x.lineCap = 'round';
  for (let capa = 0; capa < 2; capa++) for (let i = 0; i < 62; i++) for (const l of [-1, 1]) {
    const t = i / 61, y = 1000 - t * 950, largo = 236 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.62 * (0.9 + r() * 0.14), sube = 60 + t * 150 + r() * 26, x1 = 256 + l * largo, y1 = y - sube, w = 8.4 - t * 3.4, tono = 0.72 + r() * 0.4 - (capa ? 0 : 0.2);
    const g = x.createLinearGradient(256, y, x1, y1); g.addColorStop(0, `rgb(${74 * tono},${104 * tono},${34 * tono})`); g.addColorStop(0.55, `rgb(${92 * tono},${136 * tono},${46 * tono})`); g.addColorStop(1, `rgb(${158 * tono},${166 * tono},${76 * tono})`); x.fillStyle = g;
    const mx = 256 + l * largo * 0.5, my = y - sube * 0.32, nx = sube * 0.02, ny = w; x.beginPath(); x.moveTo(256, y + w * 0.6); x.quadraticCurveTo(mx + nx, my + ny, x1, y1); x.quadraticCurveTo(mx - nx, my - ny * 0.55, 256, y - w * 0.6); x.fill();
    x.strokeStyle = `rgba(214,220,140,${0.22 * capa})`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(256, y); x.quadraticCurveTo(mx, my, x1, y1); x.stroke();
  }
  const g = x.createLinearGradient(0, 1024, 0, 40); g.addColorStop(0, '#a08a4a'); g.addColorStop(0.5, '#a9a352'); g.addColorStop(1, '#7f9440'); x.strokeStyle = g; x.beginPath(); x.moveTo(256, 1024); x.lineTo(256, 60); x.lineWidth = 9; x.stroke();
  // El color se extiende fuera del recorte para que la hoja no se vea negra de lejos.
  const d = x.getImageData(0, 0, 512, 1024), a = d.data; for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 8) { a[i] = 84; a[i + 1] = 116; a[i + 2] = 42; a[i + 3] = 1; } x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Palmera: [tronco, copa]. */
export function geoPalmera(sem, { alto = 9, vence = 2.4, lejos = false } = {}) {
  const r = azar(sem), a0 = r() * 6.28, eje = (t) => V(Math.cos(a0) * vence * t ** 1.9, t * alto - 0.3, Math.sin(a0) * vence * t ** 1.9), fin = eje(1);
  const tronco = tubo(eje, (t) => 0.125 + 0.07 * (1 - t) + 0.17 * Math.exp(-t * 16), lejos ? 5 : 14, lejos ? 5 : 9, [1, alto * 0.42]);
  const l = [], hojas = lejos ? 12 : 21;
  for (let k = 0; k < hojas; k++) {
    const seca = k >= hojas - (lejos ? 1 : 3), a = k * 2.399 + r() * 0.35, nivel = k / hojas, alza = seca ? -1.0 : 1.18 - nivel * 1.35 + (r() - 0.5) * 0.18, largo = (seca ? 2.5 : 3.7 + r() * 0.7) * (alto / 9) ** 0.3, dobla = seca ? 0.5 : 1.25 + r() * 0.5, ancho = seca ? 0.4 : 0.74, tono = seca ? [1.5, 0.95, 0.75] : [0.86 + r() * 0.2, 0.92 + (1 - nivel) * 0.16, 0.85];
    const punto = (t) => { let x = 0, y = 0; const n = 8; for (let i = 0; i < n; i++) { const e = alza - dobla * ((i + 0.5) / n) * t; x += (Math.cos(e) * largo * t) / n; y += (Math.sin(e) * largo * t) / n; } return [x, y]; };
    l.push(rejilla(lejos ? 4 : 8, 2, (t, j) => { const [h, y] = punto(t), w = (j - 0.5) * 2 * ancho, cae = Math.abs(j - 0.5) * 2 * ancho * (0.38 + 0.25 * t); return { p: [fin.x + Math.cos(a) * h - Math.sin(a) * w, fin.y + y - cae, fin.z + Math.sin(a) * h + Math.cos(a) * w], n: V(Math.cos(a) * 0.35 - Math.sin(a) * w * 0.7, 1, Math.sin(a) * 0.35 + Math.cos(a) * w * 0.7).normalize().toArray(), u: [j, t], c: tono }; }));
  }
  if (!lejos) for (let k = 0; k < 6; k++) { const g = new THREE.IcosahedronGeometry(0.14, 1), a = k * 1.05; g.translate(fin.x + Math.cos(a) * 0.24, fin.y - 0.22 - (k % 2) * 0.1, fin.z + Math.sin(a) * 0.24); const n = g.attributes.position.count, u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, 0.5, 0.3); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [0.9, 0.62, 0.55][i % 3]), 3)); l.push(g); }
  return [tronco, mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)))];
}

/** Árbol de selva: tronco con contrafuertes, ramas, lianas y copa aparasolada de racimos. */
export function geoSelva(sem, { alto = 17, ancho = 5.6, lejos = false, sotobosque = false } = {}) {
  const r = azar(sem), leno = [], hojas = [], tuerce = [r() * 6, r() * 6], eje = (t) => V(Math.sin(t * 2.2 + tuerce[0]) * 0.45 * t, t * alto * 0.86 - 0.5, Math.cos(t * 1.8 + tuerce[1]) * 0.45 * t), nervios = 4 + ((r() * 3) | 0);
  leno.push(tubo(eje, (t, a) => 0.34 * (1 - t * 0.62) * (alto / 17) + 1.0 * Math.exp(-t * alto * 0.75) * Math.pow(Math.abs(Math.cos(a * nervios * 0.5)), 3), lejos ? 5 : 16, lejos ? 6 : nervios * 4, [1, alto * 0.3]));
  const centro = V(0, alto * 0.86, 0), racimo = (p, t, k, fuera) => {
    const cel = sotobosque ? 2 + (k & 1) : (sem + k) % 3 === 0 ? 2 + (k & 1) : k & 1, sombra = 0.62 + 0.5 * Math.max(0, Math.min(1, (p.y - alto * 0.72) / (alto * 0.3))) + r() * 0.1 + (fuera ? 0.42 : 0);
    for (let q = 0; q < (lejos ? 2 : 3); q++) { const a = r() * 3.14 + q * 1.05, incl = (r() - 0.5) * 0.5, d = V(Math.cos(a), incl, Math.sin(a)), up = V(-Math.cos(a) * incl * 0.5, 1, 0).normalize(); hojas.push(rejilla(1, 1, (i, j) => { const o = p.clone().addScaledVector(d, (j - 0.5) * t).addScaledVector(up, (i - 0.5) * t), n = fuera ? o.clone().sub(p).add(fuera).setY(1).normalize() : o.clone().sub(centro).setY((o.y - centro.y) * 1.3 + 1.2).normalize(); return { p: o.toArray(), n: n.toArray(), u: [((cel % 2) + 0.01 + j * 0.98) / 2, 1 - ((cel >> 1) + 1 - 0.01 - i * 0.98) / 2], c: [sombra, sombra, sombra * 0.94] }; })); }
  };
  const n = lejos ? 9 : 17;
  for (let k = 0; k < n; k++) { const a = k * 2.399, q = Math.sqrt((k + 0.4) / n), R = ancho * q * (0.85 + r() * 0.25), p = V(Math.cos(a) * R, alto * 0.98 - q * q * alto * 0.13 + (r() - 0.5) * 1.1, Math.sin(a) * R); racimo(p, (lejos ? 6 : 4.8) * (ancho / 5.6) * (0.85 + r() * 0.3), k); if (!lejos && k % 3 === 1) { const b = eje(0.8 + r() * 0.15), m = p.clone().sub(b); leno.push(tubo((t) => b.clone().addScaledVector(m, t).setY(b.y + m.y * t ** 1.5), (t) => 0.12 * (1 - t * 0.7), 4, 5, [0.5, 2])); } }
  if (!lejos) {
    for (let k = 0; k < 4; k++) { const a = r() * 6.28, R = ancho * (0.3 + r() * 0.6), y0 = alto * 0.92, y1 = 2.2 + r() * 5, x = Math.cos(a) * R, z = Math.sin(a) * R, on = r() * 6; leno.push(tubo((t) => V(x + Math.sin(t * 5 + on) * 0.18, y0 + (y1 - y0) * t, z + Math.cos(t * 4 + on) * 0.18), () => 0.035, 6, 4, [0.2, 6])); }
    for (let k = 0; k < 5; k++) { const a = r() * 6.28, t = 0.2 + r() * 0.4; racimo(eje(t).add(V(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4)), 1.2 + r() * 0.7, k + 40, V(Math.cos(a), 0, Math.sin(a))); } // epífitas en el tronco
  }
  return [mergeGeometries(leno), mergeGeometries(hojas.map((g) => g.toNonIndexed()))];
}
