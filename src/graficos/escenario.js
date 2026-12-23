// Une el mundo generado con lo que se ve: luces, terreno, vehículos, efectos de barro y cámara.
import * as THREE from 'three';
import { U } from './comun.js';
import { TEMAS } from './temas.js';
import { archivosSuelo, crearTexturasSuelo, crearAtlas } from './texturas.js';
import { adelantar, imagen } from './cargar.js';
import { crearCielo } from './cielo.js';
import { Terreno } from './terreno.js';
import { Huellas } from './huellas.js';
import { Decorado, cargarDecorado } from './decorado.js';
import { crearAgua } from './agua.js';
import { crearMar } from './mar.js';
import { Lluvia } from './lluvia.js';
import { crearPantallas } from './pantallas.js';
import { Particulas } from './particulas.js';
import { Post } from './post.js';
import { CocheVisual, crearBrazos, cargarModelo, COLORES } from './flota.js';
import { alturaEn, construirCaminos, direccionSol } from '../mundo/generador.js';
import { amortiguar, limitar } from '../util.js';

export const CALIDADES = {
  baja: { huella: 4096, malla: 64, reflejos: 0, matas: 0, particulas: 0.5, sombra: 1024, escala: 0.62, minima: 0.42, movimiento: false, rayos: false, contacto: false, textura: 512, pinos: 20, cielo: 512, rivales: 7 },
  media: { huella: 4096, malla: 96, reflejos: 0.3, matas: 6500, particulas: 0.85, sombra: 1536, pinos: 45, escala: 0.75, minima: 0.45, movimiento: true, rayos: true, textura: 1024, cielo: 1024, rivales: 9 },
  alta: { huella: 8192, malla: 128, reflejos: 0.5, matas: 15000, particulas: 1.3, sombra: 2048, pinos: 70, escala: 0.88, minima: 0.55, movimiento: true, rayos: true, textura: 2048, cielo: 2048, rivales: 11 },
};
const az = (a, b) => a + Math.random() * (b - a);
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();

export class Escenario {
  constructor(renderer, idCalidad) {
    this.r = renderer; this.q = CALIDADES[idCalidad]; this.escena = new THREE.Scene(); this.camara = new THREE.PerspectiveCamera(62, 1, 0.2, 3000);
    this.atlas = crearAtlas(renderer); this.post = new Post(renderer, { movimiento: this.q.movimiento, rayos: this.q.rayos, contacto: this.q.contacto !== false, reflejos: this.q.reflejos, atlas: this.atlas });
    this.luz = new THREE.DirectionalLight(0xffffff, 1); this.luz.castShadow = true; const s = this.luz.shadow; s.mapSize.setScalar(this.q.sombra); s.camera.near = 1; s.camera.far = 260; s.bias = -0.0009; s.normalBias = 0.1; s.radius = 2.2;
    this.escena.add(this.luz, this.luz.target); this.brazos = crearBrazos(12 * 6 * 3); this.escena.add(this.brazos);
    this.coches = []; this.cam = { giro: 0, pos: new THREE.Vector3(), mira: new THREE.Vector3(), fov: 62, sacude: 0, modo: 0, dist: 1 }; this.reloj = 0; U.uTiempo.value = 0;
    U.tNubes.value = this.atlas.sombraNubes; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  /** Pide las fotos del circuito por adelantado, mientras se genera el terreno. */
  static precargar({ tema }) { adelantar([`cielo/${tema}.webp`, ...archivosSuelo(TEMAS[tema]).flat()]); }

  /** Compila los sombreadores antes de enseñar la carrera: si no, el primer coche o árbol nuevo da un tirón. */
  async compilar() {
    if (this.lluvia) this.lluvia.grupo.visible = this.llueve;
    const r = this.r, antes = r.getRenderTarget(); r.setRenderTarget(this.post.escena ?? null);
    try { await r.compileAsync(this.escena, this.camara); if (this.llueve) await r.compileAsync(this.encima, this.camara); } finally { r.setRenderTarget(antes); }
  }

  /** Cambia entre sol y lluvia: cielo, luz, niebla y suelo mojado. */
  async clima(lluvia) {
    if (!this.terreno || this.llueve === lluvia) return; const t = this.tema, viejo = this.cielo, cielo = await crearCielo(this.r, t, this.sol, this.idTema, this.q.cielo, lluvia ? 1 : 0);
    this.cielo = cielo; this.escena.background = cielo.fondo; this.escena.environment = cielo.ambiente; U.tBruma.value = cielo.bruma; viejo.liberar(); this.#luz(lluvia);
  }
  #luz(lluvia) {
    const t = this.tema, k = lluvia ? 0.13 : 1.22, g = t.gris ?? [0.4, 0.45, 0.5], c = lluvia ? [0.86, 0.94, 1] : t.sol; this.llueve = lluvia;
    U.uSolColor.value.setRGB(...c).multiplyScalar(t.solFuerza * k); this.luz.color.setRGB(...c); this.luz.intensity = t.solFuerza * k; this.escena.environmentIntensity = this.ambiente = t.ambiente * (lluvia ? 1.75 : 0.8); this.escena.backgroundIntensity = 1;
    U.uNiebla.value.setRGB(...(lluvia ? g.map((x) => x * 0.95) : t.niebla)); U.uNieblaSol.value.setRGB(...(lluvia ? g.map((x) => x * 1.1) : t.nieblaSol)); U.uNieblaDens.value = t.densidad * (lluvia ? 1.3 : 1) + (lluvia ? 0.0003 : 0); U.uLluvia.value = lluvia ? 1 : 0; U.uNubes.value = lluvia ? 0 : t.sombraNubes ?? 0.6;
    this.lluvia.grupo.visible = lluvia; this.lluvia.u.uLuz.value.setRGB(...g.map((x) => Math.max(0.42, x * 1.35))); this.part.ambiente(lluvia ? g : t.medio); this.post.conRayos = this.q.rayos && !lluvia; this.mojado = lluvia ? 1 : 0; this.post.luzMedia(t.luzMedia * (lluvia ? 0.78 : 1));
  }

