import { limitar, mezclar, modulo, suave } from '../util.js';

const PASO = 1; // metros entre muestras
const RELIEVE = new Set(['salto', 'baches', 'lomas', 'vado']);

/** Interpolación Catmull-Rom centrípeta-uniforme de un componente. */
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/**
 * Trazado muestreado cada metro. La distancia lateral `d` es positiva a la izquierda.
 */
export class Camino {
  constructor(puntos, { cerrado = true, elementos = [], antes, despues, cuestas } = {}) {
    this.cerrado = cerrado;
    const n = puntos.length, bruto = [];
    const P = (i) => (i < 0 && antes ? antes : i >= n && despues ? despues : cerrado ? puntos[modulo(i, n)] : puntos[limitar(i, 0, n - 1)]);
    const tramos = cerrado ? n : n - 1;
    for (let i = 0; i < tramos; i++) {
      const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      for (let k = 0; k < 48; k++) { const t = k / 48; bruto.push([0, 1, 2, 3].map((j) => cr(a[j], b[j], c[j], d[j], t))); }
    }
    bruto.push(cerrado ? bruto[0] : P(n - 1));
    const acum = [0];
    for (let i = 1; i < bruto.length; i++) acum.push(acum[i - 1] + Math.hypot(bruto[i][0] - bruto[i - 1][0], bruto[i][1] - bruto[i - 1][1]));
    const total = acum[acum.length - 1];
    // Recorrido acumulado en cada punto de control, para colocar elementos por índice.
    this.control = Array.from({ length: tramos + 1 }, (_, i) => acum[Math.min(i * 48, acum.length - 1)]);
    const m = Math.round(total / PASO);
    this.n = m;
    this.paso = total / m;
    this.largo = total;
    const F = () => new Float32Array(m);
    this.x = F(); this.y = F(); this.z = F(); this.tx = F(); this.tz = F(); this.k = F(); this.ancho = F(); this.peralte = F();
    for (let i = 0, j = 0; i < m; i++) {
      const s = (i * total) / (cerrado ? m : m - 1);
      while (j < acum.length - 2 && acum[j + 1] < s) j++;
      const t = limitar((s - acum[j]) / (acum[j + 1] - acum[j] || 1), 0, 1), a = bruto[j], b = bruto[j + 1];
      this.x[i] = mezclar(a[0], b[0], t); this.z[i] = mezclar(a[1], b[1], t);
      this.y[i] = mezclar(a[2], b[2], t); this.ancho[i] = mezclar(a[3], b[3], t);
    }
    // La pista se estrecha en embudo antes de un puente.
    for (const e of elementos) if (e.tipo === 'puente') {
      const s0 = this.metros(e.en), s1 = this.metros(e.a);
      for (let i = 0; i < m; i++) { const s = i * this.paso, k = Math.max(suave(s0 - 6, s0 - 46, s), suave(s1 + 4, s1 + 34, s)); this.ancho[i] = Math.min(this.ancho[i], mezclar(e.ancho + 0.5, this.ancho[i], k)); }
    }
    this.#suavizar(this.y, 14, 3);
    if (cuestas) this.#cuestas(cuestas, elementos);
    // Los puentes son rectos: sus muestras se llevan a la cuerda entre los extremos.
    for (const e of elementos) if (e.tipo === 'puente') {
      const a = Math.round(this.metros(e.en) / this.paso), b = Math.round(this.metros(e.a) / this.paso);
      for (const v of [this.x, this.z, this.y]) { const p = v[a], q = v[b]; for (let i = a; i <= b; i++) v[i] = mezclar(p, q, (i - a) / (b - a)); }
    }
    for (let i = 0; i < m; i++) {
      const a = this.idx(i - 2), b = this.idx(i + 2);
      const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l; this.tz[i] = dz / l;
    }
    for (let i = 0; i < m; i++) {
      const a = this.idx(i - 4), b = this.idx(i + 4), pasos = cerrado ? 8 : Math.max(1, b - a);
      // izquierda = (tz, -tx)
      this.k[i] = ((this.tx[b] - this.tx[a]) * this.tz[i] - (this.tz[b] - this.tz[a]) * this.tx[i]) / (pasos * this.paso);
    }
    this.#suavizar(this.k, 5, 2);
    for (let i = 0; i < m; i++) this.peralte[i] = limitar(this.k[i] * 9, -0.17, 0.17);
    this.#suavizar(this.peralte, 10, 2);
    // Sin peralte al entrar y salir de un puente: el tablero es plano y la tierra haría escalón.
    for (const e of elementos) if (e.tipo === 'puente') { const s0 = this.metros(e.en), s1 = this.metros(e.a); for (let i = 0; i < m; i++) { let s = i * this.paso; const c = (s0 + s1) / 2; if (cerrado) for (const q of [s - total, s + total]) if (Math.abs(q - c) < Math.abs(s - c)) s = q; this.peralte[i] *= suave(12, 48, Math.max(s0 - s, s - s1, 0)); } }
    this.elementos = elementos.map((e) => this.#preparar(e));
    this.#indexar();
  }

  /**
   * Cuestas arriba y abajo a lo largo del camino. Se aplanan cerca de puentes, vados, gargantas y de la salida,
   * y se suavizan en los saltos para que la recepción siga donde toca.
   */
  #cuestas({ alto, onda = 210, fase = 0 }, elementos) {
    const L = this.largo, k1 = Math.max(1, Math.round(L / onda)), k2 = Math.max(2, Math.round(L / (onda * 0.57))), peso = new Float32Array(this.n).fill(1);
    const baja = (a, b, margen, v) => { for (let i = 0; i < this.n; i++) { let s = i * this.paso; if (this.cerrado) for (const q of [s - L, s + L]) if (Math.abs(q - (a + b) / 2) < Math.abs(s - (a + b) / 2)) s = q; const d = Math.max(a - s, s - b, 0); peso[i] = Math.min(peso[i], mezclar(v, 1, suave(0, margen, d))); } };
    for (const e of elementos) { const s = this.metros(e.en), f = e.a !== undefined ? this.metros(e.a) : s + (e.largo || 0) + (e.hueco || 0) + (e.llegada || 0) + (e.recepcion ? e.recepcion[0] + e.recepcion[1] : 0); if (e.tipo === 'puente' || e.tipo === 'vado' || e.vacio) baja(s - 12, f + 12, 60, 0); else if (e.tipo === 'salto' || e.tipo === 'rampa') baja(s - 8, f + 8, 45, 0.35); else if (e.tipo === 'precipicio') baja(s, f, 40, 0.65); }
    if (this.cerrado) baja(-70, 60, 60, 0); else { baja(-1, 10, 60, 0); baja(L - 10, L + 1, 60, 0); }
    for (let i = 0; i < this.n; i++) { const t = (i * this.paso / L) * Math.PI * 2; this.y[i] += alto * peso[i] * (0.62 * Math.sin(t * k1 + fase) + 0.38 * Math.sin(t * k2 + fase * 2.3 + 1)); }
    this.#suavizar(this.y, 6, 2);
  }

