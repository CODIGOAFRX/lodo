// Trazada ideal y perfil de velocidad de un camino para una clase de vehículo.
import { limitar } from '../util.js';
import { perfilSalto, perfilRampa } from '../mundo/camino.js';
import { LATERAL } from '../fisica/vehiculo.js';

/** Desplazamiento lateral que minimiza la curvatura sin salirse del ancho útil. */
export function trazada(cam) {
  if (cam.linea) return cam.linea;
  const n = cam.n, paso = 6, m = Math.floor(n / paso), d = new Float32Array(m);
  const I = (i) => (cam.cerrado ? ((i % m) + m) % m : limitar(i, 0, m - 1));
  const P = (i) => { const q = cam.idx(i * paso); return [cam.x[q] + cam.tz[q] * d[i], cam.z[q] - cam.tx[q] * d[i]]; };
  // Margen lateral en cada tramo: los puentes y las rampas obligan a pasar por su sitio.
  const min = new Float32Array(m), max = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const q = cam.idx(i * paso), s = q * cam.paso; let a = -(cam.ancho[q] - 3.1), b = -a;
    for (const e of cam.elementos) {
      if (e.tipo === 'puente' && s > e.s0 - 14 && s < e.fin + 6) { a = Math.max(a, -(e.ancho - 2.4)); b = Math.min(b, e.ancho - 2.4); }
      if (e.tipo === 'rampa' && s > e.s0 - 24 && s < e.fin + 4) { const h = Math.max(0.3, e.ancho / 2 - 1.9); a = e.lat - h; b = e.lat + h; }
      if (e.tipo === 'precipicio' && s > e.s0 && s < e.fin) { if (e.lado <= 0) a += 0.9; if (e.lado >= 0) b -= 0.9; }
    }
    min[i] = Math.min(a, b); max[i] = Math.max(a, b); d[i] = limitar(0, min[i], max[i]);
  }
  for (let k = 0; k < 420; k++) for (let i = 0; i < m; i++) {
    if (!cam.cerrado && (i < 2 || i > m - 3)) continue;
    const q = cam.idx(i * paso), a = P(I(i - 1)), b = P(I(i + 1)), c = P(I(i - 2)), e = P(I(i + 2));
    // Punto que iguala la curvatura con sus vecinos.
    const mx = (4 * (a[0] + b[0]) - (c[0] + e[0])) / 6, mz = (4 * (a[1] + b[1]) - (c[1] + e[1])) / 6;
    const obj = (mx - cam.x[q]) * cam.tz[q] - (mz - cam.z[q]) * cam.tx[q];
    d[i] = limitar(d[i] + (obj - d[i]) * 0.7, min[i], max[i]);
  }
  const linea = new Float32Array(n), curv = new Float32Array(n);
  for (let i = 0; i < n; i++) { const f = i / paso, a = Math.floor(f), t = f - a; linea[i] = d[I(a)] * (1 - t) + d[I(a + 1)] * t; }
  const X = new Float32Array(n), Z = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = cam.x[i] + cam.tz[i] * linea[i]; Z[i] = cam.z[i] - cam.tx[i] * linea[i]; }
  for (let i = 0; i < n; i++) {
    const a = cam.idx(i - 9), b = cam.idx(i + 9), ux = X[i] - X[a], uz = Z[i] - Z[a], vx = X[b] - X[i], vz = Z[b] - Z[i];
    const cr = uz * vx - ux * vz, lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1;
    curv[i] = (2 * cr) / (lu * lv * (Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1));
  }
  return (cam.linea = { d: linea, k: curv });
}