  async montar(circuito, datos) {
    this.desmontar(); const id = circuito.tema, t = (this.tema = TEMAS[id]), r = this.r; this.idTema = id; this.datos = datos;
    const sol = (this.sol = new THREE.Vector3(...direccionSol(circuito)));
    U.uSol.value.copy(sol); U.uSolColor.value.setRGB(...t.sol).multiplyScalar(t.solFuerza); U.uNiebla.value.setRGB(...t.niebla); U.uNieblaSol.value.setRGB(...t.nieblaSol); U.uNieblaDens.value = t.densidad; U.uNieblaCaida.value = t.caida; U.uBarroColor.value.setRGB(...t.barro);
    this.luz.shadow.normalBias = 0.09 + 0.3 * Math.max(0, 0.45 - sol.y); this.luz.color.setRGB(...t.sol); this.luz.intensity = t.solFuerza;
    const [cielo, texturas, matDec] = await Promise.all([crearCielo(r, t, sol, id, this.q.cielo), crearTexturasSuelo(r, t, this.q.textura), cargarDecorado(t, id)]), [oxido, oxidoN, oxidoA] = await Promise.all([imagen('hoja/rusty_metal_02_c.webp', { repetir: true }), imagen('hoja/rusty_metal_02_n.webp', { repetir: true, dato: true }), imagen('hoja/rusty_metal_02_arm.jpg', { repetir: true, dato: true })]); const carteles = await crearPantallas(construirCaminos(circuito), (x, z) => alturaEn(datos.H, x, z), { oxido, oxidoN, oxidoA }); this.desmontar(); this.carteles = carteles; this.escena.add(carteles.grupo);
    this.cielo = cielo; this.escena.background = this.cielo.fondo; this.escena.environment = this.cielo.ambiente; U.tBruma.value = cielo.bruma; this.escena.environmentIntensity = t.ambiente;
    this.texturas = texturas; this.huellas = new Huellas(r, this.q.huella);
    this.terreno = new Terreno(r, datos, t, id, this.texturas, this.huellas, { n: this.q.malla }); this.escena.add(this.terreno.grupo);
    this.decorado = new Decorado(datos, t, id, matDec, this.q); if (this.decorado.controlMatas) this.decorado.controlMatas.value = this.terreno.control; this.escena.add(this.decorado.grupo);
    this.agua = crearAgua(datos.aguas, t); this.escena.add(this.agua.grupo); if (datos.mar !== undefined) { this.mar = crearMar(r, datos.mar, t); this.escena.add(this.mar.grupo); }
    this.part = new Particulas(this.atlas, t, this.q.particulas); this.escena.add(this.part.grupo); this.lluvia ??= new Lluvia(this.q.particulas); this.encima ??= new THREE.Scene(); this.encima.add(this.lluvia.grupo); this.#luz(false); this.post.tema(t); this.post.limpiarLente();
    // De noche, los faros del jugador iluminan la pista.
    if (id === 'caldera') { this.faro ??= new THREE.SpotLight(0xffe2b8, 900, 95, 0.5, 0.75, 1.55); this.escena.add(this.faro, this.faro.target); } else if (this.faro) { this.escena.remove(this.faro, this.faro.target); }
    this.barroC = t.barro.map((c) => c * 0.95); this.polvoC = t.polvo; this.salpica = t.agua ? 0.4 : 1; this.aguaC = t.agua ?? t.barro.map((c) => c * 1.2 + 0.16);
  }