  /** Metros recorridos en un índice de control fraccionario. */
  metros(c) { const i = limitar(Math.floor(c), 0, this.control.length - 2); return mezclar(this.control[i], this.control[i + 1], c - i); }

  idx(i) { return this.cerrado ? modulo(i, this.n) : limitar(i, 0, this.n - 1); }

  #suavizar(v, r, veces) {
    const t = new Float32Array(this.n);
    for (let k = 0; k < veces; k++) {
      for (let i = 0; i < this.n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += v[this.idx(i + j)]; t[i] = s / (2 * r + 1); }
      v.set(t);
    }
  }

  #preparar(e) {
    const s0 = this.metros(e.en);
    if (e.tipo === 'salto') {
      const caida = e.vacio ? 2.2 : e.hueco || e.foso ? 4.5 : 5, subida = e.vacio ? 2.2 : e.llegada ? Math.max(6, 2.7 * ((e.foso || 0) + e.altoLlegada)) : 0;
      return { exp: 1.65, ...e, s0, caida, subida, fin: s0 + e.largo + caida + (e.hueco || 0) + subida + (e.llegada || 0), labio: s0 + e.largo };
    }
    if (e.tipo === 'rampa') {
      const i = this.idx(Math.round(s0 / this.paso)), R = e.recepcion; // el labio es vertical y la recepción baja hasta el suelo
      return { exp: 1.55, ...e, s0, lat: e.d * (this.ancho[i] - e.ancho / 2 - 0.4), labio: s0 + e.largo, fin: s0 + e.largo + (R ? R[0] + R[1] : 0) };
    }
    return { ...e, s0, fin: this.metros(e.a) };
  }

  #indexar() {
    this.activos = Array.from({ length: this.n }, () => null);
    for (const e of this.elementos) {
      for (let s = Math.floor(e.s0) - 2; s <= e.fin + 2; s++) {
        const i = this.idx(Math.round(s / this.paso));
        if (!this.cerrado && (s < 0 || s > this.largo)) continue;
        const l = (this.activos[i] ??= []); if (!l.includes(e)) l.push(e);
      }
    }
  }

  /** Altura añadida por los elementos en (s, d). */
  relieve(s, d, w) {
    const lista = this.activos[this.idx(Math.round(s / this.paso))];
    if (!lista) return 0;
    let h = 0;
    for (const e of lista) {
      if (!RELIEVE.has(e.tipo)) continue;
      const u = s - e.s0, lat = d / w;
      let v = 0;
      if (e.tipo === 'salto') v = perfilSalto(e, u);
      else if (e.tipo === 'baches' || e.tipo === 'lomas') {
        const largo = e.fin - e.s0, ondas = Math.max(1, Math.round(largo / e.onda));
        if (u > 0 && u < largo) v = e.alto * (0.5 - 0.5 * Math.cos((u / largo) * ondas * Math.PI * 2));
      } else if (e.tipo === 'vado') v = -e.fondo * suave(0, 8, u) * suave(0, 8, e.fin - s);
      if (e.lado) v *= suave(e.lado[0] - 0.12, e.lado[0] + 0.08, lat) * (1 - suave(e.lado[1] - 0.08, e.lado[1] + 0.12, lat));
      h += v;
    }
    // En las rutas alternativas el relieve se apaga en los extremos, donde se unen a la principal.
    return this.cerrado ? h : h * suave(4, 22, s) * suave(4, 22, this.largo - s);
  }

  /** Cantidad de barro en (s, d), de 0 a 1. */
  barro(s, d, w) {
    const lista = this.activos[this.idx(Math.round(s / this.paso))];
    if (!lista) return 0;
    let b = 0;
    for (const e of lista) {
      if (e.tipo === 'vado') { b = Math.max(b, 1); continue; }
      if (e.tipo !== 'barro') continue;
      let v = e.cantidad * (e.a - e.en >= this.control.length - 1 ? 1 : suave(0, 14, s - e.s0) * suave(0, 14, e.fin - s));
      if (e.lado) { const l = d / w; v *= suave(e.lado[0] - 0.2, e.lado[0] + 0.1, l) * (1 - suave(e.lado[1] - 0.1, e.lado[1] + 0.2, l)); }
      b = Math.max(b, v);
    }
    return b;
  }

  /** Caída (negativa) o subida del terreno junto a la pista en el lado de `d`, y hueco de puente. */
  ladera(s, d) {
    const lista = this.activos[this.idx(Math.round(s / this.paso))];
    if (!lista) return 0;
    let v = 0;
    for (const e of lista) {
      if (e.tipo !== 'precipicio' && e.tipo !== 'pared') continue;
      if (e.lado && e.lado !== Math.sign(d)) continue;
      const k = suave(0, 26, s - e.s0) * suave(0, 26, e.fin - s);
      v += e.tipo === 'pared' ? e.alto * k : -e.fondo * k;
    }
    return v;
  }
  enPuente(s, margen = 0) { const l = this.activos[this.idx(Math.round(s / this.paso))]; return !!l?.some((e) => e.tipo === 'puente' && s > e.s0 + margen && s < e.fin - margen); }

  /** Índice de la muestra más cercana buscando alrededor de `i0`. */
  cercano(x, z, i0, atras = 12, delante = 24) {
    let mejor = this.idx(i0), md = Infinity;
    for (let j = -atras; j <= delante; j++) {
      const i = this.idx(i0 + j), dx = x - this.x[i], dz = z - this.z[i], d = dx * dx + dz * dz;
      if (d < md) { md = d; mejor = i; }
    }
    return mejor;
  }

  cercanoGlobal(x, z) { return this.cercano(x, z, this.n >> 1, this.n >> 1, this.n >> 1); }

  lateral(x, z, i) { return (x - this.x[i]) * this.tz[i] - (z - this.z[i]) * this.tx[i]; }
}

