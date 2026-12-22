// Utilidades matemáticas sin dependencias (las usan la física, el generador y los gráficos).
export const limitar = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mezclar = (a, b, t) => a + (b - a) * t;
export const suave = (a, b, x) => { const t = limitar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const amortiguar = (a, b, lambda, dt) => mezclar(a, b, 1 - Math.exp(-lambda * dt));
export const modulo = (a, n) => ((a % n) + n) % n;

/** Generador pseudoaleatorio con semilla (mulberry32). */
export function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruido de gradiente 2D con semilla. Devuelve aproximadamente [-1, 1]. */
export function crearRuido(semilla) {
  const r = azar(semilla);
  const p = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [base[i], base[j]] = [base[j], base[i]]; }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const gx = new Float32Array(256), gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const ruido = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = p[p[X] + Y], b = p[p[X + 1] + Y], c = p[p[X] + Y + 1], d = p[p[X + 1] + Y + 1];
    const n00 = gx[a] * fx + gy[a] * fy, n10 = gx[b] * (fx - 1) + gy[b] * fy;
    const n01 = gx[c] * fx + gy[c] * (fy - 1), n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const s = n00 + (n10 - n00) * u, t = n01 + (n11 - n01) * u;
    return (s + (t - s) * v) * 1.5;
  };
  ruido.fbm = (x, y, oct = 4, lac = 2.03, gan = 0.5) => {
    let s = 0, a = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += a * ruido(x, y); n += a; a *= gan; x = x * lac + 17.3; y = y * lac - 9.1; }
    return s / n;
  };
  ruido.crestas = (x, y, oct = 4) => {
    let s = 0, a = 1, n = 0;
    for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(ruido(x, y)); s += a * v * v; n += a; a *= 0.5; x = x * 2.07 + 5.2; y = y * 2.07 + 31.7; }
    return s / n;
  };
  return ruido;
}
