// Lógica de carrera: parrilla, progreso, posiciones, vueltas, roturas y reapariciones. Sin gráficos.
import { azar, limitar, modulo } from '../util.js';
import { construirCaminos } from '../mundo/generador.js';
import { MundoFisico, DT } from '../fisica/mundo.js';
import { enCarril } from '../mundo/senales.js';
import { Vehiculo } from '../fisica/vehiculo.js';
import { VEHICULOS, ficha } from '../fisica/fichas.js';
import { Piloto } from '../ia/piloto.js';

export const NOMBRES = ['Vega', 'Rubio', 'Salas', 'Ortuño', 'Kira', 'Bastida', 'Lobo', 'Duarte', 'Neira', 'Zamora', 'Pardo', 'Crespo'];
const IMPULSO = 1.15; // segundos que dura el empujón al salir de un carril de aceleración
const VUELVE = 1.4; // segundos reales desde que quedas fuera hasta que vuelves
export const DIFICULTADES = { facil: 0.35, normal: 0.68, dificil: 1 };

export class Carrera {
  constructor(circuito, datos, { jugador = null, rivales = 9, dificultad = 'normal', vueltas = circuito.vueltas, semilla = 1, lluvia = false } = {}) {
    this.circuito = circuito; this.datos = datos; this.vueltas = vueltas;
    this.caminos = construirCaminos(circuito);
    this.mundo = new MundoFisico(datos, circuito.tema, lluvia); this.lluvia = lluvia; this.mundo.senalizar(this.caminos);
    this.tiempo = 0; this.cuenta = 3.6; this.estado = 'salida'; this.sucesos = []; this.ritmo = 1; // ritmo: cámara lenta que aplica quien dibuja
    this.vehiculos = []; this.pilotos = []; this.seguimiento = []; this.corredores = [];
    const r = azar(semilla * 101 + 7), nivel = DIFICULTADES[dificultad];
    const clases = barajarClases(rivales, r, jugador), nombres = [...NOMBRES].sort(() => r() - 0.5);
    const total = rivales + (jugador ? 1 : 0), p = this.caminos.principal;
    let k = 0;
    for (let i = 0; i < total; i++) {
      const esJugador = jugador && i === total - 1, f = esJugador ? ficha(jugador) : ficha(clases[k]);
      const v = new Vehiculo(this.mundo, f, i);
      // Parrilla de dos en dos, por delante de la línea hacia atrás.
      const fila = i >> 1, lado = i & 1 ? -1 : 1, q = p.idx(-9 - fila * 11 - (i & 1) * 3), d = lado * p.ancho[q] * 0.42;
      v.colocar(p.x[q] + p.tz[q] * d, p.z[q] - p.tx[q] * d, Math.atan2(p.tx[q], p.tz[q]), 0, 0.08);
      this.vehiculos.push(v);
      this.pilotos.push(new Piloto(v, this, { nivel: limitar(nivel + (r() - 0.5) * 0.22, 0, 1.08), semilla: semilla * 31 + i }));
      this.seguimiento.push({ camino: p, i: q, d, total: q - p.n, exceso: 0, contra: 0, vuelve: 0 });
      this.corredores.push({ id: i, nombre: esJugador ? 'Tú' : nombres[k % nombres.length], jugador: !!esJugador, vuelta: 1, posicion: i + 1, tVuelta: 0, mejor: Infinity, final: null, dorsal: esJugador ? 7 : [11, 23, 34, 48, 52, 66, 71, 85, 90, 99, 13, 27][k], muertes: 0 });
      if (esJugador) this.jugador = i; else k++;
    }
    if (jugador) this.auto = false;
    this.orden = this.corredores.map((c) => c.id);
  }

  /** Diferencia con el jugador en rango [-1, 1]: positiva si va por detrás. */
  goma(id) {
    if (this.jugador === undefined) return 0;
    const dif = this.seguimiento[this.jugador].total - this.seguimiento[id].total;
    return limitar(dif / 160, -1, 1);
  }