  desmontar() {
    if (!this.terreno) return; this.quitarCoches();
    this.escena.remove(this.terreno.grupo, this.decorado.grupo, this.agua.grupo, this.part.grupo, this.carteles.grupo);
    if (this.mar) { this.escena.remove(this.mar.grupo); this.mar.liberar(); this.mar = null; }
    for (const k of ['carteles', 'terreno', 'decorado', 'agua', 'part', 'huellas', 'texturas', 'cielo']) { this[k].liberar(); this[k] = null; }
  }

  async ponerCoches(carrera, colorJugador = 0) {
    this.quitarCoches(); this.carrera = carrera; let k = 0;
    const mod = await Promise.all(carrera.vehiculos.map((v) => cargarModelo(v.f.id)));
    carrera.vehiculos.forEach((v, i) => {
      const c = carrera.corredores[i]; if (!c.jugador && k === colorJugador) k++;
      const coche = new CocheVisual(mod[i], v.f, { colores: COLORES[c.jugador ? colorJugador : k++ % COLORES.length], dorsal: c.dorsal, nombre: c.jugador ? v.f.nombre : c.nombre, tema: this.tema, semilla: c.jugador ? colorJugador + 3 : c.dorsal });
      this.coches.push(coche); coche.u.uIdCoche.value = this.coches.length; this.escena.add(coche.grupo); coche.poner(v, 1);
    });
  }
  /** Coloca un vehículo parado en la recta de salida para el garaje. */
  async exponer(circuito, datos, f, color) {
    const piezas = await cargarModelo(f.id); if (this.carrera || !this.terreno) return null; this.quitarCoches();
    const p = (this.caminosMuestra?.id === circuito.id ? this.caminosMuestra : (this.caminosMuestra = { id: circuito.id, ...construirCaminos(circuito) })).principal, k = p.idx(-26), x = p.x[k], z = p.z[k], rumbo = Math.atan2(p.tx[k], p.tz[k]);
    const h = (a, b) => alturaEn(datos.H, a, b), e = 1.2, n = V1.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rumbo)).toArray(), y = h(x, z) - 0.02;
    const c = new CocheVisual(piezas, f, { colores: COLORES[color], dorsal: 7, nombre: f.nombre, tema: this.tema, semilla: color + 3 }); c.u.uBarro.value = 0.3; this.coches.push(c); this.escena.add(c.grupo);
    c.poner({ p: [x, y, z], pA: [x, y, z], q, qA: q, ruedas: f.ruedas.map((r) => ({ ...r, comp: c.sag, ang: 0.4, giro: r.dirige * 0.32 })) }, 1); c.ruedas.forEach((w) => { w.y = w.r.radio; w.g.position.y = w.y; }); this.brazos.count = c.brazos(this.brazos, 0); this.brazos.instanceMatrix.needsUpdate = true;
    return Object.assign(c, { rumbo });
  }
  quitarCoches() { for (const c of this.coches) { c.recomponer(this.escena); this.escena.remove(c.grupo); c.liberar(); } this.coches.length = 0; this.brazos.count = 0; this.carrera = null; }

  reaparecido(id) { this.coches[id].recomponer(this.escena); this.carrera.vehiculos[id].ruedas.forEach((r) => { r.huella = null; }); }

  explosion(id) {
    const v = this.carrera.vehiculos[id], c = v.com, p = this.part; this.coches[id].explotar(v, this.escena, (x, z) => this.carrera.mundo.altura(x, z));
    const m = Math.min(1.6, 0.75 + v.f.masa / 5000);
    for (let i = 0; i < 26; i++) p.nube([c[0] + az(-0.8, 0.8), c[1] + az(-0.2, 0.7), c[2] + az(-0.8, 0.8)], [v.v[0] * 0.5 + az(-7, 7), az(0, 7), v.v[2] * 0.5 + az(-7, 7)], az(0.45, 1.1), 0.5 * m, az(1.8, 3.8) * m, [1, 1, 1], 0.95, 2);
    for (let i = 0; i < 22; i++) p.nube([c[0] + az(-1, 1), c[1] + az(0, 1), c[2] + az(-1, 1)], [v.v[0] * 0.3 + az(-3, 3), az(1, 5), v.v[2] * 0.3 + az(-3, 3)], az(2, 4.6), 0.8 * m, az(3, 6.5) * m, [0.045, 0.04, 0.04], 0.85, 1);
    for (let i = 0; i < 90; i++) p.terron([c[0], c[1], c[2]], [v.v[0] * 0.4 + az(-13, 13), az(3, 15), v.v[2] * 0.4 + az(-13, 13)], az(0.8, 1.8), az(0.03, 0.14), i % 3 ? [0.03, 0.028, 0.028] : this.barroC, 0.3);
    const d = V1.set(...c).distanceTo(this.camara.position); this.cam.sacude = Math.max(this.cam.sacude, limitar(1.4 - d / 40, 0, 1)); if (d < 22) for (let i = 0; i < 6; i++) this.post.mancha(az(-1, 1), az(-1, 1), az(0.05, 0.2), 0.9);
  }

  /** Barro, polvo, agua, roderas y suciedad de un vehículo. */
  #efectos(v, coche, dt) {
    const p = this.part, d = V1.set(...v.com).distanceTo(this.camara.position), lod = limitar(46 / (d + 8), 0, 1) * this.part.cantidad, mundo = this.carrera.mundo;
    const f = v.lz, l = v.lx, vel = v.rapidez, u = coche.u; if (d > 190) return; let sucio = 0, lava = 0;
    const esJ = v.id === this.foco;
    for (const r of v.ruedas) {
      if (!r.toca) { r.huella = null; continue; }
      const seco = (1 - r.barro) * (1 - this.mojado), des = r.desliza, masa = Math.min(1.7, 0.55 + r.ancho * 1.9);
      if (d < 130) this.huellas.tramo(r, r.px, r.pz, r.ancho * 0.5 + 0.03, limitar(0.3 + r.barro * 0.65 + des * 0.05, 0, 0.95) * limitar(r.carga, 0.4, 1), dt);
      sucio += r.barro * vel * 0.0011 * dt + seco * vel * 0.00006 * dt; lava = Math.max(lava, r.agua);
      const base = [r.px - f[0] * r.radio * 0.55, r.py + 0.06, r.pz - f[2] * r.radio * 0.55], sentido = r.w >= 0 ? -1 : 1;
      // Terrones que lanza la rueda.
      const nB = (r.barro > 0.12 ? r.barro * (des * 13 + vel * 4.2) : (des > 1.5 ? des * 1.8 : 0)) * masa * lod * dt * (r.agua > 0.25 ? 0.3 : 1); let n = (nB * (this.salpica < 1 ? 0.3 : this.idTema === 'jungla' ? 0.5 : 1) + Math.random()) | 0;
      const lanza = Math.min(17, des * 0.62 + vel * 0.2);
      for (; n > 0; n--) {
        const abre = az(-0.16, 0.16), sube = az(0.18, 0.75), k = lanza * az(0.35, 1.1);
        p.terron([base[0] + l[0] * az(-0.5, 0.5) * r.ancho, base[1], base[2] + l[2] * az(-0.5, 0.5) * r.ancho],
          [v.v[0] * 0.42 + (f[0] * sentido + l[0] * abre) * k, k * sube + az(0.6, 2.4), v.v[2] * 0.42 + (f[2] * sentido + l[2] * abre) * k], az(0.55, 1.25), (Math.random() < 0.4 ? az(0.1, 0.26) : az(0.02, 0.07)) * masa, r.barro > 0.12 ? this.barroC : this.polvoC.map((c) => c * 0.5), r.barro > 0.12 ? 0.9 : 0.1);
        if (r.barro > 0.4 && Math.random() < 0.09) this.huellas.salpicadura(base[0] + f[0] * sentido * az(1, 5) + az(-1, 1), base[2] + f[2] * sentido * az(1, 5) + az(-1, 1), az(0.08, 0.28), 0.7);
      }
      // Rociada fina de barro.
      if (r.barro > 0.3 && (vel > 7 || des > 3) && Math.random() < (vel * 0.75 + des * 2.4) * lod * dt * masa * r.barro) p.nube([base[0], base[1] + 0.15, base[2]], [v.v[0] * 0.5 + f[0] * sentido * lanza * 0.3 + az(-1, 1), az(0.8, 2.6), v.v[2] * 0.5 + f[2] * sentido * lanza * 0.3 + az(-1, 1)], az(0.35, 0.85), 0.2, az(0.8, 1.7) * masa, this.barroC.map((c) => c * 1.5), 0.62);
      // Polvo en firme seco.
      if (seco > 0.45 && r.agua < 0.05 && vel + des > 5 && Math.random() < (vel * 0.2 + des * 1.1) * lod * dt * masa * seco) p.nube([base[0], base[1] + 0.1, base[2]], [v.v[0] * 0.28 + az(-1, 1), az(0.3, 1.5), v.v[2] * 0.28 + az(-1, 1)], az(1.1, 2.6), 0.25, az(1.3, 3) * masa, this.polvoC, limitar(0.14 + des * 0.025 + vel * 0.005, 0, 0.42) * (esJ ? 0.6 : 1));
      // Agua y charcos.
      const agua = Math.max(r.agua, r.charco * 0.55, this.mojado * 0.3);
      if (agua > 0.12 && vel > 3) {
        let m = (agua * vel * 4.2 * masa * lod * dt + Math.random()) | 0;
        for (; m > 0; m--) { const s = Math.random() < 0.5 ? 1 : -1, k = vel * az(0.12, 0.42); p.terron([r.px, r.py + 0.1, r.pz], [v.v[0] * az(0.4, 0.8) + l[0] * s * k, vel * az(0.12, 0.4) + 1, v.v[2] * az(0.4, 0.8) + l[2] * s * k], az(0.5, 1), az(0.015, 0.05), this.aguaC, 1.6); }
        if (Math.random() < agua * vel * 0.9 * lod * dt * this.salpica) p.nube([r.px, r.py + 0.25, r.pz], [v.v[0] * 0.6 + az(-2, 2), vel * 0.16 + 1, v.v[2] * 0.6 + az(-2, 2)], az(0.4, 0.9), 0.3, az(1.2, 2.4), this.aguaC.map((c) => c * (this.salpica < 1 ? 1.1 : 1.5)), 0.42 * (this.salpica < 1 ? 0.55 : 1));
        if (esJ && vel > 10 && Math.random() < dt * agua * vel * 0.35) this.post.mancha(az(-1, 1), az(-1, 0.9), az(0.03, 0.09), 0.8, r.agua > 0.2 ? 1 : 0);
      }
    }
    // Caída de un salto.
    if (v.aterrizaje > 2.2) {
      const g = limitar(v.aterrizaje / 9, 0.2, 1.3), ba = v.ruedas.reduce((s, r) => s + r.barro, 0) / v.ruedas.length;
      for (const r of v.ruedas) for (let i = 0; i < 16 * g * lod; i++) {
        const a = az(0, 6.28), k = az(2, 8) * g;
        if (Math.random() < 0.25 + ba) p.terron([r.px, r.py + 0.1, r.pz], [v.v[0] * 0.5 + Math.cos(a) * k, az(1.5, 6) * g, v.v[2] * 0.5 + Math.sin(a) * k], az(0.5, 1.2), az(0.02, 0.09), ba > 0.2 ? this.barroC : this.polvoC.map((c) => c * 0.5), ba > 0.2 ? 0.9 : 0.1);
        if (i % 4 === 0) p.nube([r.px, r.py + 0.2, r.pz], [v.v[0] * 0.35 + Math.cos(a) * k * 0.5, az(0.4, 1.6), v.v[2] * 0.35 + Math.sin(a) * k * 0.5], az(0.9, 2), 0.5, az(1.8, 3.6), ba > 0.3 ? this.barroC.map((c) => c * 1.6) : this.polvoC, 0.42);
      }
      if (esJ) { this.cam.sacude = Math.max(this.cam.sacude, g * 0.55); if (ba > 0.3) for (let i = 0; i < 5 * g; i++) this.post.mancha(az(-1, 1), az(-1, 0.4), az(0.08, 0.26)); }
      v.aterrizajeVisto = v.aterrizaje; v.aterrizaje = 0;
    }
    if (v.lanzado && Math.random() < dt * 60) { const z = Math.min(...v.f.ruedas.map((r) => r.z)) - 0.55, y = v.f.cdg[1] + 0.15; for (const s of [-1, 1]) p.nube([v.p[0] + v.ly[0] * y + f[0] * z + l[0] * s * 0.22, v.p[1] + v.ly[1] * y + f[1] * z + l[1] * s * 0.22, v.p[2] + v.ly[2] * y + f[2] * z + l[2] * s * 0.22], [v.v[0] * 1.5 - f[0] * 7, v.v[1] * 1.5 - f[1] * 7, v.v[2] * 1.5 - f[2] * 7], az(0.09, 0.2), 0.17, 0.34, [0.8, 0.9, 1.2], 0.9, 2); }
    if ((v.temp > 0.75 || v.roto) && Math.random() < dt * 22 * lod) p.nube([v.com[0], v.com[1] + 0.5, v.com[2]], [v.v[0] * 0.6 + az(-0.5, 0.5), 1.4, v.v[2] * 0.6 + az(-0.5, 0.5)], az(0.9, 2.2), 0.3, az(1.2, 2.4), v.roto ? [0.03, 0.03, 0.03] : [0.55, 0.55, 0.55], v.roto ? 0.75 : 0.35, 1);
    u.uBarro.value = limitar(u.uBarro.value + sucio * 3 - lava * dt * 0.42 * limitar(vel / 6, 0, 1), 0.04, 0.96); u.uMojado.value = limitar(u.uMojado.value + (sucio * 22 + lava * dt * 3) - dt * 0.035, 0, 1);
    u.uFrenando.value = amortiguar(u.uFrenando.value, v.entrada.freno > 0.1 || v.entrada.mano ? 1 : 0, 18, dt);
  }

  actualizar(dt, k, foco) {
    this.reloj += dt; U.uTiempo.value = this.reloj; this.foco = foco; const c = this.carrera, cam = this.camara; let nb = 0;
    if (c) {
      c.vehiculos.forEach((v, i) => {
        const o = this.coches[i]; o.poner(v, k); o.moverRestos(dt); const d = o.grupo.position.distanceTo(cam.position); o.detalle(d < (this.q.malla > 90 ? 48 : 26) || i === foco); if (d < 45) nb = o.brazos(this.brazos, nb); if (dt > 0) this.#efectos(v, o, dt);
        // Si el de delante levanta barro, acaba en nuestra lente.
        if (foco >= 0 && i !== foco && dt > 0 && d < 17) { const b = v.ruedas.reduce((s, r) => s + (r.toca ? r.barro * (r.desliza + v.rapidez * 0.3) : 0), 0), dl = V1.copy(o.grupo.position).sub(cam.position).dot(cam.getWorldDirection(V2)); if (dl > 3 && b > 4 && Math.random() < dt * b * 0.16 * (1 - d / 20)) this.post.mancha(az(-1, 1), az(-0.9, 1), az(0.08, 0.3)); }
      });
      this.brazos.count = nb; this.brazos.instanceMatrix.needsUpdate = this.brazos.geometry.attributes.aId.needsUpdate = true; this.decorado.actualizarMoviles(c.mundo.moviles);
    }
    if (this.idTema === 'caldera' && this.terreno) {
      const o = this.coches[Math.max(0, foco)]; if (o) { const g = o.grupo; this.faro.position.set(0, 1.1 + o.f.cdg[1] * 0.3, 1.6).applyMatrix4(g.matrixWorld); this.faro.target.position.set(0, -0.6, 22).applyMatrix4(g.matrixWorld); this.faro.intensity = o.u.uQuemado.value ? 0 : 900; }
      if (dt > 0 && Math.random() < dt * 34) this.part.nube([cam.position.x + az(-28, 28), cam.position.y + az(-4, 9), cam.position.z + az(-28, 28)], [az(-1, 1), az(0.2, 1.6), az(-1, 1)], az(1.5, 3.5), 0.045, 0.02, [1, 1, 1], 1, 2);
    }
    if (this.llueve) {
      const v = c?.vehiculos[Math.max(0, foco)]?.v ?? [0, 0, 0], r = this.lluvia.actualizar(dt, cam, foco >= 0 ? v : [0, 0, 0], this.trueno, this.relampagos !== false && foco >= 0);
      this.escena.environmentIntensity = this.ambiente * (1 + r * 1.6); this.escena.backgroundIntensity = 1 + r * 1.8;
      if (foco >= 0 && dt > 0 && Math.random() < dt * 5) this.post.mancha(az(-1, 1), az(-1, 1), az(0.012, 0.045), 0.7, 1); // gotas en la lente
    }
    this.huellas.dibujar(); this.part.subir();
  }

  /** Cámara de persecución con muelle, inclinación y ángulo que se abre con la velocidad. */
  perseguir(v, dt, { mirarAtras = false } = {}) {
    const c = this.cam, coche = this.coches[v.id], p = coche.grupo.position, [dist, alto] = v.f.camara, vel = v.rapidez;
    const fx = v.lz[0], fz = v.lz[2]; let rumbo = Math.atan2(fx, fz);
    if (vel > 5 && v.vel > 0) { const rv = Math.atan2(v.v[0], v.v[2]); rumbo += Math.atan2(Math.sin(rv - rumbo), Math.cos(rv - rumbo)) * (v.enAire ? 0.95 : 0.5); }
    if (v.roto) rumbo = c.giro + dt * 0.5;
    if (c.nueva) { c.giro = rumbo; c.y = p.y; c.nueva = false; c.d = dist; }
    c.giro += Math.atan2(Math.sin(rumbo - c.giro), Math.cos(rumbo - c.giro)) * (1 - Math.exp(-dt * (v.enAire ? 2.4 : 5.6)));
    c.y = amortiguar(c.y, p.y, v.enAire ? 9 : 13, dt); c.y = limitar(c.y, p.y - 0.55, p.y + 0.55);
    c.fov = amortiguar(c.fov, 60 + 17 * limitar(vel / 45, 0, 1.1) + (v.lanzado ? 9 : 0), 4, dt); c.d = amortiguar(c.d, dist * (1 - 0.08 * limitar(vel / 45, 0, 1)) + (v.lanzado ? 0.55 : 0) + (v.roto ? 2 : 0), 3, dt);
    c.sacude = Math.max(0, c.sacude - dt * 1.9); const t = this.reloj, s = c.sacude * c.sacude * 0.5 + (v.enAire ? 0 : limitar(vel / 45, 0, 1) ** 2 * 0.018) + (v.lanzado ? 0.016 : 0);
    const sx = (Math.sin(t * 47) + Math.sin(t * 71.3)) * s * 0.5, sy = (Math.sin(t * 53.7 + 1) + Math.sin(t * 83.1)) * s * 0.5, g = c.giro + (mirarAtras ? Math.PI : 0);
    if (c.modo === 1 && !v.roto) { // Capó
      const y = v.f.cdg[1] + (v.f.masa > 2000 ? 1.35 : 0.85), z = v.f.masa > 5000 ? 1.4 : 0.35; this.camara.position.set(p.x + v.ly[0] * y + v.lz[0] * z + sx * 0.4, p.y + v.ly[1] * y + v.lz[1] * z + sy * 0.4, p.z + v.ly[2] * y + v.lz[2] * z); const m = mirarAtras ? -1 : 1; this.camara.up.set(v.ly[0], v.ly[1], v.ly[2]); this.camara.lookAt(this.camara.position.x + v.lz[0] * 10 * m, this.camara.position.y + v.lz[1] * 10 * m - 0.6, this.camara.position.z + v.lz[2] * 10 * m); coche.grupo.visible = v.f.dosRuedas ? false : true;
    } else {
      const k = c.modo === 2 ? 1.5 : 1, D = c.d * k; coche.grupo.visible = true; const h = alto * (c.modo === 2 ? 1.35 : 1), x = p.x - Math.sin(g) * D, z = p.z - Math.cos(g) * D; let y = c.y + h; const suelo = Math.max(this.carrera.mundo.altura(x, z), this.carrera.mundo.altura(p.x - Math.sin(g) * D * 0.5, p.z - Math.cos(g) * D * 0.5) - 0.3) + 0.85; c.suelo = amortiguar(c.suelo ?? 0, Math.max(0, suelo - y), 12, dt); y += c.suelo;
      this.camara.up.set(0, 1, 0); this.camara.position.set(x + Math.cos(g) * sx, y + sy, z - Math.sin(g) * sx); this.camara.lookAt(p.x + Math.sin(g) * 2.4, c.y + h * 0.5 + 0.12, p.z + Math.cos(g) * 2.4); this.camara.rotateZ(limitar(-v.giro * vel * 0.0022, -0.045, 0.045));
    }
    this.camara.fov = c.fov; this.camara.updateProjectionMatrix();
  }

  /** Cuánto se ha movido cada vehículo desde el fotograma anterior: lo usan el antialias temporal y el desenfoque. */
  #movimientos() {
    this.coches.forEach((o, i) => {
      if (i >= this.post.movs.length) return; const g = o.grupo, m = this.post.movs[i]; g.updateMatrixWorld(); const a = (o.antes ??= g.matrixWorld.clone());
      if (V2.setFromMatrixPosition(a).distanceToSquared(g.position) > 36) a.copy(g.matrixWorld); // acaba de reaparecer
      m.copy(g.matrixWorld).invert().premultiply(a); a.copy(g.matrixWorld); this.post.centros[i].set(g.position.x, g.position.y + 0.8, g.position.z, o.radio ??= o.cuerpo.geometry.boundingSphere.radius + 1.2);
    });
  }

  dibujar(dt, opc = {}) {
    const cam = this.camara, x = opc.foco?.x ?? cam.position.x, z = opc.foco?.z ?? cam.position.z; cam.updateMatrixWorld();
    const dir = cam.getWorldDirection(V1); this.decorado.detallar(cam.position); this.terreno.actualizar(cam.position.x + dir.x * 9, cam.position.z + dir.z * 9); if (this.decorado.focoMatas) this.decorado.focoMatas.value.set(cam.position.x + dir.x * 22, cam.position.z + dir.z * 22);
    // Sombra cercana, alineada a la rejilla de téxeles para que no tiemble.
    const R = opc.radio ?? 44, s = this.luz.shadow, tx = (2 * R) / this.q.sombra; if (s.camera.right !== R) { s.camera.left = s.camera.bottom = -R; s.camera.right = s.camera.top = R; s.camera.updateProjectionMatrix(); }
    const y = this.carrera?.mundo.altura(x, z) ?? opc.foco?.y ?? cam.position.y, cx = Math.round((x + dir.x * R * 0.55) / tx) * tx, cz = Math.round((z + dir.z * R * 0.55) / tx) * tx; this.luz.target.position.set(cx, y, cz); this.luz.position.copy(this.sol).multiplyScalar(130).add(this.luz.target.position);
    this.#movimientos();
    this.post.dibujar(this.escena, cam, dt, { sol: this.sol, tiempo: this.reloj, encima: this.llueve ? this.encima : null, ...opc });
  }
  liberar() { this.lluvia?.liberar(); this.post.liberar(); this.luz.shadow.map?.dispose(); this.brazos.dispose(); this.atlas.liberar(); }
  /** dpr: puntos por píxel con los que se dibuja. salida: con los que se reconstruye. */
  tamano(w, h, dpr, salida = dpr) { this.camara.aspect = w / h; this.camara.updateProjectionMatrix(); this.post.tamano(w * dpr, h * dpr, w * salida, h * salida); }
}
