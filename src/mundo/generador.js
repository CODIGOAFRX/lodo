// Genera el mundo de un circuito: alturas, mapa de control, agua, sombras y decorado.
// Es código puro (sin three ni DOM): se ejecuta en un worker y también en los tests con Node.
import { azar, crearRuido, limitar, mezclar, modulo, suave } from '../util.js';
import { Camino } from './camino.js';
import { pantallas } from './senales.js';

export const N = 1537;
export const CELDA = 0.75;
export const MITAD = ((N - 1) * CELDA) / 2; // 576 m
const G = 73; // lado de la malla de elevación regional
const ALCANCE = 46; // metros desde el borde de la pista en los que se calcula la influencia

/** Punto de corte entre un camino y un tajo, en índice de control. */
function cruce(cam, tajo) {
  for (let i = 0; i < cam.n - 1; i++) for (let k = 1; k < tajo.puntos.length; k++) {
    const [ax, az] = tajo.puntos[k - 1], [bx, bz] = tajo.puntos[k], px = cam.x[i], pz = cam.z[i], rx = cam.x[i + 1] - px, rz = cam.z[i + 1] - pz, sx = bx - ax, sz = bz - az, den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) continue;
    const u = ((ax - px) * sz - (az - pz) * sx) / den, v = ((ax - px) * rz - (az - pz) * rx) / den;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return { s: (i + u) * cam.paso, x: px + rx * u, z: pz + rz * u, seno: Math.abs(den) / (Math.hypot(rx, rz) * Math.hypot(sx, sz)) };
  }
  return null;
}

/** Construye la pista principal y las alternativas, y coloca lo que cruza las gargantas. */
export function construirCaminos(c) {
  const hacer = (puntos, elementos, cerrado, extremos = {}) => {
    let cam = new Camino(puntos, { cerrado, elementos: [], ...extremos });
    const aIndice = (s) => { let i = 0; while (i < cam.control.length - 2 && cam.control[i + 1] < s) i++; return i + (s - cam.control[i]) / (cam.control[i + 1] - cam.control[i]); };
    const lista = elementos.map((e) => {
      if (e.cruza === undefined) return e;
      const q = cruce(cam, c.tajos[e.cruza]); if (!q) throw new Error(`${c.id}: ${e.tipo} no cruza el tajo`);
      if (e.tipo === 'puente') { const l = (c.tajos[e.cruza].ancho / 2 + 8) / q.seno; return { ...e, en: aIndice(q.s - l), a: aIndice(q.s + l) }; }
      const l = ESTRECHO / q.seno + 0.6; return { ...e, en: aIndice(q.s - l - e.largo), hueco: 2 * l - 3.6, paso: q };
    });
    return new Camino(puntos, { cerrado, elementos: lista, ...extremos });
  };
  const principal = hacer(c.puntos, c.elementos, true, { cuestas: c.cuestas });
  const alternos = c.alternos.map((a) => {
    const i0 = Math.round(principal.metros(a.desde) / principal.paso), i1 = Math.round(principal.metros(a.hasta) / principal.paso);
    const p = (i) => { i = principal.idx(i); return [principal.x[i], principal.z[i], principal.y[i], 7]; };
    return Object.assign(hacer([p(i0), ...a.puntos, p(i1)], a.elementos, false, { antes: p(i0 - 60), despues: p(i1 + 60), cuestas: a.cuestas ?? (c.cuestas && { ...c.cuestas, alto: c.cuestas.alto * 0.6, fase: 2 }) }), { i0, i1, nombre: a.nombre, riesgo: a.riesgo ?? 0.3, principal });
  });
  return { principal, alternos };
}
const ESTRECHO = 10; // media anchura de la garganta donde se salta

const TEMAS = {
  canon: {
    base: (r, x, z) => r.fbm(x / 170, z / 170, 4) * 9 + r(x / 38, z / 38) * 0.9,
    relieve(r, x, z, c, dBorde) {
      // Mesetas con paredes casi verticales y escalones de estratos.
      const lejos = suave(7, 26, c + r(x / 21, z / 21) * 5); if (!lejos) return 0;
      const n = r.fbm(x / 235 + 3.1, z / 235 - 7.7, 3) + r(x / 46, z / 46) * 0.1 + r(x / 15, z / 15) * 0.028;
      const m = suave(0.05, 0.13, n) * 0.62 + suave(0.19, 0.25, n) * 0.38;
      const talud = suave(-0.09, 0.05, n) * 5;
      return (m * 46 + talud) * lejos;
    },
    borde: 62, detalle: 0.05,
  },
  valle: {
    base: (r, x, z) => r.fbm(x / 150, z / 150, 4) * 15 + r(x / 34, z / 34) * 1.1,
    relieve(r, x, z, c) {
      const lejos = suave(8, 44, c); return lejos && Math.max(0, r.crestas(x / 260 + 8, z / 260 + 2, 4) - 0.5) * 74 * lejos;
    },
    borde: 88, detalle: 0.06,
  },
  caldera: {
    base: (r, x, z) => r.fbm(x / 140, z / 140, 4) * 11 + r(x / 30, z / 30) * 1.0,
    relieve(r, x, z, c) {
      const lejos = suave(6, 34, c); if (!lejos) return 0;
      const n = r.crestas(x / 190 - 4, z / 190 + 9, 5);
      const roca = Math.pow(Math.max(0, n - 0.42), 1.25) * 105;
      return roca * lejos;
    },
    borde: 95, detalle: 0.07,
  },
  playa: {
    // Atolón: la tierra acompaña a la pista y enseguida baja al mar; hay islotes sueltos con palmeras.
    base: (r, x, z) => r.fbm(x / 90, z / 90, 3) * 1.6 + r(x / 22, z / 22) * 0.5,
    relieve: () => 0, borde: 0, detalle: 0.03,
    costa(r, x, z, c, h) {
      const ancha = 13 + 19 * suave(-0.12, 0.3, r.fbm(x / 130 + 5, z / 130 - 3, 3)), isla = suave(0.2, 0.34, r.fbm(x / 105 - 11, z / 105 + 6, 3)) * suave(30, 44, c) * (1 - suave(470, 540, Math.hypot(x, z)));
      const fondo = -1.1 - 2.6 * suave(20, 46, c) - 5 * suave(420, 560, Math.hypot(x, z)) + r(x / 31, z / 31) * 0.5;
      return Math.max(mezclar(h, fondo, suave(ancha - 6, ancha + 11, c + r(x / 17, z / 17) * 3)), mezclar(fondo, 2.6 + r(x / 26, z / 26) * 1.2, isla));
    },
  },
  jungla: {
    base: (r, x, z) => r.fbm(x / 130, z / 130, 4) * 17 + r(x / 30, z / 30) * 1.4,
    relieve(r, x, z, c) { const lejos = suave(7, 40, c); return lejos && Math.max(0, r.crestas(x / 230 - 3, z / 230 + 12, 4) - 0.46) * 84 * lejos; },
    borde: 90, detalle: 0.06,
  },
};