  suceso(tipo, id, datos) { this.sucesos.push({ tipo, id, ...datos }); }

  paso() {
    const dt = DT;
    if (this.estado === 'salida') {
      const antes = Math.ceil(this.cuenta);
      this.cuenta -= dt;
      const ahora = Math.ceil(this.cuenta);
      if (ahora !== antes && ahora >= 0 && ahora <= 3) this.suceso(ahora === 0 ? 'ya' : 'cuenta', -1, { n: ahora });
      if (this.cuenta <= 0) this.estado = 'carrera';
    } else this.tiempo += dt;
    const parado = this.estado === 'salida';
    this.turno = ((this.turno ?? 0) + 1) % 4;
    for (const v of this.vehiculos) {
      const c = this.corredores[v.id];
      if (!parado && v.id % 4 === this.turno && (!c.jugador || this.auto || c.final !== null)) {
        this.pilotos[v.id].actualizar(dt * 4, this.tiempo);
        if (c.final !== null) { v.entrada.turbo = false; v.entrada.gas *= 0.55; }
      }
      if (parado) {
        if (!c.jugador) v.entrada.gas = 0.5 + 0.5 * Math.sin(this.cuenta * 5 + v.id * 2);
        // Freno de salida: motor revolucionado sin transmitir par.
        const g = v.entrada.gas; v.entrada.gas = 0; const mano = v.entrada.mano; v.entrada.mano = 1; v.entrada.freno = 0;
        v.paso(dt); v.entrada.gas = g; v.entrada.mano = mano;
        v.rpm += (v.f.rpm[0] + g * (v.f.rpm[1] * 0.8 - v.f.rpm[0]) - v.rpm) * dt * 9;
        v.carga = g;
      } else v.paso(dt);
    }
    this.mundo.paso();
    if (this.turno === 0) this.#progreso(dt * 4);
  }