/** Altura de una rampa construida y de su recepción, o -1 si no hay nada en ese punto. */
export function perfilRampa(e, u) {
  if (u < 0) return -1;
  if (u <= e.largo) return e.alto * Math.pow(u / e.largo, e.exp);
  if (!e.recepcion) return -1;
  const v = u - e.largo - e.recepcion[0];
  return v >= 0 && v <= e.recepcion[1] ? e.recepcion[2] * (1 - v / e.recepcion[1]) : -1;
}

export function perfilSalto(e, u) {
  if (u <= 0) return 0;
  if (u <= e.largo) return e.alto * Math.pow(u / e.largo, e.exp);
  u -= e.largo;
  if (!e.llegada) return u < e.caida ? e.alto * (1 - suave(0, e.caida, u)) : 0;
  if (u < e.caida) return mezclar(e.alto, -e.foso, suave(0, e.caida, u));
  u -= e.caida;
  if (u < e.hueco) return -e.foso;
  u -= e.hueco;
  if (u < e.subida) return mezclar(-e.foso, e.altoLlegada, suave(0, e.subida, u));
  u -= e.subida;
  if (u < e.llegada) { const t = u / e.llegada; return e.altoLlegada * (1 - t * t * (3 - 2 * t) * 0.6 - t * 0.4); }
  return 0;
}