/** Genera el mundo entero en este mismo hilo. En el navegador, `generar.worker.js` reparte la segunda fase. */
export function generar(c, avisar = () => {}) {
  const D = trazar(c, avisar), m = mezclarFilas(c, D, 0, N); avisar(0.7);
  return rematar(c, D, m.H, m.control, avisar);
}

/** Fase 1: distancia a los caminos, altura de la pista y elevación regional. */
export function trazar(c, avisar = () => {}) {
  const caminos = construirCaminos(c), todos = [caminos.principal, ...caminos.alternos], total = N * N;
  avisar(0.05);

  // 1. Distancia a cada camino y altura de la pista en cada celda.
  const dBorde = new Float32Array(total).fill(ALCANCE);
  const ladera = new Float32Array(total), enCam = new Float32Array(total), dOtro = new Float32Array(total).fill(ALCANCE);
  const suma = new Float32Array(total), peso = new Float32Array(total), barro = new Float32Array(total);
  for (const cam of todos) {
    const dist = new Float32Array(total).fill(1e9), indice = new Int32Array(total).fill(-1);
    for (let i = 0; i < cam.n; i += 2) {
      if (cam.enPuente(i * cam.paso, 1)) continue; // bajo un puente el terreno queda como esté
      const R = cam.ancho[i] + ALCANCE, x0 = cam.x[i], z0 = cam.z[i];
      const a0 = Math.max(0, Math.ceil((x0 - R + MITAD) / CELDA)), a1 = Math.min(N - 1, Math.floor((x0 + R + MITAD) / CELDA));
      const b0 = Math.max(0, Math.ceil((z0 - R + MITAD) / CELDA)), b1 = Math.min(N - 1, Math.floor((z0 + R + MITAD) / CELDA));
      for (let b = b0; b <= b1; b++) {
        const dz = b * CELDA - MITAD - z0, fila = b * N, dz2 = dz * dz;
        for (let a = a0; a <= a1; a++) {
          const dx = a * CELDA - MITAD - x0, d2 = dx * dx + dz2, q = fila + a;
          if (d2 < dist[q]) { dist[q] = d2; indice[q] = i; }
        }
      }
    }
    for (let q = 0; q < total; q++) {
      const i = indice[q];
      if (i < 0) continue;
      const x = (q % N) * CELDA - MITAD, z = ((q / N) | 0) * CELDA - MITAD;
      const av = (x - cam.x[i]) * cam.tx[i] + (z - cam.z[i]) * cam.tz[i], du = limitar(av, -2.5, 2.5) / cam.paso;
      if (!cam.cerrado && ((i < 3 && av < -1.5) || (i > cam.n - 4 && av > 1.5))) continue; // más allá de los extremos manda la principal
      const f = i + du, i0 = Math.floor(f), t = f - i0, A = cam.idx(i0), B = cam.idx(i0 + 1);
      const px = mezclar(cam.x[A], cam.x[B], t), pz = mezclar(cam.z[A], cam.z[B], t);
      let nx = mezclar(cam.tz[A], cam.tz[B], t), nz = -mezclar(cam.tx[A], cam.tx[B], t);
      const d = (x - px) * nx + (z - pz) * nz, dr = Math.hypot(x - px, z - pz);
      const w = mezclar(cam.ancho[A], cam.ancho[B], t), borde = dr - w;
      if (borde > ALCANCE) continue;
      const dl = limitar(d, -w * 1.5, w * 1.5), s = (cam.cerrado ? modulo(f, cam.n) : limitar(f, 0, cam.n - 1)) * cam.paso;
      let h = mezclar(cam.y[A], cam.y[B], t) - mezclar(cam.peralte[A], cam.peralte[B], t) * dl;
      h += cam.relieve(s, d, w) * (1 - suave(1, 7, borde));
      h -= 0.3 * suave(0.2, 1, 1 - Math.abs(d) / w) - 0.55 * suave(-1.2, 1.6, borde) * (1 - suave(2, 7, borde));
      const p = (Math.exp(-Math.max(0, borde + 0.5) * 0.55) + 1e-6) * (cam.cerrado ? 1 : 0.0001 + suave(-2, 30, Math.min(s, cam.largo - s)));
      suma[q] += h * p; peso[q] += p;
      if (borde >= dBorde[q]) dOtro[q] = Math.min(dOtro[q], borde); else dOtro[q] = dBorde[q];
      if (borde < dBorde[q]) { dBorde[q] = borde; ladera[q] = borde > 0 ? cam.ladera(s, d) : 0; enCam[q] = h; }
      if (borde < 5) barro[q] = Math.max(barro[q], cam.barro(s, d, w) * (1 - suave(-1, 5, borde)));
    }
  }
  // Techo del terreno bajo los muelles: la arena no puede tapar el tablero.
  const techo = c.mar === undefined ? null : new Float32Array(total).fill(1e9);
  if (techo) for (const cam of todos) for (const e of cam.elementos) {
    if (e.tipo !== 'puente') continue; const i0 = cam.idx(Math.round(e.s0 / cam.paso)), i1 = cam.idx(Math.round(e.fin / cam.paso)), L = Math.hypot(cam.x[i1] - cam.x[i0], cam.z[i1] - cam.z[i0]), ux = (cam.x[i1] - cam.x[i0]) / L, uz = (cam.z[i1] - cam.z[i0]) / L, y = Math.min(cam.y[i0], cam.y[i1]);
    const R = 16, x0 = Math.min(cam.x[i0], cam.x[i1]) - R, x1 = Math.max(cam.x[i0], cam.x[i1]) + R, z0 = Math.min(cam.z[i0], cam.z[i1]) - R, z1 = Math.max(cam.z[i0], cam.z[i1]) + R;
    for (let b = Math.floor((z0 + MITAD) / CELDA); b <= (z1 + MITAD) / CELDA; b++) for (let a = Math.floor((x0 + MITAD) / CELDA); a <= (x1 + MITAD) / CELDA; a++) { const x = a * CELDA - MITAD - cam.x[i0], z = b * CELDA - MITAD - cam.z[i0], u = x * ux + z * uz, v = Math.abs(x * uz - z * ux); if (u > 3.5 && u < L - 3.5 && v < R) techo[b * N + a] = Math.min(techo[b * N + a], y - 0.35 - 1.3 * suave(3.5, 14, Math.min(u, L - u)) + 5 * suave(e.ancho + 1.5, R, v)); }
  }
  avisar(0.4);

  // 2. Elevación regional: media ponderada de la altura de la pista, en una malla gruesa.
  const regional = new Float32Array(G * G);
  for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) {
    const x = (a / (G - 1)) * 2 * MITAD - MITAD, z = (b / (G - 1)) * 2 * MITAD - MITAD;
    let s = 0, p = 0;
    for (const cam of todos) for (let i = 0; i < cam.n; i += 24) {
      const d2 = (x - cam.x[i]) ** 2 + (z - cam.z[i]) ** 2, v = 1 / (d2 * d2 + 4e5);
      s += cam.y[i] * v; p += v;
    }
    regional[b * G + a] = s / p;
  }
  const pasos = todos.flatMap((k) => k.elementos.filter((e) => e.paso).map((e) => e.paso));
  return { caminos, dBorde, ladera, dOtro, enCam, suma, peso, barro, techo, regional, pasos };
}

