// Rampas y puentes: tiras rectas con perfil de alturas. Las ruedas las pisan de forma analítica
// y el chasis choca con una malla de Rapier.
import { RAPIER } from './rapier.js';

export class Estructuras {
  constructor(lista) { this.lista = lista.map((e) => ({ ...e, r2: (e.largo + e.ancho) ** 2 })); }

  /** Altura de la estructura más alta que quede por debajo de `y`, o -1e9. Deja la elegida en `this.pisa`. */
  altura(x, z, y) {
    let m = -1e9; this.pisa = null;
    for (const e of this.lista) {
      const dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz > e.r2) continue;
      const u = dx * e.sen + dz * e.cos; if (u < 0 || u > e.largo) continue;
      const v = dx * e.cos - dz * e.sen; if (v > e.ancho / 2 || v < -e.ancho / 2) continue;
      const p = e.perfil; let k = 0; while (k < p.length - 2 && p[k + 1][0] < u) k++;
      const a = p[k], b = p[k + 1], pend = (b[1] - a[1]) / (b[0] - a[0]), h = a[1] + pend * (u - a[0]);
      if (h > m && h < y + 0.55) { m = h; this.pisa = e; this.pend = pend; }
    }
    return m;
  }
  normal(s) { const l = 1 / Math.sqrt(1 + this.pend * this.pend); s[0] = -this.pend * this.pisa.sen * l; s[1] = l; s[2] = -this.pend * this.pisa.cos * l; return s; }

  /**
   * Malla de una estructura en coordenadas del mundo. Para los choques va sin tapas en los extremos enterrados:
   * si no, un morro bajo que entra rápido en la rampa sale rebotado por la tapa, como si fuera un muro.
   */
  static malla(e, choque = false) {
    const v = [], t = [], n = e.perfil.length, w = e.ancho / 2, P = (u, l, y) => v.push(e.x + e.sen * u + e.cos * l, y, e.z + e.cos * u - e.sen * l);
    const base = Math.min(...e.perfil.map((p) => p[1])) - 0.8;
    for (const [u, h] of e.perfil) { const abajo = e.tipo === 'puente' ? h - 0.45 : Math.min(base, h - 0.3); P(u, w, h); P(u, -w, h); P(u, w, abajo); P(u, -w, abajo); }
    const q = (a, b, c, d) => t.push(a, b, c, a, c, d);
    for (let i = 0; i < n - 1; i++) { const a = i * 4, b = a + 4; q(a, a + 1, b + 1, b); if (!choque || e.tipo === 'puente') q(a + 2, b + 2, b + 3, a + 3); q(a, b, b + 2, a + 2); q(a + 1, a + 3, b + 3, b + 1); }
    if (!choque) q(0, 2, 3, 1); const f = (n - 1) * 4; if (!choque || e.tipo === 'rampa') q(f, f + 1, f + 3, f + 2);
    return { v: new Float32Array(v), t: new Uint32Array(t) };
  }
  /** Bordillos de un puente: tramos rectos a cada lado, sin los primeros metros para no estorbar la entrada. */
  static bordillos(e) {
    if (e.tipo !== 'puente') return []; const L = [];
    // Los tramos con la misma pendiente van en una sola pieza: en las juntas se enganchaban los coches.
    const cortes = [2]; for (let k = 3; k < e.perfil.length - 3; k++) { const m = (i) => (e.perfil[i + 1][1] - e.perfil[i][1]) / (e.perfil[i + 1][0] - e.perfil[i][0]); if (Math.abs(m(k) - m(k - 1)) > 0.012) cortes.push(k); } cortes.push(e.perfil.length - 3);
    for (const lado of [1, -1]) for (let k = 0; k < cortes.length - 1; k++) {
      const [u0, h0] = e.perfil[cortes[k]], [u1, h1] = e.perfil[cortes[k + 1]], u = (u0 + u1) / 2, v = lado * (e.ancho / 2 - 0.12), l = Math.hypot(u1 - u0, h1 - h0);
      L.push({ x: e.x + e.sen * u + e.cos * v, y: (h0 + h1) / 2 + 0.22, z: e.z + e.cos * u - e.sen * v, largo: l, inclina: -Math.atan2(h1 - h0, u1 - u0) });
    }
    // Embocadura: dos barandas abiertas que meten en el puente a quien llega ladeado, en vez de pararlo en seco.
    const n = e.perfil.length; for (const lado of [1, -1]) for (const [k, s] of [[2, -1], [n - 3, 1]]) {
      const [u, h] = e.perfil[k], v = lado * (e.ancho / 2 - 0.12), F = 6, A = 1.9, um = u + (s * F) / 2, vm = v + (lado * A) / 2;
      L.push({ x: e.x + e.sen * um + e.cos * vm, y: h + 0.15, z: e.z + e.cos * um - e.sen * vm, largo: Math.hypot(F, A), inclina: 0, rumbo: e.rumbo + Math.atan2(lado * A, s * F) });
    }
    return L;
  }
  /** Crea los choques y apunta en `blandos` sus identificadores: contra una rampa o un puente no se revienta. */
  colisores(mundo, blandos) {
    const crear = (d) => blandos.add(mundo.createCollider(d).handle);
    for (const e of this.lista) {
      const { v, t } = Estructuras.malla(e, true); crear(RAPIER.ColliderDesc.trimesh(v, t, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.35).setRestitution(0.05));
      for (const b of Estructuras.bordillos(e)) { const a = (b.rumbo ?? e.rumbo) / 2, i = b.inclina / 2, q = { x: Math.cos(a) * Math.sin(i), y: Math.sin(a) * Math.cos(i), z: -Math.sin(a) * Math.sin(i), w: Math.cos(a) * Math.cos(i) }; crear(RAPIER.ColliderDesc.cuboid(0.12, 0.3, b.largo / 2).setTranslation(b.x, b.y, b.z).setRotation(q).setFriction(0.1).setRestitution(0.1)); }
    }
  }
}