/** Velocidad máxima razonable en cada metro: curvas, barro y saltos. */
export function velocidades(cam, f, mundo) {
  cam.perfiles ??= new Map();
  if (cam.perfiles.has(f.id)) return cam.perfiles.get(f.id);
  const { d, k } = trazada(cam), n = cam.n, v = new Float32Array(n), s = {};
  for (let i = 0; i < n; i++) {
    const x = cam.x[i] + cam.tz[i] * d[i], z = cam.z[i] - cam.tx[i] * d[i];
    mundo.superficie(x, z, s);
    const mu = (mundo.mu * (1 - s.barro) + 0.68 * f.barro * s.barro) * f.agarre * 0.9 * (1 + (LATERAL - 1) * 0.72);
    // En una cima el vehículo se aligera y pierde agarre: la velocidad sale de repartir la gravedad entre girar y no despegar.
    const Y = (j) => cam.y[cam.idx(i + j)], cima = Math.max(0, (2 * Y(0) - Y(-9) - Y(9)) / (81 * cam.paso * cam.paso));
    v[i] = Math.min(f.vmax * 1.15, Math.sqrt(9.81 / Math.max(1e-4, Math.abs(k[i]) / mu + cima * (Math.abs(k[i]) > 0.006 ? 1.15 : 0.7))));
  }
  for (const e of cam.elementos) {
    if (e.tipo === 'puente' && e.lanza) for (let u = e.fin - 40; u <= e.fin; u++) { const i = cam.idx(Math.round(u / cam.paso)); v[i] = Math.min(v[i], 28.5); }
    if (e.tipo === 'salto' || e.tipo === 'rampa') {
      const vm = velocidadSalto(cam, e, f);
      for (let u = e.s0 + e.largo * 0.3; u <= e.labio + 1; u++) { const i = cam.idx(Math.round(u / cam.paso)); v[i] = Math.min(v[i], vm); }
    }
    if (e.tipo === 'precipicio') for (let u = e.s0 - 10; u < e.fin; u++) { const i = cam.idx(Math.round(u / cam.paso)); v[i] = Math.min(v[i] * 0.94, f.vmax * 0.92); }
    if (e.tipo === 'vado') for (let u = e.s0; u < e.fin; u++) { const i = cam.idx(Math.round(u / cam.paso)); v[i] = Math.min(v[i], 25); }
    if (e.tipo === 'lomas') for (let u = e.s0; u < e.fin; u++) { const i = cam.idx(Math.round(u / cam.paso)); v[i] = Math.min(v[i], 27); }
    if (e.tipo === 'baches' && f.recorrido < 0.4) for (let u = e.s0; u < e.fin; u++) { const i = cam.idx(Math.round(u / cam.paso)); v[i] = Math.min(v[i], 21); }
  }
  if (cam.principal) v[n - 1] = Math.min(v[n - 1], velocidades(cam.principal, f, mundo)[cam.i1]);
  // Pasada hacia atrás: frenar a tiempo.
  const frena = 5.2;
  for (let r = 0; r < (cam.cerrado ? 2 : 1); r++) for (let i = n - 1; i >= 0; i--) {
    const sig = cam.cerrado || i < n - 1 ? v[cam.idx(i + 1)] : v[i];
    const cae = (cam.y[cam.idx(i - 4)] - cam.y[cam.idx(i + 4)]) / (8 * cam.paso); // cuesta abajo se frena peor
    v[i] = Math.min(v[i], Math.sqrt(sig * sig + 2 * Math.max(2, frena - cae * 9.81) * cam.paso));
  }
  cam.perfiles.set(f.id, v);
  return v;
}

/** Busca la velocidad de despegue más alta cuya caída sea asumible. */
function velocidadSalto(cam, e, f) {
  const base = (u) => { const w = u - e.s0; return cam.y[cam.idx(Math.round(u / cam.paso))] + (e.tipo === 'salto' ? (e.vacio && w > e.largo && w < e.largo + e.caida + e.hueco ? -30 : perfilSalto(e, w)) : Math.max(0, perfilRampa(e, w))); };
  const p = (base(e.labio - 0.05) - base(e.labio - 2.05)) / 2, ang = Math.atan(p), tolera = 4.8 + f.recorrido * 7, libra = e.tipo === 'salto' ? e.caida + (e.hueco || 0) : e.recepcion ? e.recepcion[0] : 0;
  let mejor = 0, menor = [Infinity, 18];
  for (let v = 14; v <= 48; v += 0.5) {
    let x = 0, y = base(e.labio - 0.05), vy = v * Math.sin(ang), t = 0;
    const vx = v * Math.cos(ang);
    do { t += 0.02; x += vx * 0.02; vy -= 9.81 * 0.02; y += vy * 0.02; } while (y > base(e.labio + x) && t < 5);
    const pend = Math.atan((base(e.labio + x + 1) - base(e.labio + x - 1)) / 2), golpe = -vy * Math.cos(pend) + vx * Math.sin(pend);
    if (x > libra + (e.vacio ? 4 : 0) && golpe < tolera) mejor = v;
    if (golpe < menor[0] && (!e.vacio || x > libra + 5)) menor = [golpe, v];
  }
  return mejor || menor[1];
}

/** Segundos que tarda una clase entre dos índices de un camino, según su perfil de velocidad. */
export function tiempo(cam, f, mundo, i0 = 0, i1 = cam.n) { const v = velocidades(cam, f, mundo); let t = 0; for (let i = i0; i < i1; i++) t += cam.paso / Math.max(6, Math.min(f.vmax, v[cam.idx(i)])); return t; }