/** Elevación regional interpolada en un punto. */
const muestreador = (regional) => (x, z) => {
  const u = ((x + MITAD) / (2 * MITAD)) * (G - 1), v = ((z + MITAD) / (2 * MITAD)) * (G - 1);
  const a = Math.min(G - 2, u | 0), b = Math.min(G - 2, v | 0), fu = u - a, fv = v - b, q = b * G + a;
  return mezclar(mezclar(regional[q], regional[q + 1], fu), mezclar(regional[q + G], regional[q + G + 1], fu), fv);
};

/** Fase 2: altura y mapa de control de las filas [b0, b1). Cada fila es independiente: se puede repartir entre hilos. */
export function mezclarFilas(c, D, b0, b1) {
  const { dBorde, ladera, dOtro, enCam, suma, peso, barro, techo, regional, pasos } = D, tema = TEMAS[c.tema], total = (b1 - b0) * N, H = new Float32Array(total), control = new Uint8Array(total * 4);
  const r = crearRuido(c.semilla), r2 = crearRuido(c.semilla * 7 + 13), muestraRegional = muestreador(regional), nivelPozo = c.pozo ? muestraRegional(c.pozo.x, c.pozo.z) - c.pozo.fondo : 0;
  const tajos = (c.tajos ?? []).map((j) => { const m = j.ancho / 2 + 9, X = j.puntos.map((p) => p[0]), Z = j.puntos.map((p) => p[1]); return { ...j, x0: Math.min(...X) - m, x1: Math.max(...X) + m, z0: Math.min(...Z) - m, z1: Math.max(...Z) + m }; });
  for (let b = b0; b < b1; b++) {
    const z = b * CELDA - MITAD;
    for (let a = 0; a < N; a++) {
      const x = a * CELDA - MITAD, q = (b - b0) * N + a, c0 = dBorde[q];
      const fuera = suave(1.5, 24, c0);
      let h = 0;
      const enPista = peso[q] > 0 ? suma[q] / peso[q] : 0, la = ladera[q] < 0 ? ladera[q] * suave(9, 24, dOtro[q]) : ladera[q]; // sin tajo entre dos rutas que se separan
      if (fuera > 0) {
        const rr = Math.max(Math.abs(x), Math.abs(z)) * 0.55 + Math.hypot(x, z) * 0.45;
        const anillo = suave(395, 560, rr + r(x / 60, z / 60) * 26);
        h = muestraRegional(x, z) + tema.base(r, x, z) + tema.relieve(r, x, z, c0);
        if (anillo) h += anillo * tema.borde * (0.6 + 0.5 * r.crestas(x / 120, z / 120, 3)) * suave(10, 60, c0 + 12);
        if (tema.costa) h = tema.costa(r, x, z, c0, h);
      }
      if (la) {
        // Cornisa: la ladera cae o sube desde el mismo borde y vuelve al terreno general a lo lejos.
        const ru = r(x / 11, z / 11) * 1.6, p = la < 0 ? la * suave(0.4 + ru * 0.3, 10 + ru, c0) * (0.92 + 0.16 * r(x / 7, z / 7)) : la * suave(1.2, 17, c0 + ru), base = la < 0 ? Math.min(h, enCam[q] + la) : Math.max(h, enCam[q] + la * 0.9);
        h = mezclar(mezclar(enPista + p, base, suave(9, 28, c0)), h, suave(27, ALCANCE - 0.5, c0));
      } else h = fuera >= 1 ? h : mezclar(enPista, h, fuera);
      if (techo && techo[q] < 1e8) h = Math.min(h, techo[q]);
      let hondo = 0;
      for (const j of tajos) {
        if (x < j.x0 || x > j.x1 || z < j.z0 || z > j.z1) continue;
        // Garganta: corta también la pista; se cruza saltando o por un puente.
        const d = distanciaLinea(j.puntos, x, z); if (d > j.ancho / 2 + 9) continue;
        let w = j.ancho / 2 + r(x / 19, z / 19) * 2.2;
        for (const p of pasos) w = mezclar(ESTRECHO - 2.8, w, suave(14, 34, Math.hypot(x - p.x, z - p.z)));
        const f = 1 - suave(w - 5, w + 3, d), niv = muestraRegional(x, z) - j.fondo + r(x / 14, z / 14) * 1.5; if (niv < h) { h = mezclar(h, niv, f); hondo = Math.max(hondo, f); }
      }
      let lavaPozo = 0;
      if (c.pozo) {
        const j = c.pozo, d = Math.hypot(x - j.x, z - j.z) + r(x / 24, z / 24) * 7, niv = nivelPozo;
        const f = 1 - suave(j.r * 0.72, j.r, d); if (f > 0) { h = mezclar(h, niv + (1 - suave(0, j.r * 0.7, j.r * 0.72 - d)) * 1.5, f); lavaPozo = 1 - suave(j.r * 0.66, j.r * 0.74, d); }
      }
      // Firme irregular: ondulación larga, piedras y rodadas viejas.
      const rugoso = r2(x / 7.5, z / 7.5) * 0.085 + r2(x / 2.6, z / 2.6) * tema.detalle;
      h += rugoso * (c0 < 0 ? 0.75 : 1.6);
      if (c.mar !== undefined) barro[q] = Math.max(barro[q], 0.62 * (1 - suave(0.25, 1.15, h - c.mar + r2(x / 9, z / 9) * 0.25))); // arena mojada junto al agua
      const ba = hondo > 0.3 || !barro[q] ? 0 : limitar(barro[q] * (0.72 + 0.6 * r2.fbm(x / 13, z / 13, 3)), 0, 1);
      let especial = 0;
      if (c.tema !== 'playa' && (c.tema !== 'caldera' || ba > 0.1)) {
        const mucho = suave(0.35, 0.75, ba), ch = mucho && suave(0.16, 0.34, r2.fbm(x / 9 + 40, z / 11, 3)) * mucho;
        h -= ch * 0.13 + ba * 0.05;
        if (c.tema !== 'caldera') especial = ch;
      }
      if (c.tema === 'caldera' && c0 > 5) {
        // Ríos de lava encajados entre las rocas.
        const l = Math.abs(r2.fbm(x / 170 + 11, z / 170 - 5, 3)), e = 1 - suave(0.012, 0.04, l), v = e * suave(6, 13, c0) * (1 - suave(300, 420, Math.hypot(x, z))) * (c.pozo ? suave(c.pozo.r * 1.1, c.pozo.r * 1.5, Math.hypot(x - c.pozo.x, z - c.pozo.z)) : 1) * (ladera[q] ? 0 : 1);
        const nivel = muestraRegional(x, z) - 4.5;
        h = mezclar(h, nivel, suave(0, 0.75, v));
        especial = suave(0.6, 0.85, v) * (1 - suave(0.5, 1.6, h - nivel));
      }
      if (lavaPozo > 0) especial = Math.max(especial, lavaPozo);
      H[q] = h;
      const o = q * 4;
      control[o] = ba * 255;
      control[o + 1] = (1 - suave(-1.5, 3, c0 + r2(x / 5, z / 5) * 1.6)) * (1 - hondo) * 255;
      control[o + 2] = limitar(0.5 + 0.5 * r2.fbm(x / 55, z / 55, 3), 0, 1) * 255;
      control[o + 3] = especial * 255;
    }
  }
  return { H, control };
}

