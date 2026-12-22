// Piloto de la IA: sigue la trazada, frena, adelanta, usa el turbo y se recupera de los errores.
import { azar, limitar, mezclar } from '../util.js';
import { tiempo, trazada, velocidades } from './linea.js';

export class Piloto {
  constructor(veh, carrera, { nivel = 0.8, semilla = 1 } = {}) {
    this.veh = veh; this.carrera = carrera; this.nivel = nivel;
    this.r = azar(semilla * 7919 + 3);
    this.agresivo = this.r(); this.valiente = this.r(); this.gusto = (this.r() - 0.5) * 2;
    this.desvio = 0; this.atasco = 0; this.marchaAtras = 0; this.ruta = -1; this.fase = this.r() * 10; this.turboHasta = 0; this.error = 0;
    this.decidida = -1;
  }

  /** Avanza `m` metros desde el seguimiento actual, entrando o saliendo de la ruta alternativa. */
  #delante(seg, m) {
    const { principal, alternos } = this.carrera.caminos;
    let cam = seg.camino, i = seg.i + m;
    if (cam === principal) {
      const a = this.ruta >= 0 ? alternos[this.ruta] : null;
      if (a) { const f = i - a.i0; if (f >= 0 && f < 170 && seg.i <= a.i0 + 140) { cam = a; i = Math.min(f, a.n - 1); } }
    } else if (i >= cam.n) { i = cam.i1 + (i - cam.n); cam = principal; }
    return [cam, cam.idx(Math.round(i))];
  }

  #elegir(k) {
    const { principal, alternos } = this.carrera.caminos, a = alternos[k], { f } = this.veh, m = this.carrera.mundo;
    const ahorro = tiempo(principal, f, m, a.i0, a.i1) - tiempo(a, f, m), valor = this.valiente + Math.max(0, this.carrera.goma(this.veh.id)) * 0.4;
    // Los pesados huyen del vacío; los valientes, y los que van perdiendo, se la juegan.
    const punt = ahorro * 0.28 - a.riesgo * (1.5 - valor * 1.7) - (f.masa > 4000 ? a.riesgo * 0.9 : 0) + (this.r() - 0.5) * 2.4;
    const siguen = this.carrera.pilotos.filter((o) => o !== this && o.ruta === k && Math.abs(this.carrera.seguimiento[o.veh.id].total - this.carrera.seguimiento[this.veh.id].total) < 260).length;
    return punt - siguen * 0.55 > 0;
  }

  actualizar(dt, reloj) {
    const v = this.veh, e = v.entrada, seg = this.carrera.seguimiento[v.id], f = v.f;
    if (v.roto) { e.gas = 0; e.freno = 0; e.turbo = false; return; }
    const { principal, alternos } = this.carrera.caminos;
    // Al acercarse a un desvío compara las rutas: lo que se tarda, lo que se arriesga y su propio carácter.
    if (seg.camino === principal && alternos.length) {
      const cerca = alternos.findIndex((a) => a.i0 - seg.i > 0 && a.i0 - seg.i < 120);
      if (cerca >= 0 && this.decidida !== cerca) { this.decidida = cerca; this.ruta = this.#elegir(cerca) ? cerca : -1; }
      if (this.decidida >= 0 && seg.i > alternos[this.decidida].i0 + 155) { this.decidida = -1; this.ruta = -1; }
    }
    const vel = Math.max(0, v.vel), [camA, iA] = this.#delante(seg, 0);
    const perfil = velocidades(camA, f, this.carrera.mundo);

    // Punto objetivo.
    const Ld = limitar(5.5 + vel * 0.52, 7, 30), [cam, i] = this.#delante(seg, Ld);
    const w = cam.ancho[i] - 1.6 - f.ruedas[0].x, lon = trazada(cam).d[i];
    let quiere = lon + this.gusto * Math.min(1.6, w * 0.2) + Math.sin(reloj * 0.23 + this.fase) * 0.7;

    // Tráfico: esquivar por el lado libre, o cerrar hueco si es agresivo.
    let frenaTrafico = 0;
    const miD = seg.d;
    for (const o of this.carrera.vehiculos) {
      if (o === v) continue;
      const dx = o.com[0] - v.com[0], dy = o.com[1] - v.com[1], dz = o.com[2] - v.com[2];
      const del = dx * v.lz[0] + dy * v.lz[1] + dz * v.lz[2], lado = dx * v.lx[0] + dy * v.lx[1] + dz * v.lx[2];
      if (del < -5 || del > 10 + vel * 0.9 || Math.abs(lado) > 6 || Math.abs(dy) > 4) continue;
      const ancho = f.ruedas[0].x + o.f.ruedas[0].x + 1.1, cierre = vel - (o.v[0] * v.lz[0] + o.v[1] * v.lz[1] + o.v[2] * v.lz[2]);
      if (del > 3 && (cierre > 0.5 || o.roto)) {
        const suyo = miD + lado, izq = suyo + ancho, der = suyo - ancho;
        const cabeI = izq < w, cabeD = der > -w;
        const elige = !cabeI ? der : !cabeD ? izq : Math.abs(izq - miD) < Math.abs(der - miD) ? izq : der;
        const peso = limitar(1.3 - del / (10 + vel * 0.9), 0, 1);
        quiere = mezclar(quiere, elige, peso);
        if (Math.abs(lado) < ancho * 0.75 && del < 6 + cierre * 1.1) frenaTrafico = Math.max(frenaTrafico, limitar(cierre * 0.08, 0, 0.6));
      } else if (del > -4 && del < 4 && Math.abs(lado) < ancho + 0.5) {
        // Rueda con rueda: empujar o apartarse.
        const pesa = f.masa / o.f.masa;
        quiere += -Math.sign(lado) * (this.agresivo > 0.72 && pesa > 0.8 ? -1.1 : 1.5);
      }
    }
    // Los carriles de aceleración tiran de quien los tiene a mano.
    for (const q of this.carrera.mundo.carriles) { const falta = q.cam === cam ? q.i - seg.i : 1e9; if (falta > -2 && falta < 70 && Math.abs(q.d - miD) < 9 && !frenaTrafico) quiere = mezclar(quiere, q.d, 0.85); }
    // Junto a un tajo o sobre una estructura no hay sitio para florituras.
    let lo = -w, hi = w; const sObj = i * cam.paso;
    for (const x of cam.elementos) {
      if (x.tipo === 'puente' && sObj > x.s0 - 16 && seg.i * cam.paso < x.fin) { const h = Math.max(0.4, x.ancho - f.ruedas[0].x - 1.1); lo = Math.max(lo, -h); hi = Math.min(hi, h); }
      else if (x.tipo === 'rampa' && sObj > x.s0 - 26 && sObj < x.fin + 8) { const h = Math.max(0.25, x.ancho / 2 - f.ruedas[0].x - 0.5); if (Math.abs(lon - x.lat) < x.ancho) { lo = x.lat - h; hi = x.lat + h; } }
      else if (x.tipo === 'precipicio' && sObj > x.s0 && sObj < x.fin) { if (x.lado <= 0) lo = Math.max(lo, -w + 1.4); if (x.lado >= 0) hi = Math.min(hi, w - 1.4); }
      else if (x.vacio && sObj > x.s0 - 30 && sObj < x.fin) { lo = Math.max(lo, -w + 2); hi = Math.min(hi, w - 2); }
    }
    quiere = limitar(quiere, lo, hi);
    this.desvio += limitar(quiere - this.desvio, -5.5 * dt, 5.5 * dt);
    const ox = cam.x[i] + cam.tz[i] * this.desvio, oz = cam.z[i] - cam.tx[i] * this.desvio;

    // Persecución pura.
    const dx = ox - v.com[0], dz = oz - v.com[2], dl = Math.hypot(dx, dz) || 1;
    const hl = Math.hypot(v.lz[0], v.lz[2]) || 1, fx = v.lz[0] / hl, fz = v.lz[2] / hl;
    const lateral = (dx * fz - dz * fx) / dl, frente = (dx * fx + dz * fz) / dl;
    const alfa = Math.atan2(lateral, frente);
    let delta = Math.atan((2 * v.batalla * Math.sin(alfa)) / dl);
    if (Math.abs(alfa) > 1.4) delta = Math.sign(alfa) * f.giro;
    const gan = 1.25;
    let giro = limitar((delta / Math.max(0.08, v.giroMaximo(vel))) * gan, -1, 1);
    if (f.dosRuedas) giro = limitar(((2 * Math.max(4, vel) * Math.sin(alfa)) / dl / Math.max(0.3, v.guinadaMoto(Math.max(4, vel)))) * 1.15, -1, 1);

    // Velocidad objetivo con goma elástica suave: compite sin hacer trampas visibles.
    const goma = this.carrera.goma(v.id);
    let vo = perfil[iA] * mezclar(0.86, 1.02, this.nivel) * (1 + goma * 0.05) * (1 + (this.valiente - 0.5) * 0.04);
    if (this.ruta >= 0 && seg.camino === principal) { // frena para el desvío antes de llegar a él
      const a = alternos[this.ruta], pa = velocidades(a, f, this.carrera.mundo), falta = a.i0 - seg.i; if (falta > -5) for (let k = 0; k < 60; k += 6) vo = Math.min(vo, Math.sqrt(pa[k] ** 2 + 9 * Math.max(0, falta + k)));
    }
    if (Math.abs(seg.d) > camA.ancho[iA] + 1) vo = Math.min(vo, 20);
    if (Math.abs(alfa) > 0.5) vo = Math.min(vo, 13);
    const vacio = camA.elementos.find((x) => (x.vacio || x.lanza) && iA * camA.paso > x.s0 - 90 && iA * camA.paso < x.fin); if (vacio) { vo = Math.max(vo, Math.min(perfil[iA], 30)); frenaTrafico = 0; if (vel < 26 && Math.abs(giro) < 0.4) this.turboHasta = reloj + 0.5; }
    v.potencia = mezclar(0.86, 1, this.nivel) * (1 + goma * 0.09);
    const dif = vo - vel;
    let gas = dif > 0 ? limitar(0.35 + dif * 0.35, 0, 1) : limitar(0.25 + dif * 0.2, 0, 1), freno = dif < -1.6 ? limitar(-dif * 0.16, 0, 1) : 0;
    if (!v.enAire) gas *= 1 - limitar((Math.abs(v.lat) - 2.5) / 8, 0, 0.7);
    if (Math.abs(alfa) > 0.7 && vel < 9) gas = Math.min(gas, 0.5);
    if (frenaTrafico) { gas *= 1 - frenaTrafico; }
    if (v.enAire) { gas = 0.25; freno = 0; giro = limitar(giro, -0.4, 0.4); }

    // Turbo: rectas, con margen de temperatura y sin salto demasiado cerca.
    if (reloj > this.turboHasta + 3.5 && dif > 5 && Math.abs(giro) < 0.35 && !camA.elementos.some((x) => x.tipo === 'precipicio' && iA * camA.paso > x.s0 - 40 && iA * camA.paso < x.fin) && v.temp < 0.35 && !v.enAire && reloj > 3 && this.r() < dt * (0.35 + this.valiente * 0.6 + Math.max(0, goma) * 0.8)) this.turboHasta = reloj + 1.4 + this.r() * 1.8;
    e.turbo = reloj < this.turboHasta && dif > 1.5 && v.temp < 0.8 && !v.enfriando && Math.abs(giro) < 0.6;

    // Si en unos segundos no ha avanzado nada, no insiste: vuelve a la pista por delante del estorbo.
    if (!this.marca || Math.abs(seg.total - this.marca[0]) > 14 || reloj < 3) this.marca = [seg.total, reloj]; else if (reloj - this.marca[1] > 7) { this.marca = null; this.carrera.reaparecer(v.id, true); return; }
    // Atascos: marcha atrás y, si no basta, reaparición.
    if (this.marchaAtras > 0) { this.marchaAtras -= dt; gas = 0; freno = 1; giro = -giro; e.turbo = false; }
    else if (Math.abs(v.vel) < 1.6 && reloj > 2) { this.atasco += dt; if (this.atasco > 1.6) { this.marchaAtras = 1.3; this.atasco = 0; this.intentos = (this.intentos ?? 0) + 1; if (this.intentos > 2) { this.intentos = 0; this.carrera.reaparecer(v.id); } } }
    else if (v.vel > 6) { this.atasco = 0; this.intentos = 0; }
    e.gas = gas; e.freno = freno; e.giro = giro; e.mano = 0; e.cabeceo = 0;
  }
}