  #progreso(dt) {
    const { principal: p, alternos } = this.caminos;
    for (const v of this.vehiculos) {
      const s = this.seguimiento[v.id], c = this.corredores[v.id], x = v.com[0], z = v.com[2];
      this.#situar(v, s);
      const cam = s.camino, i = s.i, prog = this.#indice(cam, i);
      let avance = prog - modulo(s.total, p.n);
      if (avance > p.n / 2) avance -= p.n; else if (avance < -p.n / 2) avance += p.n;
      const antes = Math.floor(s.total / p.n);
      s.total += avance;
      const tx = cam.tx[i], tz = cam.tz[i], rumbo = v.lz[0] * tx + v.lz[2] * tz;
      s.contra = rumbo < -0.4 && v.rapidez > 4 && !v.roto ? s.contra + dt : 0;
      if (this.estado !== 'carrera') continue;
      c.tVuelta += dt;
      const ahora = Math.floor(s.total / p.n);
      if (ahora > antes && ahora >= c.vuelta && c.final === null) {
        c.ultima = c.tVuelta; c.mejor = Math.min(c.mejor, c.tVuelta); c.tVuelta = 0; c.vuelta = ahora + 1;
        this.suceso('vuelta', v.id, { tiempo: c.ultima, vuelta: ahora });
        if (ahora >= this.vueltas) { c.final = this.tiempo; c.vuelta = this.vueltas; c.puesto = this.corredores.filter((o) => o.final !== null).length; this.suceso('meta', v.id, { puesto: c.puesto }); }
      }
      const carril = v.enAire || v.roto ? null : enCarril(this.mundo.carriles, x, z); if (carril) { if (v.impulso < 0.3) this.suceso('carril', v.id); v.impulso = IMPULSO; }
      this.#baja(v, s, c, dt);
    }
    this.orden = this.corredores.map((c) => c.id).sort((a, b) => {
      const A = this.corredores[a], B = this.corredores[b];
      if (A.final !== null || B.final !== null) return (A.final ?? 1e9) - (B.final ?? 1e9);
      return this.seguimiento[b].total - this.seguimiento[a].total;
    });
    this.orden.forEach((id, k) => { this.corredores[id].posicion = k + 1; });
  }

  /** Índice equivalente en la pista principal. */
  #indice(cam, i) { return cam === this.caminos.principal ? i : cam.i0 + (i / cam.n) * (cam.i1 - cam.i0); }

  /**
   * En qué ruta va y por dónde. Cada poco compara todas las rutas, no solo la que llevaba: quien corta campo a través
   * hacia un atajo, o se sale de él a medias, pasa a contar por la que tiene más cerca.
   */
  #situar(v, s) {
    const { principal: p, alternos } = this.caminos, x = v.com[0], z = v.com[2], y = v.com[1];
    const nota = (cam, i) => Math.max(0, Math.hypot(x - cam.x[i], z - cam.z[i]) - cam.ancho[i]) + Math.max(0, Math.abs(y - cam.y[i]) - 2.5) * 1.3;
    let cam = s.camino, i = cam.cercano(x, z, s.i, 12, 26), mejor = nota(cam, i);
    if (cam !== p && i > cam.n - 4) { cam = p; i = p.cercano(x, z, s.camino.i1, 60, 60); mejor = nota(p, i); }
    s.revisa = (s.revisa ?? v.id) + 1;
    if (s.revisa % 5 === 0 || mejor > 3) {
      const aqui = this.#indice(cam, i), n = p.n; let ventaja = 1.5;
      for (const o of [p, ...alternos]) {
        // Solo tramos de carrera cercanos: caer en otra parte del circuito no regala media vuelta.
        const centro = o === p ? aqui : limitar(((modulo(aqui - o.i0 + n / 2, n) - n / 2) / (o.i1 - o.i0)) * o.n, 0, o.n - 1), margen = Math.round(n * 0.07);
        if (o !== p) { const k = modulo(aqui - o.i0 + n / 2, n) - n / 2; if (k < -margen || k > o.i1 - o.i0 + margen) continue; }
        const j = o.cercano(x, z, Math.round(centro), margen, Math.round(n * 0.11)), q = nota(o, j);
        if (o !== p && (j < 10 || j > o.n - 6) && cam !== o) continue; // en los empalmes manda la principal
        if (q < mejor - ventaja) { cam = o; i = j; mejor = q; ventaja = 0; }
      }
    }
    s.camino = cam; s.i = i; s.d = cam.lateral(x, z, i); s.exceso = Math.hypot(x - cam.x[i], z - cam.z[i]) - cam.ancho[i];
  }

  /** Todo lo que te saca de la carrera: explotar, caer al vacío o al mar, volcar y perderse. Siempre se tarda lo mismo en volver. */
  #baja(v, s, c, dt) {
    const real = dt / this.ritmo; // la cámara lenta no alarga la espera
    if (s.vuelve > 0) { if ((s.vuelve -= real) <= 0) this.reaparecer(v.id); return; }
    const fuera = (tipo, datos) => { s.vuelve = VUELVE; c.muertes++; this.suceso(tipo, v.id, datos); };
    if (v.roto) return fuera('explota', { boca: v.boca, lava: v.lava });
    // Al vacío: sin suelo bajo las ruedas (o rodando por un cortado) y ya muy por debajo de cualquier ruta cercana.
    const y = v.com[1], apoyado = v.ruedas.some((r) => r.toca && r.ny > 0.62);
    if (apoyado) { s.apoyo = (s.apoyo ?? 0) + dt; if (s.apoyo > 0.2) s.alto = y; } else { s.apoyo = 0; s.alto = Math.max(s.alto ?? y, y); }
    if (s.alto - y > 6 && s.camino.y[s.i] - y > 6) return fuera('cae');
    if (y < this.mundo.mar - 0.25) return fuera('agua');
    s.volcado = v.ly[1] < 0.35 && v.rapidez < 4 ? (s.volcado ?? 0) + real : 0; if (s.volcado > 1) return fuera('vuelca');
    // Perdido: muy lejos de todas las rutas. Se avisa y se dan unos segundos para volver por las buenas.
    const lejos = s.exceso > 42 || (s.camino.y[s.i] - y > 9 && s.exceso > 6); s.perdido = lejos ? (s.perdido ?? 0) + real : 0;
    if (lejos && s.perdido <= real * 1.01) this.suceso('perdido', v.id); if (s.perdido > 5) this.reaparecer(v.id);
  }

  reaparecer(id, atascado = false) {
    const v = this.vehiculos[id], s = this.seguimiento[id], p = this.caminos.principal; let cam = s.camino, i = s.i;
    // Un rival que falla dos veces en el mismo sitio sigue por delante, para que no se quede atascado.
    if (!this.corredores[id].jugador || this.auto) {
      s.fallos = Math.abs(s.total - (s.ultimo ?? -1e9)) < 130 ? s.fallos + 1 : atascado ? 2 : 1; s.ultimo = s.total;
      if (s.fallos >= 2) { const j = cam === p ? p.idx(i + 70) : cam.i1 + 4; s.total += cam === p ? 70 : j - this.#indice(cam, i); cam = p; i = j; s.camino = p; s.fallos = 0; }
      this.pilotos[id].ruta = -1;
    }
    // Nunca hacia atrás: si ha caído en un salto, un vado o un puente, vuelve al otro lado.
    const estorba = (e, pos) => ['salto', 'vado', 'rampa', 'puente'].includes(e.tipo) && pos > e.s0 - 9 && pos < e.fin + 4;
    for (let k = 0; k < 400; k++) {
      if (!cam.elementos.some((e) => estorba(e, i * cam.paso))) break;
      if (!cam.cerrado && i >= cam.n - 6) { i = cam.i1; cam = p; continue; }
      i = cam.idx(i + 1);
    }
    let d = limitar(s.d, -cam.ancho[i] * 0.5, cam.ancho[i] * 0.5);
    // Hueco libre de otros vehículos.
    for (let k = 0; k < 8; k++) {
      const x = cam.x[i] + cam.tz[i] * d, z = cam.z[i] - cam.tx[i] * d;
      if (!this.vehiculos.some((o) => o !== v && Math.hypot(o.com[0] - x, o.com[2] - z) < 5)) break;
      d = -d * 0.8 + (k % 2 ? 2.4 : -2.4); d = limitar(d, -cam.ancho[i] * 0.6, cam.ancho[i] * 0.6);
    }
    // Si lo siguiente es un salto sobre el vacío, se sale ya con carrerilla.
    const pos = i * cam.paso, salto = cam.elementos.some((e) => (e.vacio || e.lanza) && e.s0 > pos - 5 && (e.vacio ? e.s0 : e.fin) - pos < 100);
    v.colocar(cam.x[i] + cam.tz[i] * d, cam.z[i] - cam.tx[i] * d, Math.atan2(cam.tx[i], cam.tz[i]), this.estado !== 'carrera' ? 0 : salto ? 27 : 15);
    Object.assign(s, { camino: cam, i, d, exceso: 0, vuelve: 0, alto: v.com[1], apoyo: 0, volcado: 0, perdido: 0 });
    this.pilotos[id].desvio = d; this.pilotos[id].atasco = 0;
    this.suceso('reaparece', id);
  }

  destruir() { this.mundo.destruir(); }
}

function barajarClases(n, r, jugador) {
  // Modelos variados de todas las clases, con al menos un rival de la tuya y de nivel no muy lejano.
  const yo = jugador ? ficha(jugador) : null, mezcla = (l) => l.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), lista = [];
  const cerca = VEHICULOS.filter((v) => !yo || v.nivel <= yo.nivel + 6); if (yo) lista.push(mezcla(cerca.filter((v) => v.clase === yo.clase))[0].id);
  while (lista.length < n) for (const c of mezcla([...new Set(VEHICULOS.map((v) => v.clase))])) if (lista.length < n) { const l = mezcla(cerca.filter((v) => v.clase === c)); lista.push((l.find((v) => !lista.includes(v.id)) ?? l[0]).id); }
  return mezcla(lista);
}