/** Fase 3: alisado de cortes, agua, estructuras, decorado y luz horneada. */
export function rematar(c, { caminos, dBorde, regional }, H, control, avisar = () => {}) {
  const todos = [caminos.principal, ...caminos.alternos], muestraRegional = muestreador(regional);

  // Los cortes casi verticales hacen dientes de sierra en la rejilla: se alisan fuera de la pista.
  for (let k = 0; k < 3; k++) {
    const T = H.slice();
    for (let b = 1; b < N - 1; b++) for (let a = 1; a < N - 1; a++) {
      const q = b * N + a, h = T[q]; if (dBorde[q] < 0.7) continue;
      const e = Math.max(Math.abs(h - T[q + 1]), Math.abs(h - T[q - 1]), Math.abs(h - T[q + N]), Math.abs(h - T[q - N])); if (e < 0.9) continue;
      const m = (h * 2 + T[q + 1] + T[q - 1] + T[q + N] + T[q - N] + 0.5 * (T[q + N + 1] + T[q + N - 1] + T[q - N + 1] + T[q - N - 1])) / 8; H[q] = mezclar(h, m, suave(0.9, 2, e));
    }
  }

  const aguas = [];
  for (const cam of todos) for (const e of cam.elementos) {
    if (e.tipo !== 'vado') continue;
    const m = cam.idx(Math.round((e.s0 + e.fin) / 2 / cam.paso));
    let min = Infinity;
    for (let s = -4; s <= 4; s++) min = Math.min(min, alturaEn(H, cam.x[cam.idx(m + s)], cam.z[cam.idx(m + s)]));
    aguas.push({ x: cam.x[m], z: cam.z[m], tx: cam.tx[m], tz: cam.tz[m], y: min + 0.52, largo: e.fin - e.s0 + 14, ancho: cam.ancho[m] * 2 + 26 });
  }

  const rios = [];
  for (const j of c.tajos ?? []) if (j.agua) for (let i = 1; i < j.puntos.length; i++) {
    const [a, b] = [j.puntos[i - 1], j.puntos[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24);
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = mezclar(a[0], b[0], t), z = mezclar(a[1], b[1], t), l = Math.hypot(b[0] - a[0], b[1] - a[1]); rios.push({ x, z, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, y: muestraRegional(x, z) - j.fondo + 1.1, largo: l / n + 6, ancho: j.ancho + 4, rio: true }); }
  }
  const estructuras = levantar(todos, H);
  const decorado = colocarDecorado(c, H, control, dBorde, caminos, aguas);
  avisar(0.85);
  const sol = direccionSol(c);
  const { sombra, ao, S } = hornearLuz(H, sol, decorado), brillo = c.tema === 'caldera' ? resplandor(control, S) : null;
  avisar(1);
  return { N, H, control, mar: c.mar, aguas: [...aguas, ...rios], estructuras, decorado, sombra, ao, S, brillo };
}

