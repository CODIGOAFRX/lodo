// Mundo físico: terreno, obstáculos fijos, objetos móviles y consultas de superficie.
import { RAPIER } from './rapier.js';
import { limitar } from '../util.js';
import { Estructuras } from './estructuras.js';
import { N, CELDA, MITAD } from '../mundo/generador.js';
import { asentar, carriles, pantallas } from '../mundo/senales.js';

export const DT = 1 / 120;
const FIRMES = { canon: [0.98, 0.8], valle: [0.92, 0.74], caldera: [0.95, 0.76], playa: [0.9, 0.78], jungla: [0.92, 0.72] };

export { iniciarFisica } from './rapier.js';

export class MundoFisico {
  constructor(datos, tema, lluvia = false) {
    this.H = datos.H; this.control = datos.control; this.aguas = datos.aguas; this.mar = datos.mar ?? -1e9; this.tema = tema;
    [this.mu, this.muFuera] = FIRMES[tema].map((x) => x * (lluvia ? 0.87 : 1)); // mojado agarra algo menos
    this.rapier = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.rapier.timestep = DT;
    // Rapier espera la matriz por columnas (x) y nosotros la guardamos por filas (z).
    const T = new Float32Array(N * N);
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) T[a * N + b] = datos.H[b * N + a];
    // Sin este ajuste, el chasis tropieza con las juntas entre triángulos y se para en seco sobre suelo llano.
    const suelo = RAPIER.ColliderDesc.heightfield(N - 1, N - 1, T, { x: 2 * MITAD, y: 1, z: 2 * MITAD }, RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES).setFriction(0.5).setRestitution(0.05);
    this.rapier.createCollider(suelo);
    this.blandos = new Set(); this.est = new Estructuras(datos.estructuras ?? []); this.est.colisores(this.rapier, this.blandos);
    this.moviles = []; this.duros = new Set(); // lo que amortigua (neumáticos, vallas) y lo que no (árboles, rocas)
    for (const o of datos.decorado) {
      if (o.movil) { this.#movil(o); continue; }
      if (!o.radio) continue;
      let d;
      if (o.tipo === 'roca') d = RAPIER.ColliderDesc.ball(o.radio).setTranslation(o.x, o.y + o.escala * 0.25, o.z);
      else if (o.tipo === 'carpa' || o.tipo === 'grada') d = RAPIER.ColliderDesc.cuboid(2.4, 1.5, 2.4).setTranslation(o.x, o.y + 1.5, o.z).setRotation({ x: 0, y: Math.sin(o.giro / 2), z: 0, w: Math.cos(o.giro / 2) });
      else if (o.tipo === 'valla') d = RAPIER.ColliderDesc.cuboid(0.12, 0.6, 2.9).setTranslation(o.x, o.y + 0.6, o.z).setRotation({ x: 0, y: Math.sin(o.giro / 2), z: 0, w: Math.cos(o.giro / 2) });
      else { const a = Math.max(0.6, (o.alto ?? 2) / 2); d = RAPIER.ColliderDesc.cylinder(a, o.radio).setTranslation(o.x, o.y + a, o.z); }
      const k = this.rapier.createCollider(d.setFriction(0.25).setRestitution(o.tipo === 'neumaticos' ? 0.3 : 0.1)); if (o.tipo === 'neumaticos' || o.tipo === 'valla') this.blandos.add(k.handle); else this.duros.add(k.handle);
    }
  }

  /** Postes de las pantallas y carriles de aceleración del circuito. */
  senalizar(caminos) {
    this.carriles = carriles(caminos); const poste = (x, z, y0, y1, r) => this.blandos.add(this.rapier.createCollider(RAPIER.ColliderDesc.cylinder((y1 - y0) / 2, r).setTranslation(x, (y0 + y1) / 2, z).setFriction(0.2).setRestitution(0.2)).handle);
    for (const p of pantallas(caminos)) {
      if (p.tipo === 'portico') { for (const s of [1, -1]) { const x = p.x + Math.cos(p.rumbo) * s * p.ancho, z = p.z - Math.sin(p.rumbo) * s * p.ancho, y = this.altura(x, z); poste(x, z, y - 0.5, y + 6, 0.5); } continue; }
      const q = asentar(p, (x, z) => this.altura(x, z)); if (q) for (const s of [1, -1]) { const x = q.x + Math.cos(q.giro) * s * 1.75, z = q.z - Math.sin(q.giro) * s * 1.75; poste(x, z, q.suelo - 0.5, q.y + 2.4, 0.16); }
    }
  }

  #movil(o) {
    const b = o.tipo === 'bidon', m = b ? 18 : 24;
    const d = RAPIER.RigidBodyDesc.dynamic().setTranslation(o.x, o.y + (b ? 0.46 : 0.2), o.z).setLinearDamping(0.15).setAngularDamping(0.4).setSleeping(true);
    const cuerpo = this.rapier.createRigidBody(d);
    this.rapier.createCollider((b ? RAPIER.ColliderDesc.cylinder(0.44, 0.29) : RAPIER.ColliderDesc.cylinder(0.14, 0.38)).setMass(m).setFriction(0.6).setRestitution(b ? 0.2 : 0.5), cuerpo);
    this.moviles.push({ tipo: o.tipo, cuerpo, o });
  }

  altura(x, z) {
    let u = (x + MITAD) / CELDA, v = (z + MITAD) / CELDA;
    u = u < 0 ? 0 : u > N - 1.001 ? N - 1.001 : u; v = v < 0 ? 0 : v > N - 1.001 ? N - 1.001 : v;
    const a = u | 0, b = v | 0, fu = u - a, fv = v - b, q = b * N + a, H = this.H;
    const h0 = H[q] + (H[q + 1] - H[q]) * fu, h1 = H[q + N] + (H[q + N + 1] - H[q + N]) * fu;
    return h0 + (h1 - h0) * fv;
  }

  /** Suelo bajo un punto teniendo en cuenta rampas y puentes. Rellena `s` con la normal si se pide. */
  piso(x, z, y, s) {
    const h = this.altura(x, z), q = this.est.lista.length ? this.est.altura(x, z, y) : -1e9; this.enEstructura = q > h - 0.12;
    if (s) { if (this.enEstructura) this.est.normal(s); else this.normal(x, z, s, 0.35); }
    return this.enEstructura ? q : h;
  }

  normal(x, z, s, e = 0.4) {
    const nx = this.altura(x - e, z) - this.altura(x + e, z), nz = this.altura(x, z - e) - this.altura(x, z + e), ny = 2 * e;
    const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    s[0] = nx * l; s[1] = ny * l; s[2] = nz * l;
    return s;
  }

  superficie(x, z, s) {
    const a = limitar(Math.round((x + MITAD) / CELDA), 0, N - 1), b = limitar(Math.round((z + MITAD) / CELDA), 0, N - 1), o = (b * N + a) * 4, c = this.control;
    s.barro = c[o] / 255; s.pista = c[o + 1] / 255; s.especial = c[o + 3] / 255;
    return s;
  }

  /** Nivel del agua en un punto, o -1e9 si no hay. */
  nivelAgua(x, z) {
    for (const w of this.aguas) {
      const dx = x - w.x, dz = z - w.z;
      if (Math.abs(dx * w.tx + dz * w.tz) < w.largo / 2 && Math.abs(dx * w.tz - dz * w.tx) < w.ancho / 2) return w.y;
    }
    return this.mar;
  }

  paso() { this.rapier.step(); }
  destruir() { this.rapier.free(); }
}
