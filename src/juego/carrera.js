// Lógica de carrera: parrilla, progreso, posiciones, vueltas, roturas y reapariciones. Sin gráficos.
import { azar, limitar, modulo } from '../util.js';
import { construirCaminos } from '../mundo/generador.js';
import { MundoFisico, DT } from '../fisica/mundo.js';
import { Vehiculo } from '../fisica/vehiculo.js';
import { VEHICULOS, ficha } from '../fisica/fichas.js';
import { Piloto } from '../ia/piloto.js';

export const NOMBRES = ['Vega', 'Rubio', 'Salas', 'Ortuño', 'Kira', 'Bastida', 'Lobo', 'Duarte', 'Neira', 'Zamora', 'Pardo', 'Crespo'];
export const DIFICULTADES = { facil: 0.35, normal: 0.68, dificil: 1 };

export class Carrera {
  constructor(circuito, datos, { jugador = null, rivales = 9, dificultad = 'normal', vueltas = circuito.vueltas, semilla = 1 } = {}) {
    this.circuito = circuito; this.datos = datos; this.vueltas = vueltas;
    this.caminos = construirCaminos(circuito);
    this.mundo = new MundoFisico(datos, circuito.tema);
    this.tiempo = 0; this.cuenta = 3.6; this.estado = 'salida'; this.sucesos = [];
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
      this.seguimiento.push({ camino: p, i: q, d, total: q - p.n, fuera: 0, contra: 0 });
      this.corredores.push({ id: i, nombre: esJugador ? 'Tú' : nombres[k % nombres.length], jugador: !!esJugador, vuelta: 1, posicion: i + 1, tVuelta: 0, mejor: Infinity, final: null, dorsal: esJugador ? 7 : [11, 23, 34, 48, 52, 66, 71, 85, 90, 99, 13, 27][k], muertes: 0 });
      if (esJugador) this.jugador = i; else k++;
      v.cuentaAtras = 0;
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
      const iP = s.camino === p ? p.cercano(x, z, s.i) : p.idx(Math.round(s.camino.i0 + (s.i / s.camino.n) * (s.camino.i1 - s.camino.i0)));
      let cam = p, i = iP, d = p.lateral(x, z, iP), exceso = Math.hypot(x - p.x[iP], z - p.z[iP]) - p.ancho[iP];
      if (s.camino !== p) exceso = 1e9;
      for (const a of alternos) {
        if (s.camino !== a && (iP < a.i0 - 5 || iP > a.i0 + 150)) continue;
        const j = a.cercano(x, z, s.camino === a ? s.i : 0, 12, s.camino === a ? 24 : 170), e = Math.hypot(x - a.x[j], z - a.z[j]) - a.ancho[j];
        if (s.camino === a ? j < a.n - 3 && j > 1 : e < exceso - 1.5 && j > 12) { cam = a; i = j; d = a.lateral(x, z, j); exceso = e; }
      }
      if (cam === p && s.camino !== p) { i = p.cercano(x, z, s.i < 5 ? s.camino.i0 : s.camino.i1, 60, 60); d = p.lateral(x, z, i); exceso = Math.hypot(x - p.x[i], z - p.z[i]) - p.ancho[i]; }
      s.camino = cam; s.i = i; s.d = d; s.exceso = exceso;
      const prog = cam === p ? i : cam.i0 + (i / cam.n) * (cam.i1 - cam.i0);
      let avance = prog - modulo(s.total, p.n);
      if (avance > p.n / 2) avance -= p.n; else if (avance < -p.n / 2) avance += p.n;
      const antes = Math.floor(s.total / p.n);
      s.total += avance;
      const tx = cam.tx[i], tz = cam.tz[i], rumbo = v.lz[0] * tx + v.lz[2] * tz;
      s.contra = rumbo < -0.4 && v.rapidez > 4 && !v.roto ? s.contra + dt : 0;
      s.fuera = exceso > 32 || v.p[1] < this.mundo.altura(x, z) - 4 ? s.fuera + dt : 0;
      // Al vacío: muy por debajo del camino. Si ha caído sobre otra ruta, sigue por ella.
      if (v.com[1] < cam.y[i] - 7 && !v.roto) {
        if (!this.#cambiarRuta(v, s)) { if (!s.cae) { this.suceso('cae', v.id); c.muertes++; } s.cae = (s.cae ?? 0) + dt; }
      } else if (s.cae && v.com[1] > cam.y[i] - 4) s.cae = 0;
      // Mar adentro el motor se ahoga.
      s.hundido = v.com[1] < this.mundo.mar - 0.25 && !v.roto ? (s.hundido ?? 0) + dt : 0;
      if (s.hundido > 0 && s.hundido <= dt * 1.01) this.suceso('agua', v.id);
      if (this.estado !== 'carrera') continue;
      c.tVuelta += dt;
      const ahora = Math.floor(s.total / p.n);
      if (ahora > antes && ahora >= c.vuelta && c.final === null) {
        c.ultima = c.tVuelta; c.mejor = Math.min(c.mejor, c.tVuelta); c.tVuelta = 0; c.vuelta = ahora + 1;
        this.suceso('vuelta', v.id, { tiempo: c.ultima, vuelta: ahora });
        if (ahora >= this.vueltas) { c.final = this.tiempo; c.vuelta = this.vueltas; c.puesto = this.corredores.filter((o) => o.final !== null).length; this.suceso('meta', v.id, { puesto: c.puesto }); }
      }
      // Roturas y reaparición.
      if (v.roto) {
        if (!v.cuentaAtras) { v.cuentaAtras = 2.3; c.muertes++; this.suceso('explota', v.id, { boca: v.boca, lava: v.lava }); }
        v.cuentaAtras -= dt;
        if (v.cuentaAtras <= 0) this.reaparecer(v.id);
      } else if (v.volcado > 1.6 || s.fuera > 1.6 || s.cae > 1.7 || s.hundido > 1.3) this.reaparecer(v.id);
    }
    this.orden = this.corredores.map((c) => c.id).sort((a, b) => {
      const A = this.corredores[a], B = this.corredores[b];
      if (A.final !== null || B.final !== null) return (A.final ?? 1e9) - (B.final ?? 1e9);
      return this.seguimiento[b].total - this.seguimiento[a].total;
    });
    this.orden.forEach((id, k) => { this.corredores[id].posicion = k + 1; });
  }