function distanciaLinea(p, x, z) {
  let m = 1e9;
  for (let i = 1; i < p.length; i++) { const ax = p[i - 1][0], az = p[i - 1][1], bx = p[i][0] - ax, bz = p[i][1] - az, t = limitar(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0, 1); m = Math.min(m, Math.hypot(x - ax - bx * t, z - az - bz * t)); }
  return m;
}

/** Rampas y puentes como tiras rectas con perfil de alturas absolutas. */
function levantar(todos, H) {
  const L = [];
  const tira = (cam, a, b, d, ancho, tipo, material, perfil, mas = {}) => {
    const i = cam.idx(Math.round(a / cam.paso)), j = cam.idx(Math.round(b / cam.paso)), x = cam.x[i] + cam.tz[i] * d, z = cam.z[i] - cam.tx[i] * d;
    const recto = tipo === 'puente' ? Math.atan2(cam.x[j] - cam.x[i], cam.z[j] - cam.z[i]) : Math.atan2(cam.tx[i], cam.tz[i]);
    L.push({ tipo, material, x, z, rumbo: recto, sen: Math.sin(recto), cos: Math.cos(recto), largo: b - a, ancho, perfil, ...mas });
  };
  for (const cam of todos) for (const e of cam.elementos) {
    const Y = (s) => cam.y[cam.idx(Math.round(s / cam.paso))];
    if (e.tipo === 'puente') {
      const l = e.fin - e.s0, perfil = [], us = [0, 1.6, 3.2, ...Array.from({ length: 13 }, (_, k) => 3.2 + ((k + 1) / 14) * (l - 6.4)), l - 3.2, l - 1.6, l];
      for (const u of us) { const t = u / l; perfil.push([u, mezclar(Y(e.s0), Y(e.fin), t) - 0.5 + 0.58 * suave(0, 3.2, Math.min(u, l - u + (e.lanza ? 9 : 0))) + (e.lanza ? e.lanza * Math.pow(Math.max(0, (u - l + 13) / 13), 1.6) : 0)]); }
      tira(cam, e.s0, e.fin, 0, e.ancho * 2, 'puente', e.material, perfil);
    }
    if (e.tipo === 'rampa') {
      const d = e.lat;
      const suelo = (s) => { const k = cam.idx(Math.round(e.s0 / cam.paso)), x = cam.x[k] + cam.tz[k] * d + cam.tx[k] * (s - e.s0), z = cam.z[k] - cam.tx[k] * d + cam.tz[k] * (s - e.s0); return alturaEn(H, x, z); };
      const n = 10, p = []; const y0 = suelo(e.s0), y1 = suelo(e.labio); for (let k = 0; k <= n; k++) { const t = k / n; p.push([t * e.largo, mezclar(y0, y1, t) + e.alto * Math.pow(t, e.exp) + (k ? 0.02 : -0.1)]); }
      tira(cam, e.s0, e.labio, d, e.ancho, 'rampa', e.material, p);
      if (e.recepcion) { const M = 4.5, a = e.labio + e.recepcion[0] - M, b = a + M + e.recepcion[1], ya = suelo(a + M), yb = suelo(b); // mesa: quien se queda corto sube por delante en vez de estamparse
        const i2 = cam.idx(Math.round(e.s0 / cam.paso)); L.push({ tipo: 'recepcion', material: e.material, x: cam.x[i2] + cam.tz[i2] * d + cam.tx[i2] * (a - e.s0), z: cam.z[i2] - cam.tx[i2] * d + cam.tz[i2] * (a - e.s0), rumbo: L.at(-1).rumbo, sen: L.at(-1).sen, cos: L.at(-1).cos, largo: M + e.recepcion[1], ancho: e.ancho + 1.2, perfil: [[0, suelo(a) - 0.1], [M * 0.5, mezclar(suelo(a), ya + e.recepcion[2], 0.56)], [M, ya + e.recepcion[2]], [M + 1.2, ya + e.recepcion[2]], [M + e.recepcion[1], yb - 0.08]] }); }
    }
  }
  return L;
}

