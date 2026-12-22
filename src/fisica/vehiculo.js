// Dinámica de vehículo sobre un sólido rígido de Rapier.
// La suspensión, el neumático, la transmisión y el barro se calculan aquí; Rapier resuelve los choques.
import { RAPIER } from './rapier.js';
import { limitar, mezclar } from '../util.js';

const G = 9.81;
const MUESTRAS = [-0.75, 0, 0.75]; // ángulos de la rueda donde se busca contacto
const C = 1.35, B = 2.32; // curva de neumático: pico en 1 y caída suave después, como en tierra suelta
const curva = (r) => Math.sin(C * Math.atan(B * r));
const SX = 0.17, SYC = 0.21; // deslizamiento longitudinal y lateral en el pico
// Agarre lateral respecto al longitudinal: el coche muerde al entrar en la curva.
export const LATERAL = 1.72;
const sup = { barro: 0, pista: 0, especial: 0 };
const nor = [0, 1, 0];

const BLANDO = {}, DURO = {};

export class Vehiculo {
  constructor(mundo, f, id = 0) {
    this.mundo = mundo; this.f = f; this.id = id;
    const desc = RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).setAngularDamping(0.12)
      .setAdditionalMassProperties(f.masa, { x: f.cdg[0], y: f.cdg[1], z: f.cdg[2] }, { x: f.inercia[0], y: f.inercia[1], z: f.inercia[2] }, { x: 0, y: 0, z: 0, w: 1 });
    this.cuerpo = mundo.rapier.createRigidBody(desc); this.cuerpo.userData = this;
    this.colisores = f.cajas.map(([x, y, z, a, b, c]) => {
      const r = Math.min(0.12, a * 0.4, b * 0.4);
      const d = RAPIER.ColliderDesc.roundCuboid(a - r, b - r, c - r, r).setTranslation(x, y, z).setDensity(0).setFriction(0.32).setRestitution(0.12);
      return mundo.rapier.createCollider(d, this.cuerpo);
    });
    const motrices = f.ruedas.filter((r) => r.tira > 0).length;
    this.nMotrices = motrices;
    this.ruedas = f.ruedas.map((r) => {
      const inercia = 0.9 * (6 + 210 * r.radio * r.radio * r.ancho) * r.radio * r.radio;
      return { ...r, inercia, comp: 0, w: 0, ang: 0, toca: false, carga: 0, desliza: 0, sx: 0, sy: 0, barro: 0, charco: 0, agua: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, giro: 0 };
    });
    // Rigidez a partir del hundimiento estático deseado.
    const sag = f.recorrido * f.hundida;
    this.sag = sag;
    this.kM = (f.masa * G) / f.ruedas.length / (sag * (1 + 0.9 * f.hundida * f.hundida));
    const crit = 2 * Math.sqrt((this.kM * f.masa) / f.ruedas.length);
    this.cC = crit * f.compresion; this.cE = crit * f.extension;
    this.batalla = Math.max(...f.ruedas.map((r) => r.z)) - Math.min(...f.ruedas.map((r) => r.z));
    this.entrada = { gas: 0, freno: 0, giro: 0, mano: 0, turbo: false, cabeceo: 0 };
    this.potencia = 1;
    this.ayuda = 1;
    this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.pA = [0, 0, 0]; this.qA = [0, 0, 0, 1];
    this.v = [0, 0, 0]; this.w = [0, 0, 0];
    this.lx = [1, 0, 0]; this.ly = [0, 1, 0]; this.lz = [0, 0, 1]; this.com = [0, 0, 0];
    this.reiniciarEstado();
  }

  reiniciarEstado() {
    Object.assign(this, { marcha: 0, cambio: 0, enMarcha: 0, rpm: this.f.rpm[0], giro: 0, temp: 0, turboActivo: false, impulso: 0, lanzado: false, enAire: 0, tAire: 0, ultimoVuelo: 0, choque: [0, 0], punta: 0, media: 0, boca: false, impacto: 0, aterrizaje: 0, volcado: 0, roto: false, enfriando: false, lava: false, carga: 0, inclina: 0, prev: null, wA: [0, 0, 0] });
    for (const r of this.ruedas) { r.comp = this.sag; r.w = 0; r.desliza = 0; r.toca = false; }
  }

  colocar(x, z, rumbo, vel = 0, alto = 0.25) {
    const m = this.mundo, sin = Math.sin(rumbo), cos = Math.cos(rumbo);
    // Se apoya sobre el terreno: altura y orientación de la normal media.
    m.normal(x, z, nor, 1.4);
    const y = Math.max(m.altura(x, z), (m.altura(x + sin * 1.5, z + cos * 1.5) + m.altura(x - sin * 1.5, z - cos * 1.5)) / 2);
    const u = [nor[0], nor[1], nor[2]], f = [sin, 0, cos], d = f[0] * u[0] + f[2] * u[2];
    f[0] -= u[0] * d; f[1] -= u[1] * d; f[2] -= u[2] * d;
    const l = Math.hypot(...f); f[0] /= l; f[1] /= l; f[2] /= l;
    const s = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
    const q = cuaternion(s, u, f);
    this.cuerpo.setTranslation({ x, y: y + alto, z }, true);
    this.cuerpo.setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }, true);
    this.cuerpo.setLinvel({ x: f[0] * vel, y: f[1] * vel, z: f[2] * vel }, true);
    this.cuerpo.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.reiniciarEstado();
    for (const r of this.ruedas) r.w = vel / r.radio;
    this.leer();
    this.pA = [...this.p]; this.qA = [...this.q];
  }

  leer() {
    const t = this.cuerpo.translation(), q = this.cuerpo.rotation(), v = this.cuerpo.linvel(), w = this.cuerpo.angvel();
    this.p[0] = t.x; this.p[1] = t.y; this.p[2] = t.z;
    const { x, y, z, w: s } = q;
    this.q[0] = x; this.q[1] = y; this.q[2] = z; this.q[3] = s;
    this.v[0] = v.x; this.v[1] = v.y; this.v[2] = v.z;
    this.w[0] = w.x; this.w[1] = w.y; this.w[2] = w.z;
    const { lx, ly, lz, com, p } = this, c = this.f.cdg;
    lx[0] = 1 - 2 * (y * y + z * z); lx[1] = 2 * (x * y + z * s); lx[2] = 2 * (x * z - y * s);
    ly[0] = 2 * (x * y - z * s); ly[1] = 1 - 2 * (x * x + z * z); ly[2] = 2 * (y * z + x * s);
    lz[0] = 2 * (x * z + y * s); lz[1] = 2 * (y * z - x * s); lz[2] = 1 - 2 * (x * x + y * y);
    for (let i = 0; i < 3; i++) com[i] = p[i] + lx[i] * c[0] + ly[i] * c[1] + lz[i] * c[2];
    this.vel = v.x * lz[0] + v.y * lz[1] + v.z * lz[2];
    this.lat = v.x * lx[0] + v.y * lx[1] + v.z * lx[2];
    this.rapidez = Math.hypot(v.x, v.y, v.z);
  }

  /**
   * Cuándo revienta. Aterrizar sobre las ruedas, rozar algo o tocarse con otro coche no rompe nunca. Rompe:
   *  - caer sobre el techo con fuerza;
   *  - perder de golpe casi toda la velocidad contra algo fijo, yendo muy rápido.
   * Si se embiste a tope a un coche parado, el que revienta es el parado.
   */
  #rotura(dx, dy, dz, g, dt) {
    this.punta = Math.max(this.rapidez, (this.punta ?? 0) - 60 * dt); // velocidad que llevaba justo antes
    this.media += (this.rapidez - this.media) * dt * 5;
    const c = this.choque, k = Math.exp(-dt * 12); c[0] *= k; c[1] *= k;
    if (g < 0.25 || this.roto) return;
    if (this.ly[1] < -0.25 && g > 2.6) { this.roto = true; this.boca = true; return; }
    const otro = this.#rival();
    if (otro === BLANDO) return;
    if (otro === DURO && Math.hypot(dx, dz) > 2.5 && this.punta > 7 && this.#roce()) return;
    if (otro && otro !== DURO) {
      const mio = Math.max(this.punta, this.rapidez);
      if (mio > 27 && otro.media < 6 && !otro.roto && this.f.masa > otro.f.masa * 0.35 && Math.hypot(dx, dz) > 1.5) otro.roto = true;
      return;
    }
    if (this.prev) { const l = Math.hypot(this.prev[0], this.prev[2]) || 1; this.dirX = this.prev[0] / l; this.dirZ = this.prev[2] / l; } // de frente, no de refilón
    const plano = Math.hypot(dx, dz); if (Math.abs(dy) > plano * 0.9) return; // apoyo contra el suelo
    c[0] += dx; c[1] += dz;
    const perdido = Math.hypot(c[0], c[1]);
    if (perdido > this.f.aguante * 1.8 && perdido > this.punta * 0.72 && Math.abs(dx * this.dirX + dz * this.dirZ) > plano * 0.95) { this.roto = true; }
  }

  /**
   * Golpe con la esquina contra un árbol o una roca: en vez de clavarse, el coche rebota hacia el lado libre y sigue.
   * Cuenta como esquina si el obstáculo invade menos de media anchura del coche.
   */
  #roce() {
    const { f, w, lx, prev, com } = this, o = this.obst.translation(), R = this.obst.radius(), L = (o.x - com[0]) * lx[0] + (o.z - com[2]) * lx[2], medio = Math.max(...f.cajas.map((q) => q[0] + q[3])), dw = w[1] - this.wA[1];
    if (!prev || medio + R - Math.abs(L) > medio * 0.5 + R * 0.25) return false;
    const s = -Math.sign(L), k = 0.86, e = 3.2 * s, t = this.cuerpo.translation();
    this.cuerpo.setLinvel({ x: prev[0] * k + lx[0] * e, y: this.v[1], z: prev[2] * k + lx[2] * e }, true); this.cuerpo.setTranslation({ x: t.x + lx[0] * s * 0.07, y: t.y, z: t.z + lx[2] * s * 0.07 }, true);
    this.cuerpo.setAngvel({ x: this.wA[0], y: this.wA[1] + limitar(dw, -0.9, 0.9), z: this.wA[2] }, true); this.leer(); return true;
  }

  /** Vehículo con el que se está en contacto, si lo hay. */
  #rival() {
    let o = null;
    for (const c of this.colisores) this.mundo.rapier.contactPairsWith(c, (q) => { const v = q.parent()?.userData; if (v && v !== this) o = v; else if (!o && this.mundo.blandos.has(q.handle)) o = BLANDO; else if (!o && this.mundo.duros.has(q.handle)) { o = DURO; this.obst = q; } });
    return o;
  }

  /**
   * Moto: giro por segundo (rad/s) que da el manillar a tope. No depende del bache que se pise, solo de la velocidad:
   * cerrado en parado, máximo hacia los 45 km/h y limitado por el agarre a partir de ahí.
   */
  guinadaMoto(v) { const a = Math.abs(v); return Math.min(2.9, a / 2.4, (G * this.f.agarre * 2.35) / Math.max(1, a)); }

  giroMaximo(v) {
    const f = this.f, a = Math.abs(v);
    return Math.min(f.giro, Math.atan((this.batalla * G * f.agarre * LATERAL * 0.9) / Math.max(1, a * a)) + (f.dosRuedas ? 0.05 : 0.15));
  }

  paso(dt) {
    for (let i = 0; i < 3; i++) this.pA[i] = this.p[i];
    for (let i = 0; i < 4; i++) this.qA[i] = this.q[i];
    this.leer();
    const f = this.f, m = this.mundo, e = this.entrada, { p, v, w, lx, ly, lz, com } = this, n = this.ruedas.length;
    const masa = f.masa;

    // Golpes: cambio de velocidad que no explican nuestras propias fuerzas.
    if (this.prev) {
      const dx = v[0] - this.prev[0], dy = v[1] - this.prev[1], dz = v[2] - this.prev[2];
      const enVertical = Math.abs(dx * ly[0] + dy * ly[1] + dz * ly[2]), tot = Math.hypot(dx, dy, dz);
      const g = Math.sqrt(Math.max(0, tot * tot - enVertical * enVertical)) + enVertical * 0.45;
      this.impacto = Math.max(this.impacto * Math.exp(-dt * 9), g);
      this.#rotura(dx, dy, dz, g, dt);
    }

    // Dirección: rápida al volver al centro, limitada por adherencia y con contravolante automático.
    const max = this.giroMaximo(this.vel);
    let obj = e.giro * max;
    // Autocentrado según el contexto: si se mantiene el volante hacia la curva deja derrapar; al soltarlo, contravolantea.
    const deriva = this.vel > 3 ? Math.atan2(this.lat, this.vel) : 0;
    this.deriva = deriva;
    if (this.enAire === 0 && this.vel > 5 && !f.dosRuedas) obj += limitar(deriva * (e.giro * deriva < -0.02 ? 0.42 : 0.95), -0.5, 0.5) * this.ayuda;
    obj = limitar(obj, -f.giro, f.giro);
    const ritmo = (Math.abs(obj) < Math.abs(this.giro) || obj * this.giro < 0 ? 10 : 6.8) * dt;
    this.giro += limitar(obj - this.giro, -ritmo, ritmo);

    // Transmisión.
    let gas = this.roto ? 0 : e.gas, freno = e.freno, atras = false;
    if (freno > 0.05 && gas < 0.05 && this.vel < 1.2) { atras = true; gas = freno * 0.7; freno = 0; }
    else if (gas > 0.05 && this.vel < -1.5) { freno = gas; gas = 0; }
    const ratio = atras ? -f.marchas[0] : f.marchas[this.marcha];
    let wMed = 0, radioM = 0;
    for (const r of this.ruedas) if (r.tira > 0) { wMed += r.w; radioM += r.radio; }
    wMed /= this.nMotrices; radioM /= this.nMotrices;
    const corte = f.rpm[1], ralenti = f.rpm[0], aRpm = 60 / (2 * Math.PI);
    const rpmRueda = Math.abs(wMed * ratio) * aRpm;
    const rpmObj = this.cambio > 0 ? mezclar(this.rpm, ralenti, 0.1) : Math.max(rpmRueda, ralenti + gas * corte * 0.26);
    this.rpm += (Math.min(rpmObj, corte * 1.03) - this.rpm) * Math.min(1, dt * 26);
    this.cambio = Math.max(0, this.cambio - dt);
    if (!atras && this.cambio === 0) {
      const rpmV = (Math.abs(this.vel) / radioM) * f.marchas[this.marcha] * aRpm;
      const sube = f.marchas[this.marcha + 1] / f.marchas[this.marcha], baja = f.marchas[this.marcha - 1] / f.marchas[this.marcha];
      this.enMarcha += dt;
      // Sube solo si la velocidad real sostiene la marcha siguiente: si no, con las ruedas patinando subiría y bajaría sin parar.
      if (rpmRueda > corte * 0.92 && sube && rpmV * sube > corte * 0.42) { this.marcha++; this.cambio = 0.16; this.enMarcha = 0; }
      else if (baja && this.enMarcha > 0.35 && rpmV < corte * 0.37 && rpmV * baja < corte * 0.82) { this.marcha--; this.cambio = 0.1; this.enMarcha = 0; }
    }
    // Turbo: empuja y calienta el motor.
    // El nitro no revienta el motor: si se apura del todo se corta hasta que se enfría.
    this.turboActivo = !this.roto && !this.enfriando && e.turbo && gas > 0.1 && !atras;
    let agua = 0, barroM = 0;
    for (const r of this.ruedas) { agua = Math.max(agua, r.agua); barroM += r.toca ? r.barro : 0; }
    barroM /= n;
    if (this.turboActivo) this.temp += dt * 0.185 * (1 - agua * 0.8);
    else this.temp = Math.max(0, this.temp - dt * (0.105 + barroM * 0.05 + agua * 0.7));
    if (this.temp >= 1) { this.temp = 1; this.enfriando = true; } else if (this.temp < 0.4) this.enfriando = false;
    const xr = this.rpm / corte;
    let par = 0;
    this.impulso = Math.max(0, this.impulso - dt); this.lanzado = this.turboActivo || this.impulso > 0; // nitro o carril: a la vista son lo mismo
    const lim = f.vmax * (this.impulso > 0 ? 1.24 : this.turboActivo ? 1.17 : 1) * mezclar(1, this.potencia, 0.6);
    const tope = 1 - limitar((this.vel - lim + 2.5) / 5, 0, 1);
    if (this.cambio === 0) {
      const curvaPar = Math.max(0.2, 1 - 1.5 * (xr - 0.62) ** 2) * (rpmRueda > corte ? 0 : 1);
      par = gas * f.par * curvaPar * this.potencia * (this.turboActivo ? 1.28 : 1) * (atras ? 0.8 : tope);
      par -= (1 - gas) * f.par * 0.13 * xr * limitar(Math.abs(wMed) * 0.5, 0, 1);
    }
    // Motos y quads: el morro puede subir, pero el gas se corta antes de que se ponga de pie.
    this.alzado = 0;
    if (masa < 500) {
      const tr = this.ruedas.find((q) => q.toca && q.z < 0) ?? this.ruedas.find((q) => q.toca);
      const pend = tr ? -(tr.nx * lz[0] + tr.nz * lz[2]) / Math.max(0.3, tr.ny) : 0;
      this.alzado = tr ? Math.asin(limitar(lz[1], -1, 1)) - Math.atan(pend) : 0;
      if (par > 0) par *= 1 - 0.92 * limitar((this.alzado - 0.16) / 0.3, 0, 1);
    }
    // Control de tracción: en barro (y siempre en moto) no deja que la rueda se dispare y pierda el empuje.
    if (par > 0) { let s = 0; for (const q of this.ruedas) if (q.toca && q.tira > 0) s = Math.max(s, q.sx); par *= f.dosRuedas ? 1 - 0.9 * limitar((s - 0.22) / 0.4, 0, 1) : 1 - 0.68 * limitar((s - 0.45) / 0.9, 0, 1) * barroM; }
    this.carga = gas;
    const parRueda = (par * ratio * 0.88);
    const Imotor = (0.00016 * f.par + 0.012) * ratio * ratio / this.nMotrices;

    let FX = 0, FY = 0, FZ = 0, TX = 0, TY = 0, TZ = 0;
    const fuerza = (fx, fy, fz, x, y, z) => {
      FX += fx; FY += fy; FZ += fz;
      const rx = x - com[0], ry = y - com[1], rz = z - com[2];
      TX += ry * fz - rz * fy; TY += rz * fx - rx * fz; TZ += rx * fy - ry * fx;
    };

    // 1. Contacto de cada rueda con el terreno.
    let tocan = 0;
    const L = f.recorrido;
    for (const r of this.ruedas) {
      const yMin = r.radio - this.sag; // altura del buje con la suspensión extendida
      const hx = p[0] + lx[0] * r.x + ly[0] * yMin + lz[0] * r.z;
      const hy = p[1] + lx[1] * r.x + ly[1] * yMin + lz[1] * r.z;
      const hz = p[2] + lx[2] * r.x + ly[2] * yMin + lz[2] * r.z;
      r.giro = this.giro * r.dirige * (r.z < 0 ? -1 : 1);
      const cs = Math.cos(r.giro), sn = Math.sin(r.giro);
      const fx = lz[0] * cs + lx[0] * sn, fy = lz[1] * cs + lx[1] * sn, fz = lz[2] * cs + lx[2] * sn;
      r.fx = fx; r.fy = fy; r.fz = fz;
      m.superficie(hx, hz, sup);
      r.barro = sup.barro; r.pista = sup.pista;
      r.charco = m.tema === 'caldera' ? 0 : sup.especial;
      if (m.tema === 'caldera' && sup.especial > 0.6 && hy - r.radio < m.altura(hx, hz) + 0.3) { this.lava = true; this.roto = true; }
      const hund = r.barro * 0.085 * limitar((masa / n) / (r.ancho * r.radio * 5200), 0.45, 1.5);
      r.hund = hund;
      let hondo = -1e9, bx = 0, by = 0, bz = 0;
      for (const a of MUESTRAS) {
        const s = Math.sin(a) * r.radio, c = Math.cos(a) * r.radio;
        const x = hx + fx * s - ly[0] * c, y = hy + fy * s - ly[1] * c, z = hz + fz * s - ly[2] * c, suelo = m.piso(x, z, y + 0.35), pen = suelo - (m.enEstructura ? 0 : hund) - y;
        if (pen > hondo) { hondo = pen; bx = x; by = y + pen; bz = z; }
      }
      let mejor = -1;
      if (hondo > 0) { m.piso(bx, bz, by + 0.3, nor); r.firme = m.enEstructura; mejor = (hondo * nor[1]) / Math.max(0.35, nor[0] * ly[0] + nor[1] * ly[1] + nor[2] * ly[2]); r.nx = nor[0]; r.ny = nor[1]; r.nz = nor[2]; }
      const antes = r.toca;
      if (mejor > 0 && r.firme) { r.barro = 0; r.charco = 0; r.pista = 1; }
      r.toca = mejor > 0 && ly[1] > -0.2;
      r.compBruta = mejor;
      r.agua = 0;
      const na = m.nivelAgua(hx, hz);
      if (na > -1e8) { r.agua = limitar((na - (hy - r.radio)) / (r.radio * 1.4), 0, 1); }
      if (r.toca) {
        tocan++;
        r.comp = limitar(mejor, 0, L * 1.02);
        r.px = bx; r.py = by; r.pz = bz;
        if (!antes) r.nuevo = true;
      } else {
        r.comp = Math.max(0, r.comp - dt * 4.5 * L * 2);
        r.carga = 0;
      }
    }

    // 2. Suspensión: muelle progresivo, amortiguador asimétrico, tope y barra estabilizadora.
    for (let i = 0; i < n; i++) {
      const r = this.ruedas[i];
      if (!r.toca) { r.N = 0; continue; }
      const rx = r.px - com[0], ry = r.py - com[1], rz = r.pz - com[2];
      const vx = v[0] + w[1] * rz - w[2] * ry, vy = v[1] + w[2] * rx - w[0] * rz, vz = v[2] + w[0] * ry - w[1] * rx;
      r.vcx = vx; r.vcy = vy; r.vcz = vz;
      const vn = -(vx * r.nx + vy * r.ny + vz * r.nz); // positivo al comprimir
      const u = r.comp / L;
      let N = this.kM * r.comp * (1 + 0.9 * u * u);
      N += vn * (vn > 0 ? this.cC * (1 + 0.5 * u) : this.cE);
      const topeS = r.compBruta - L * 0.86;
      if (topeS > 0) N += this.kM * 9 * topeS + Math.max(0, vn) * this.cC * 1.3;
      const par2 = !f.dosRuedas && this.ruedas[i ^ 1];
      if (par2) N += f.barra * this.kM * ((r.toca ? r.comp : 0) - (par2.toca ? par2.comp : 0));
      r.N = limitar(N, 0, masa * G * 5);
      if (r.nuevo) { r.nuevo = false; if (this.tAire > 0.25) this.aterrizaje = Math.max(this.aterrizaje, vn); }
    }

    // 3. Neumáticos y ruedas.
    const cargaRef = (masa * G) / n;
    let resbala = 0, muMoto = 0;
    // La moto se conduce en su propio plano: el suelo la sostiene y la empuja, pero no la tuerce ni la tumba.
    const plano = f.dosRuedas ? Math.hypot(lz[0], lz[2]) || 1 : 0, ladoX = plano ? lz[2] / plano : 0, ladoZ = plano ? -lz[0] / plano : 0;
    for (const r of this.ruedas) {
      const tira = r.tira > 0 ? 1 / this.nMotrices : 0;
      let T = parRueda * tira;
      if (tira) T -= (r.w - wMed) * this.f.par * 0.35; // autoblocante
      const I = r.inercia + (tira ? Imotor : 0);
      const mano = e.mano && r.mano ? f.freno * 1.6 : 0;
      const tb = f.freno * freno * (r.z > 0 ? 1.15 : 0.85) + mano;
      if (!r.toca) {
        const antes = r.w;
        r.w += (T / I) * dt;
        r.w -= Math.sign(r.w) * Math.min(Math.abs(r.w), (tb / I + 0.35 * Math.abs(r.w)) * dt);
        r.w = limitar(r.w, -400, 400);
        r.desliza *= 0.95; r.sx = 0; r.sy = 0;
        // Reacción de la rueda sobre el chasis: acelerar en el aire levanta el morro.
        const reac = -(r.w - antes) * r.inercia / dt * 1.5;
        TX += lx[0] * reac; TY += lx[1] * reac; TZ += lx[2] * reac;
        r.ang += r.w * dt;
        continue;
      }
      const N = r.N;
      if (plano) { // se quita la caída lateral del terreno, salvo que ya sea una pared
        const q = (r.nx * ladoX + r.nz * ladoZ) * (1 - limitar((Math.abs(r.nx * ladoX + r.nz * ladoZ) - 0.62) / 0.2, 0, 1)); r.nx -= ladoX * q; r.nz -= ladoZ * q; const l = Math.hypot(r.nx, r.ny, r.nz) || 1; r.nx /= l; r.ny /= l; r.nz /= l;
        const e = (r.px - com[0]) * ladoX + (r.pz - com[2]) * ladoZ; r.px -= ladoX * e; r.pz -= ladoZ * e;
      }
      // Base del contacto.
      let d = r.fx * r.nx + r.fy * r.ny + r.fz * r.nz;
      let ax = r.fx - r.nx * d, ay = r.fy - r.ny * d, az = r.fz - r.nz * d;
      const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
      const sx = r.ny * az - r.nz * ay, sy = r.nz * ax - r.nx * az, sz = r.nx * ay - r.ny * ax;
      const vx = r.vcx * ax + r.vcy * ay + r.vcz * az, vy = r.vcx * sx + r.vcy * sy + r.vcz * sz;
      // Adherencia según el firme, el neumático y la carga.
      const barro = r.barro;
      let mu = mezclar(m.mu, m.muFuera, 1 - (r.pista ?? 1));
      mu = mezclar(mu, 0.66 * f.barro, barro);
      if (barro > 0.05 && lz[1] > 0) mu *= 1 + barro * 3 * limitar(lz[1], 0, 0.4); // los tacos muerden al trepar
      mu = mezclar(mu, 0.55 * f.barro, Math.max(r.charco * 0.5, r.agua * 0.6));
      mu *= f.agarre * (1.06 - 0.1 * limitar(N / cargaRef - 0.5, 0, 2));
      if (mano) mu *= 0.86;
      const den = Math.max(Math.abs(vx), 3);
      // Control de tracción ligero.
      if (tira && T * r.sx > 0 && Math.abs(r.sx) > 0.3 && !f.dosRuedas) T *= mezclar(1, 0.42, limitar((Math.abs(r.sx) - 0.3) * 1.6, 0, 1) * this.ayuda);
      if (f.dosRuedas && tira && r.sx > 0.25) T *= 0.5;
      const sLat = -vy / den, sLon = (r.w * r.radio - vx) / den;
      const SY = f.dosRuedas ? 0.18 : SYC;
      const rho = Math.hypot(sLon / SX, sLat / SY), g = rho > 1e-4 ? curva(rho) / rho : C * B;
      const K = (mu * N * g) / (SX * den);
      // Rueda, integrada de forma implícita para que no oscile a baja velocidad.
      const D = I + dt * K * r.radio * r.radio;
      r.w = (I * r.w + dt * (T + K * r.radio * vx)) / D;
      r.w -= Math.sign(r.w) * Math.min(Math.abs(r.w), (tb * dt) / D);
      let Fx = K * (r.w * r.radio - vx);
      let Fy = ((mu * N * g) / SY) * sLat * (r.z > 0 ? LATERAL : LATERAL * (f.cola ?? 1) * (1 - 0.16 * gas * limitar(Math.abs(this.giro) * 5, 0, 1)));
      Fx = limitar(Fx, -mu * N, mu * N);
      if (plano) { muMoto += mu / tocan; Fy = 0; }
      const freL = (masa / n) * Math.abs(vy) / dt * 0.45;
      Fy = limitar(Fy, -freL, freL);
      r.sx = (r.w * r.radio - vx) / den; r.sy = sLat; r.vx = vx; r.vy = vy;
      r.desliza = Math.hypot(r.w * r.radio - vx, vy);
      resbala = Math.max(resbala, r.desliza);
      r.carga = N / cargaRef;
      r.ang += r.w * dt;
      // Resistencia a la rodadura; el barro frena más cuanto más estrecha es la rueda.
      const flota = f.crr / limitar(r.ancho * r.radio * 9 * f.barro, 0.5, 3);
      const rr = N * (0.018 + (1 - (r.pista ?? 1)) * 0.035 + barro * 0.085 * flota) * limitar(vx, -1, 1) + barro * flota * vx * masa * 0.0052;
      Fx -= rr;
      if (r.agua > 0) { Fx -= vx * Math.abs(vx) * masa * 0.0011 * r.agua + vx * masa * 0.016 * r.agua; }
      // El punto de aplicación sube un poco hacia el centro de balanceo para que no vuelque como un camión de juguete.
      const alza = f.dosRuedas ? 0.9 : 0.66;
      const cy = r.py + (com[1] - r.py) * alza;
      fuerza(r.nx * N + ax * Fx, r.ny * N + ay * Fx, r.nz * N + az * Fx, r.px, r.py, r.pz);
      fuerza(sx * Fy, sy * Fy, sz * Fy, r.px, cy, r.pz);
    }
    this.resbala = resbala;
    if (plano && !this.roto) {
      // Agarre lateral de la moto en un solo punto, el centro de masas: la lleva por donde apunta sin hacerla girar.
      // Se rompe con el freno de mano, o abriendo gas a fondo con el manillar a tope.
      if (tocan) this.muMoto = mezclar(this.muMoto ?? muMoto, muMoto, Math.min(1, dt * 8));
      const pegada = tocan ? 1 : Math.max(0, 1 - this.tAire / 0.22) * 0.5, abre = gas > 0.9 && Math.abs(e.giro) > 0.85 && this.vel > 9 ? 0.86 : 1;
      const tope = G * (0.45 + 0.55 * (this.muMoto ?? 0.9)) * f.agarre * 2.9 * pegada * (e.mano ? 0.3 : abre), vl = v[0] * ladoX + v[2] * ladoZ, fl = -masa * limitar(vl * (e.mano ? 5 : 13), -tope, tope);
      FX += ladoX * fl; FZ += ladoZ * fl;
      // Lo que se pierde al cruzar la moto se devuelve hacia delante: girar no frena.
      const fr = Math.abs(fl) * Math.min(0.5, Math.abs(vl) / Math.max(4, this.rapidez)) * 0.8 * (gas > 0.3 ? 1 : 0.4) * Math.sign(this.vel || 1); FX += (lz[0] / plano) * fr; FZ += (lz[2] / plano) * fr;
    }

    // 4. Aire, turbo y ayudas.
    const rap = this.rapidez;
    const ka = 0.6 * f.cda * rap;
    FX -= v[0] * ka; FY -= v[1] * ka; FZ -= v[2] * ka;
    if (this.turboActivo) {
      const emp = masa * f.turbo * (tocan ? 1 : 0.4) * tope;
      FX += lz[0] * emp; FY += lz[1] * emp * (tocan ? 1 : 0.4); FZ += lz[2] * emp;
    }
    if (this.impulso > 0 && this.vel > 1) { // carril de aceleración: empuja solo, sin gastar ni calentar el nitro
      const emp = masa * (6 + f.turbo * 1.15) * (tocan ? 1 : 0.25) * tope; FX += lz[0] * emp; FY += lz[1] * emp * (tocan ? 1 : 0); FZ += lz[2] * emp;
    }
    const I3 = f.inercia;
    // Par expresado como aceleración angular alrededor de los ejes del chasis.
    const girar = (cab, gui, bal) => {
      const a = cab * I3[0], b = gui * I3[1], c = bal * I3[2];
      TX += lx[0] * a + ly[0] * b + lz[0] * c; TY += lx[1] * a + ly[1] * b + lz[1] * c; TZ += lx[2] * a + ly[2] * b + lz[2] * c;
    };
    const wx = w[0] * lx[0] + w[1] * lx[1] + w[2] * lx[2], wy = w[0] * ly[0] + w[1] * ly[1] + w[2] * ly[2], wz = w[0] * lz[0] + w[1] * lz[1] + w[2] * lz[2];
    const aLat = (G * f.agarre * LATERAL * 0.95 * mezclar(1, 0.72, barroM)) / Math.max(3, Math.abs(this.vel));
    const guinada = f.dosRuedas ? (this.giro / max) * this.guinadaMoto(this.vel) * Math.sign(this.vel || 1) * (e.mano ? 1.55 : 1) : limitar((this.vel * Math.tan(this.giro)) / this.batalla, -aLat, aLat);
    if (tocan === 0) {
      this.tAire += dt;
      this.enAire = this.tAire;
      if (!this.roto && this.tAire > 0.06) {
        // En el aire se busca llegar paralelo al suelo donde se va a caer.
        const t = 0.45; m.normal(p[0] + v[0] * t, p[2] + v[2] * t, nor, 2.5); if (nor[1] < 0.75 || p[1] - m.altura(p[0], p[2]) > 14) { nor[0] = 0; nor[1] = 1; nor[2] = 0; }
        const ux = nor[0] * 0.75, uy = nor[1], uz = nor[2] * 0.75, k = f.dosRuedas ? 13 : 4.2;
        const cxx = ly[1] * uz - ly[2] * uy, cyy = ly[2] * ux - ly[0] * uz, czz = ly[0] * uy - ly[1] * ux;
        const ex = cxx * lx[0] + cyy * lx[1] + czz * lx[2], ez = cxx * lz[0] + cyy * lz[1] + czz * lz[2];
        const mandoC = -e.cabeceo * 2.6, ag = f.dosRuedas || masa < 500 ? 1.5 : 1;
        girar(ex * k - wx * 1.9 + mandoC * ag, e.giro * 0.9 * ag - wy * 0.9, ez * k * 1.25 - wz * 2.4);
      }
    } else {
      if (this.tAire > 0.25) this.ultimoVuelo = this.tAire;
      this.tAire = 0; this.enAire = 0;
      if (!f.dosRuedas) {
        // Control de estabilidad: acerca la guiñada a la que pide el volante. El freno de mano lo suelta.
        // Con gas a fondo a la salida deja que la trasera se vaya, pero solo hasta un ángulo que se puede recuperar.
        const potente = gas > 0.6 && guinada * wy > 0 ? 1 : 0, tope = e.mano ? 1.1 : 0.42 + 0.2 * potente, exceso = Math.abs(deriva) - tope;
        let k = (e.mano ? 1.7 : f.masa < 500 ? 5 : 4.2) * (Math.abs(wy) > Math.abs(guinada) && potente ? 0.32 : 1);
        let acc = (guinada * (e.mano ? 1.75 : 1) - wy) * k;
        if (exceso > 0 && this.vel > 3) acc += Math.sign(deriva) * exceso * 26 - wy * Math.min(4, exceso * 18);
        // En pleno derrape con gas se conserva parte de la velocidad, como al apoyarse en la tierra acumulada.
        if (potente && rap > 6) { const c = masa * 4.2 * Math.min(0.5, Math.abs(Math.sin(deriva))) / rap; FX += v[0] * c; FZ += v[2] * c; }
        girar(0, acc * this.ayuda * limitar(rap / 5, 0, 1), 0);
        const incl = lx[1] * nor[1] + lx[0] * nor[0] + lx[2] * nor[2];
        if (tocan < n && Math.abs(incl) > 0.35 && ly[1] > 0.1) girar(0, 0, -incl * 9 - wz * 1.5);
      }
    }
    if (f.dosRuedas && !this.roto) {
      // La inclinación es consecuencia del giro, nunca al revés: el chasis va derecho y la imagen lo tumba (flota.js).
      this.inclina = (this.inclina ?? 0) + (limitar((this.vel * guinada) / G, -1.5, 1.5) * (this.tAire < 0.3 ? 1 : 0.35) - (this.inclina ?? 0)) * Math.min(1, dt * 10);
      const derecho = Math.asin(limitar(lx[1], -1, 1)); // positivo: lado izquierdo arriba
      girar(tocan ? -(wx - guinada * lx[1]) * 1.6 : 0, 0, -derecho * 200 - wz * 30);
      // El manillar manda sobre el rumbo, también en los botes cortos entre baches.
      if (this.tAire < 0.35) TY += (guinada - w[1]) * (tocan ? 26 : 9) * I3[1];
      // Antivuelco hacia delante y contra caballitos.
      const cab = lz[1];
      if (cab < -0.6) girar(6 * (cab + 0.6) * 10, 0, 0);
    }
    if (tocan && this.alzado > 0.24) girar(Math.min(1, this.alzado - 0.24) * 42 - Math.min(0, wx) * 5, 0, 0);
    this.volcado = ly[1] < 0.35 && rap < 4 ? this.volcado + dt : 0;

    this.prev = [v[0] + (FX / masa) * dt, v[1] + (FY / masa - G) * dt, v[2] + (FZ / masa) * dt];
    this.wA = [w[0], w[1], w[2]];
    this.cuerpo.applyImpulse({ x: FX * dt, y: FY * dt, z: FZ * dt }, true);
    this.cuerpo.applyTorqueImpulse({ x: TX * dt, y: TY * dt, z: TZ * dt }, true);
  }

  destruir() { this.mundo.rapier.removeRigidBody(this.cuerpo); }
}

/** Cuaternión a partir de una base ortonormal (columnas x, y, z). */
export function cuaternion(x, y, z) {
  const t = x[0] + y[1] + z[2];
  let q;
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); q = [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s]; }
  else if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); q = [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); q = [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]; }
  return q;
}