  #cambiarRuta(v, s) {
    const { principal: p, alternos } = this.caminos, x = v.com[0], z = v.com[2]; if (!v.ruedas.some((r) => r.toca)) return false;
    for (const cam of [p, ...alternos]) {
      if (cam === s.camino) continue; const i = cam.cercanoGlobal(x, z); if (Math.hypot(x - cam.x[i], z - cam.z[i]) > cam.ancho[i] + 2 || Math.abs(v.com[1] - cam.y[i]) > 4) continue;
      const prog = cam === p ? i : cam.i0 + (i / cam.n) * (cam.i1 - cam.i0); let av = prog - modulo(s.total, p.n); if (av > p.n / 2) av -= p.n; else if (av < -p.n / 2) av += p.n;
      if (av > p.n * 0.12 || av < -p.n * 0.35) continue; s.camino = cam; s.i = i; s.total += av; s.cae = 0; return true;
    }
    return false;
  }

  reaparecer(id, atascado = false) {
    const v = this.vehiculos[id], s = this.seguimiento[id], p = this.caminos.principal; let cam = s.camino, i = s.i;
    // Un rival que falla dos veces en el mismo sitio sigue por delante, para que no se quede atascado.
    if (!this.corredores[id].jugador || this.auto) {
      s.fallos = Math.abs(s.total - (s.ultimo ?? -1e9)) < 130 ? s.fallos + 1 : atascado ? 2 : 1; s.ultimo = s.total;
      if (s.fallos >= 2) { const j = cam === p ? p.idx(i + 70) : cam.i1 + 4; s.total += cam === p ? 70 : j - (cam.i0 + (i / cam.n) * (cam.i1 - cam.i0)); cam = p; i = j; s.camino = p; s.fallos = 0; }
      this.pilotos[id].ruta = -1;
    }
    // Nunca dentro de un salto, un foso o el agua: se retrocede hasta suelo limpio.
    for (let k = 0; k < 220; k++) {
      const pos = i * cam.paso;
      if (!cam.elementos.some((e) => (e.tipo === 'salto' || e.tipo === 'vado' || e.tipo === 'rampa' || e.tipo === 'puente') && pos > e.s0 - (e.vacio || e.lanza ? 95 : e.tipo === 'puente' ? 12 : 70) && pos < e.fin + 3)) break;
      if (!cam.cerrado && i <= 6) break;
      i = cam.idx(i - 1);
    }
    let d = limitar(s.d, -cam.ancho[i] * 0.5, cam.ancho[i] * 0.5);
    // Hueco libre de otros vehículos.
    for (let k = 0; k < 8; k++) {
      const x = cam.x[i] + cam.tz[i] * d, z = cam.z[i] - cam.tx[i] * d;
      if (!this.vehiculos.some((o) => o !== v && Math.hypot(o.com[0] - x, o.com[2] - z) < 5)) break;
      i = cam.idx(i - 4); d = -d * 0.8;
    }
    v.colocar(cam.x[i] + cam.tz[i] * d, cam.z[i] - cam.tx[i] * d, Math.atan2(cam.tx[i], cam.tz[i]), this.estado === 'carrera' ? 13 : 0);
    v.cuentaAtras = 0; s.i = i; s.fuera = 0; s.cae = 0; s.hundido = 0;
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