export function direccionSol(c) {
  const a = (c.sol.azimut * Math.PI) / 180, e = (c.sol.altura * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

export function alturaEn(H, x, z) {
  const u = limitar((x + MITAD) / CELDA, 0, N - 1.001), v = limitar((z + MITAD) / CELDA, 0, N - 1.001);
  const a = u | 0, b = v | 0, fu = u - a, fv = v - b, q = b * N + a;
  const h0 = H[q] + (H[q + 1] - H[q]) * fu, h1 = H[q + N] + (H[q + N + 1] - H[q + N]) * fu;
  return h0 + (h1 - h0) * fv;
}

/** Luz que la lava derrama a su alrededor: la máscara difuminada en tres pasadas de caja. */
function resplandor(control, S) {
  let a = new Float32Array(S * S), b = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) a[i] = control[(((i / S) | 0) * 2 * N + (i % S) * 2) * 4 + 3] / 255;
  const r = 5;
  for (let k = 0; k < 6; k++) { // alterna eje al trasponer
    for (let y = 0; y < S; y++) { let s = 0; for (let x = 0; x < S + r; x++) { if (x < S) s += a[y * S + x]; if (x > 2 * r) s -= a[y * S + x - 2 * r - 1]; if (x >= r) b[(x - r) * S + y] = s / (2 * r + 1); } }
    [a, b] = [b, a];
  }
  return a;
}

/** Altura de la sombra del sol y oclusión ambiental, a media resolución. */
function hornearLuz(H, sol, decorado) {
  const S = (N + 1) / 2, paso = CELDA * 2, h = new Float32Array(S * S);
  for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) h[b * S + a] = H[b * 2 * N + a * 2];
  // Los árboles y las rocas grandes también dan sombra lejana.
  const obst = h.slice();
  for (const p of decorado) {
    if (!p.sombra) continue;
    const ca = (p.x + MITAD) / paso, cb = (p.z + MITAD) / paso, rr = p.sombra[0] / paso;
    for (let b = Math.ceil(cb - rr); b <= cb + rr; b++) for (let a = Math.ceil(ca - rr); a <= ca + rr; a++) {
      if (a < 0 || b < 0 || a >= S || b >= S) continue;
      const d = Math.hypot(a - ca, b - cb) / (rr || 1);
      if (d < 1) obst[b * S + a] = Math.max(obst[b * S + a], p.y + p.sombra[1] * (1 - d * 0.8));
    }
  }
  // Barrido hacia el sol: cada celda hereda la sombra de la celda anterior en dirección al sol.
  const sombra = new Float32Array(S * S).fill(-1000);
  const hx = sol[0], hz = sol[2], m = Math.max(Math.abs(hx), Math.abs(hz)), dx = hx / m, dz = hz / m;
  const caida = (Math.hypot(dx, dz) * paso * sol[1]) / Math.hypot(hx, hz);
  const enX = Math.abs(hx) >= Math.abs(hz);
  for (let i = 1; i < S; i++) {
    const p = enX ? (dx > 0 ? S - 1 - i : i) : (dz > 0 ? S - 1 - i : i);
    for (let j = 0; j < S; j++) {
      const a = enX ? p : j, b = enX ? j : p;
      const fa = a + dx, fb = b + dz;
      if (fa < 0 || fb < 0 || fa > S - 1 || fb > S - 1) continue;
      const a0 = Math.min(S - 2, Math.floor(fa)), b0 = Math.min(S - 2, Math.floor(fb)), u = fa - a0, v = fb - b0, q = b0 * S + a0;
      const M = (k) => Math.max(sombra[k], obst[k]);
      sombra[b * S + a] = mezclar(mezclar(M(q), M(q + 1), u), mezclar(M(q + S), M(q + S + 1), u), v) - caida;
    }
  }
  const ao = new Uint8Array(S * S), dirs = [];
  for (let k = 0; k < 8; k++) dirs.push([Math.cos((k * Math.PI) / 4 + 0.2), Math.sin((k * Math.PI) / 4 + 0.2)]);
  const radios = [2, 5, 11, 22], T = (S + 1) >> 1, basto = new Float32Array(T * T);
  for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
    const h0 = h[Math.min(S - 1, b * 2) * S + Math.min(S - 1, a * 2)];
    let s = 0;
    for (const [cx, cz] of dirs) {
      let tan = 0;
      for (const rr of radios) {
        const x = limitar(Math.round(a * 2 + cx * rr), 0, S - 1), z = limitar(Math.round(b * 2 + cz * rr), 0, S - 1);
        tan = Math.max(tan, (h[z * S + x] - h0) / (rr * paso));
      }
      s += 1 - tan / Math.sqrt(1 + tan * tan);
    }
    basto[b * T + a] = s / 8;
  }
  for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) {
    const u = a / 2, v = b / 2, a0 = Math.min(T - 2, u | 0), b0 = Math.min(T - 2, v | 0), q = b0 * T + a0, fu = u - a0, fv = v - b0;
    ao[b * S + a] = 255 * mezclar(mezclar(basto[q], basto[q + 1], fu), mezclar(basto[q + T], basto[q + T + 1], fu), fv);
  }
  return { sombra, ao, S };
}

/** Coloca rocas, árboles y objetos del circuito. `radio` > 0 indica que tienen colisión. */
function colocarDecorado(c, H, control, dBorde, { principal, alternos }, aguas) {
  const R = azar(c.semilla + 99), lista = [], r3 = crearRuido(c.semilla + 5);
  const celda = (x, z) => limitar(Math.round((z + MITAD) / CELDA), 0, N - 1) * N + limitar(Math.round((x + MITAD) / CELDA), 0, N - 1);
  const pendiente = (x, z) => Math.hypot(alturaEn(H, x + 1.5, z) - alturaEn(H, x - 1.5, z), alturaEn(H, x, z + 1.5) - alturaEn(H, x, z - 1.5)) / 3;
  const enTajo = (x, z) => (c.tajos ?? []).some((j) => distanciaLinea(j.puntos, x, z) < j.ancho / 2 + 5) || (c.pozo && Math.hypot(x - c.pozo.x, z - c.pozo.z) < c.pozo.r + 4);
  // Nada delante de las pantallas: ni junto al poste ni en la línea desde la que se leen.
  const vistas = pantallas({ principal, alternos }).filter((q) => q.tipo === 'lateral').map((q) => { const i = q.cam.idx(q.i - 55); return [q.x, q.z, q.cam.x[i], q.cam.z[i]]; });
  const tapa = (x, z) => vistas.some(([ax, az, bx, bz]) => { const ux = bx - ax, uz = bz - az, t = limitar(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1); return Math.hypot(x - ax - ux * t, z - az - uz * t) < 4.6 - t * 1.6; });
  const enAgua = (x, z) => tapa(x, z) || enTajo(x, z) || (c.mar !== undefined && alturaEn(H, x, z) < c.mar + 0.75) || aguas.some((w) => Math.hypot(x - w.x, z - w.z) < w.largo * 0.7);
  const poner = (tipo, x, z, extra = {}) => {
    const o = { tipo, x, z, y: alturaEn(H, x, z), giro: R() * Math.PI * 2, escala: 1, v: (R() * 1000) | 0, ...extra };
    // Lo que queda lejos de la pista solo se ve: a esa distancia ya se reaparece.
    if (o.radio && dBorde[celda(x, z)] > 34) o.radio = 0;
    lista.push(o);
    return o;
  };
  const lavaCerca = (q) => c.tema === 'caldera' && control[q * 4 + 3] > 10;

  // Rocas: más cuanto más cerca de las paredes, nunca en la pista.
  const nRocas = { canon: 620, valle: 420, caldera: 720, playa: 90, jungla: 460 }[c.tema];
  for (let i = 0, puestas = 0; i < nRocas * 14 && puestas < nRocas; i++) {
    const cam = R() < 0.82 ? principal : alternos[0] ?? principal, k = (R() * cam.n) | 0;
    const lado = R() < 0.5 ? -1 : 1, d = cam.ancho[k] + 2.6 + Math.pow(R(), 1.7) * 60;
    const x = cam.x[k] + cam.tz[k] * d * lado, z = cam.z[k] - cam.tx[k] * d * lado;
    if (Math.abs(x) > MITAD - 20 || Math.abs(z) > MITAD - 20) continue;
    const q = celda(x, z), b = dBorde[q];
    const e = 0.35 + Math.pow(R(), 3.2) * (b > 14 ? 4.4 : b > 6 ? 2 : 0.75);
    if (b < 1.6 + e * 1.25 || lavaCerca(q) || enTajo(x, z) || tapa(x, z) || pendiente(x, z) > (e > 1.2 ? 0.5 : 1)) continue;
    poner('roca', x, z, { escala: e, y: alturaEn(H, x, z) - e * 0.22, radio: e * 0.86, sombra: e > 1.6 ? [e, e * 1.2] : null });
    puestas++;
  }
  // Vegetación grande.
  const nArboles = { canon: 150, valle: 2300, caldera: 130, playa: 1900, jungla: 8200 }[c.tema];
  const especie = { canon: ['cactus', 'arbusto'], valle: ['pino', 'pino', 'pino', 'pino2', 'arbusto'], caldera: ['tronco', 'tronco'], playa: ['palmera', 'palmera', 'palmera2', 'arbusto', 'arbusto'], jungla: ['selva', 'selva', 'selva2', 'selva2', 'palmera', 'planta', 'planta', 'planta', 'arbusto', 'arbusto', 'arbusto'] }[c.tema];
  const rej = new Map(), cerca = { jungla: 0.74, playa: 0.8 }[c.tema] ?? 0.62;
  for (let i = 0, puestos = 0; i < nArboles * 9 && puestos < nArboles; i++) {
    let x, z;
    if (R() < cerca) {
      const cam = c.tema === 'jungla' && R() < 0.25 ? alternos[(R() * alternos.length) | 0] : principal, k = (R() * cam.n) | 0, lado = R() < 0.5 ? -1 : 1, d = cam.ancho[k] + (c.tema === 'jungla' ? 2.4 : 4) + Math.pow(R(), c.tema === 'jungla' ? 1.7 : 1.3) * 70;
      x = cam.x[k] + cam.tz[k] * d * lado; z = cam.z[k] - cam.tx[k] * d * lado;
    } else { x = (R() * 2 - 1) * (MITAD - 24); z = (R() * 2 - 1) * (MITAD - 24); }
    if (Math.abs(x) > MITAD - 12 || Math.abs(z) > MITAD - 12) continue;
    const q = celda(x, z), t = especie[(R() * especie.length) | 0], b = dBorde[q];
    if (b < (t === 'arbusto' || t === 'planta' ? 2.6 : 6.5) || pendiente(x, z) > (c.tema === 'jungla' ? 1.5 : 0.75) || lavaCerca(q) || enAgua(x, z)) continue;
    if (c.tema === 'valle' && control[q * 4 + 2] < 92 && R() < 0.7) continue;
    const paso = t === 'planta' || t === 'arbusto' ? 1.7 : 3.2, clave = `${paso}${Math.round(x / paso)},${Math.round(z / paso)}`;
    if (rej.has(clave)) continue;
    rej.set(clave, 1);
    const e = t.startsWith('selva') ? 0.75 + R() * 0.6 : t.startsWith('pino') ? 0.7 + R() * 0.75 : 0.75 + R() * 0.6;
    const alto = { pino: 15, pino2: 12, cactus: 4.6, tronco: 6, arbusto: 0, planta: 0, palmera: 9, palmera2: 7, selva: 17, selva2: 13 }[t] * e;
    poner(t, x, z, { escala: e, y: alturaEn(H, x, z) - 0.12, radio: t === 'arbusto' || t === 'planta' ? 0 : { cactus: 0.35, tronco: 0.3, palmera: 0.22, palmera2: 0.22, selva: 0.5 * e, selva2: 0.4 * e }[t] ?? 0.34 * e, alto, sombra: alto > 7 && !t.startsWith('palmera') ? [alto * 0.2, alto * 0.85] : null });
    puestos++;
  }

  // En la selva las paredes también verdean: matas agarradas a los cortados.
  if (c.tema === 'jungla') for (let i = 0, puestas = 0; i < 60000 && puestas < 6500; i++) {
    const cam = R() < 0.75 ? principal : alternos[(R() * alternos.length) | 0], k = (R() * cam.n) | 0, d = (cam.ancho[k] + 2 + R() * 34) * (R() < 0.5 ? -1 : 1), x = cam.x[k] + cam.tz[k] * d, z = cam.z[k] - cam.tx[k] * d, p = pendiente(x, z);
    if (p < 0.75 || p > 5 || dBorde[celda(x, z)] < 1.8 || r3(x / 14, z / 14) < -0.3) continue;
    poner('arbusto', x, z, { escala: 0.6 + R() * 0.7, y: alturaEn(H, x, z) - 0.5, radio: 0 }); puestas++;
  }

  // Mobiliario de carrera.
  const enCamino = (cam, i, d) => { i = cam.idx(Math.round(i)); return [cam.x[i] + cam.tz[i] * d, cam.z[i] - cam.tx[i] * d, Math.atan2(cam.tx[i], cam.tz[i])]; };
  const w0 = principal.ancho[0];
  {
    const [x, z, g] = enCamino(principal, 0, 0);
    poner('meta', x, z, { giro: g, ancho: w0 + 1.6, y: alturaEn(H, x, z) });
  }
  const saltos = principal.elementos.filter((e) => e.tipo === 'salto');
  for (const e of saltos) {
    // Banderas en los labios de los saltos, para leerlos de lejos.
    for (const l of [-1, 1]) for (const back of [0, 9]) {
      const i = Math.round((e.labio - back) / principal.paso), k = principal.idx(i), [x, z, g] = enCamino(principal, i, l * (principal.ancho[k] + 1.9));
      poner('bandera', x, z, { giro: g, escala: back ? 0.8 : 1 });
    }
  }
  // Curvas: neumáticos por fuera.
  let ultimo = -100;
  for (let i = 0; i < principal.n; i++) {
    const k = principal.k[i];
    if (Math.abs(k) < 0.0165 || i - ultimo < 95) continue;
    let pico = i;
    for (let j = i; j < i + 60 && j < principal.n; j++) if (Math.abs(principal.k[principal.idx(j)]) > Math.abs(principal.k[principal.idx(pico)])) pico = j;
    ultimo = pico;
    const lado = -Math.sign(principal.k[principal.idx(pico)]);
    for (let j = -20; j <= 20; j += 2.3) {
      const q = principal.idx(Math.round(pico + j)), [x, z, g] = enCamino(principal, Math.round(pico + j), lado * (principal.ancho[q] + 2.4));
      if (dBorde[celda(x, z)] < 1.4) continue;
      poner('neumaticos', x, z, { giro: g, radio: 0.62, alto: 1, capas: 2 + ((j * 7) & 1) });
    }
  }
  // Recta de salida: vallas, carpas, camiones y gradas del festival.
  for (let j = -90; j <= 70; j += 6) for (const l of [-1, 1]) {
    const q = principal.idx(j), [x, z, g] = enCamino(principal, j, l * (principal.ancho[q] + 2.6));
    if (Math.abs(j) > 4 && dBorde[celda(x, z)] > 1.5) poner('valla', x, z, { giro: g, v: (j + 90) / 6 + (l > 0 ? 40 : 0), radio: 0.35, alto: 1 });
  }
  for (let j = -80; j <= 60; j += 17) for (const l of [-1, 1]) {
    const q = principal.idx(j), [x, z, g] = enCamino(principal, j + R() * 4, l * (principal.ancho[q] + 10 + R() * 4));
    if (dBorde[celda(x, z)] < 7 || pendiente(x, z) > 0.45) continue;
    poner(R() < 0.55 ? 'carpa' : 'grada', x, z, { giro: g + (l > 0 ? -Math.PI / 2 : Math.PI / 2), radio: 2.4, alto: 3 });
  }
  // Bidones y ruedas sueltas que se pueden atropellar.
  for (let i = 0; i < 26; i++) {
    const k = (R() * principal.n) | 0, l = R() < 0.5 ? -1 : 1, [x, z] = enCamino(principal, k, l * (principal.ancho[k] - 0.6));
    if (Math.abs(principal.k[k]) < 0.004) poner(R() < 0.5 ? 'bidon' : 'rueda', x, z, { movil: true });
  }
  return lista;
}
