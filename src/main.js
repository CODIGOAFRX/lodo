import './ui/estilos.css';
import * as THREE from 'three';
import { CIRCUITOS, circuitoPorId } from './mundo/circuitos.js';
import { construirCaminos } from './mundo/generador.js';
import { CLASES, VEHICULOS, ficha } from './fisica/fichas.js';
import { desbloqueados, nivelDe, puntos, tramo } from './juego/progreso.js';
import { iniciarFisica, DT } from './fisica/mundo.js';
import { Carrera } from './juego/carrera.js';
import { Escenario, CALIDADES } from './graficos/escenario.js';
import { COLORES, cargarModelo } from './graficos/flota.js';
import { activarEntrada, leer, montarTactil, vibrar } from './juego/entrada.js';
import { Sonido } from './audio/sonido.js';
import { Hud, reloj, trazos } from './ui/hud.js';
import { limitar } from './util.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nodo = (t, p = {}, ...h) => { const o = Object.assign(document.createElement(t), p); o.append(...h); return o; };
const lienzo = $('#lienzo'), param = new URLSearchParams(location.search);

// ---------- Preferencias ----------
const guardado = (() => { try { return JSON.parse(localStorage.getItem('lodo') ?? '{}'); } catch { return {}; } })();
const pref = { circuito: 'canon', vehiculo: 'centella', xp: 0, ayuda: 1, color: 0, dif: 'normal', tiempo: 'azar', efectos: 80, musica: 45, vibra: !matchMedia('(prefers-reduced-motion: reduce)').matches, calidad: null, records: {}, ...guardado };
const guardar = () => { try { localStorage.setItem('lodo', JSON.stringify(pref)); } catch { /* sin almacenamiento */ } };
if (!CIRCUITOS.some((c) => c.id === pref.circuito)) pref.circuito = 'canon'; pref.vehiculo = ficha(pref.vehiculo).id; if (!COLORES[pref.color]) pref.color = 0;

// ---------- Motor gráfico ----------
let r;
try { r = new THREE.WebGLRenderer({ canvas: lienzo, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch { fallo('Tu navegador no tiene WebGL 2 activo. Prueba con una versión reciente de Chrome, Edge, Firefox o Safari, y comprueba que la aceleración gráfica está activada.'); }
function fallo(t) { const f = $('#fallo'); f.textContent = t; f.hidden = false; throw new Error(t); }
r.setPixelRatio(1); r.debug.checkShaderErrors = import.meta.env.DEV;
lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fallo('La tarjeta gráfica se ha reiniciado. Recarga la página para volver a la carrera.'); });

function detectarCalidad() {
  const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), g = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), movil = matchMedia('(pointer: coarse)').matches;
  if (/swiftshader|llvmpipe|software/i.test(g) || movil || /Intel.*(HD|UHD)|Mali|Adreno|PowerVR/i.test(g)) return 'baja';
  if (/RTX|RX (6[6-9]|7|9)\d|Apple M\d|Arc/i.test(g)) return 'alta';
  return 'media';
}
pref.calidad = CALIDADES[param.get('q')] ? param.get('q') : CALIDADES[pref.calidad] ? pref.calidad : detectarCalidad();

const sonido = new Sonido(), hud = new Hud(); sonido.volumen({ efectos: pref.efectos / 100, musica: pref.musica / 100 });
let esc = new Escenario(r, pref.calidad), carrera = null, pantalla = 'portada', pausado = false, mundo = null, montado = null, muestra = null, giroMuestra = 0.7, arrastre = null;
const res = { escala: CALIDADES[pref.calidad].escala, techo: CALIDADES[pref.calidad].escala, n: 0, s: 0, bien: 0 };

const dimensionar = () => { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.5) * res.escala, k = Math.min(1, 2560 / (w * dpr)); r.setSize(Math.round(w * Math.min(devicePixelRatio || 1, 1.5)), Math.round(h * Math.min(devicePixelRatio || 1, 1.5)), false); esc.tamano(w, h, dpr * k); };
addEventListener('resize', dimensionar);

/** Resolución dinámica: baja si no llega a 60 y vuelve a subir con prudencia. */
function vigilar(ms) {
  if (ms > 120) return; res.s += ms; if (++res.n < 45) return; const m = res.s / res.n, q = CALIDADES[pref.calidad]; res.s = res.n = 0;
  if (m > 18.6 && res.escala > q.minima) { res.techo = res.escala; res.escala = Math.max(q.minima, res.escala - (m > 25 ? 0.14 : 0.07)); res.bien = 0; dimensionar(); }
  else if (m < 17.2) { if (++res.bien > 9 && res.escala < Math.min(q.escala, res.techo - 0.04)) { res.escala += 0.05; res.bien = 0; dimensionar(); } if (res.bien > 60) { res.techo = q.escala + 0.05; } } else res.bien = 0;
}

// ---------- Mundos ----------
let obrero = null, pedido = null;
function pedirMundo(id) {
  if (mundo?.id === id) return Promise.resolve(mundo); if (pedido?.id === id) return pedido.p; obrero?.terminate();
  const p = new Promise((ok, no) => { obrero = new Worker(new URL('./mundo/generar.worker.js', import.meta.url), { type: 'module' }); obrero.onerror = no; obrero.onmessage = ({ data }) => { if (data.avance) avance(data.avance); if (data.mundo) { obrero.terminate(); obrero = null; if (pedido?.id === id) { mundo = { id, datos: data.mundo }; pedido = null; ok(mundo); } } }; obrero.postMessage(id); });
  pedido = { id, p }; return p;
}
const boton = $('#correr'); const avance = (p) => { if (boton.disabled) boton.textContent = `Preparando el circuito, ${Math.round(p * 90)} %`; };
let listo = false; const abierto = (id) => ficha(id).nivel <= nivelDe(pref.xp);
function botonCorrer() { const f = ficha(pref.vehiculo), si = abierto(f.id); if (!listo) return; boton.disabled = !si; boton.textContent = si ? 'Correr' : `Se desbloquea en el nivel ${f.nivel}`; }
function verNivel() { const q = tramo(pref.xp); for (const n of $$('.nivel')) { n.replaceChildren(nodo('span', { textContent: 'Nivel ' }, nodo('b', { textContent: q.nivel })), nodo('i')); n.style.setProperty('--k', q.k); n.title = `${q.dentro} de ${q.falta} puntos para el nivel ${q.nivel + 1}`; } }
const respiro = () => new Promise((ok) => setTimeout(ok, 30));

async function prepararGaraje() {
  const id = pref.circuito; listo = false; boton.disabled = true; avance(0.01);
  try {
    if (montado !== id) Escenario.precargar(circuitoPorId(id));
    const [m] = await Promise.all([pedirMundo(id), iniciarFisica(), cargarModelo(pref.vehiculo)]); if (pref.circuito !== id) return; avance(0.95); await respiro();
    if (montado !== id) { await esc.montar(circuitoPorId(id), m.datos); montado = id; dimensionar(); }
    await enseñar(); await respiro(); document.body.classList.add('viva'); listo = true; botonCorrer();
  } catch (e) { console.error(e); boton.textContent = 'No se ha podido cargar. Recarga la página'; }
}
async function enseñar() { if (!montado || carrera) return; const f = ficha(pref.vehiculo); muestra = await esc.exponer(circuitoPorId(montado), mundo.datos, f, pref.color); }

// ---------- Pantallas ----------
function ir(p) { pantalla = p; document.body.dataset.pantalla = p; for (const s of $$('.pantalla')) s.hidden = s.id !== p; if (p !== 'hud') activarEntrada(false); const o = { portada: '.circuitos input:checked', garaje: '.vehiculos input:checked', final: '[data-repetir]' }[p]; if (o) $(`#${p} ${o}`)?.focus({ preventScroll: true }); }

const datosC = Object.fromEntries(CIRCUITOS.map((c) => { const k = construirCaminos(c), e = k.principal.elementos; return [c.id, { t: trazos(k), km: (k.principal.largo / 1000).toFixed(1).replace('.', ','), saltos: [e, ...k.alternos.map((a) => a.elementos)].flat().filter((x) => x.tipo === 'salto' || x.tipo === 'rampa' || x.lanza).length, rutas: 1 + k.alternos.length }]; }));
// Solo se baja la foto del circuito elegido; las demás, cuando el navegador está libre.
const fondo = (id) => { const i = $(`#fondo-${id}`); if (!i.src) i.src = `${import.meta.env.BASE_URL}img/${id}.webp`; };
$('.fondos').append(...CIRCUITOS.map((c) => nodo('img', { alt: '', id: `fondo-${c.id}`, decoding: 'async' })));
addEventListener('load', () => (window.requestIdleCallback ?? setTimeout)(() => CIRCUITOS.forEach((c) => fondo(c.id))), { once: true });
$('.circuitos').append(...CIRCUITOS.map((c) => nodo('label', {}, nodo('input', { type: 'radio', name: 'circuito', value: c.id, checked: c.id === pref.circuito }), c.nombre)));
function verCircuito(id) {
  pref.circuito = id; const c = circuitoPorId(id), d = datosC[id], f = $('.ficha-circuito'); fondo(id); for (const i of $$('.fondos img')) i.classList.toggle('ver', i.id === `fondo-${id}`);
  $('.traza', f).setAttribute('d', d.t.principal); $('.alterna', f).setAttribute('d', d.t.alterna); $('circle', f).setAttribute('transform', `translate(${d.t.salida})`); $('.resumen', f).textContent = c.resumen;
  const m = pref.records[id]; $('dl', f).replaceChildren(...[['Longitud', `${d.km} km`], ['Saltos y rampas', d.saltos], ['Rutas', d.rutas], ...(m ? [['Tu mejor vuelta', reloj(m)]] : [])].map(([a, b]) => nodo('div', {}, nodo('dt', { textContent: a }), nodo('dd', { textContent: b })))); guardar();
}
$('.circuitos').addEventListener('change', (e) => { sonido.toque(); verCircuito(e.target.value); clearTimeout(verCircuito.t); verCircuito.t = setTimeout(() => pedirMundo(pref.circuito).catch(() => {}), 500); });
$('#f-circuito').addEventListener('submit', (e) => { e.preventDefault(); sonido.iniciar().then(() => sonido.musica(true)); ir('garaje'); prepararGaraje(); });

const claseDe = () => ficha(pref.vehiculo).clase;
$('.clases div').append(...CLASES.map((c) => nodo('label', {}, nodo('input', { type: 'radio', name: 'clase', value: c.id, checked: c.id === claseDe() }), c.nombre)));
function verModelos() { $('.vehiculos div').replaceChildren(...VEHICULOS.filter((v) => v.clase === claseDe()).map((v) => { const l = nodo('label', { className: abierto(v.id) ? '' : 'cerrado' }, nodo('input', { type: 'radio', name: 'veh', value: v.id, checked: v.id === pref.vehiculo }), v.nombre); l.dataset.nivel = v.nivel; return l; })); }
$('.medidas').append(...[['velocidad', 'Velocidad'], ['aceleracion', 'Aceleración'], ['agarre', 'Agarre'], ['barro', 'En barro'], ['resistencia', 'Resistencia']].flatMap(([k, t]) => [nodo('dt', { textContent: t }), nodo('dd', { className: k }, nodo('i'))]));
$('.colores div').append(...COLORES.map((c, i) => { const s = nodo('span'); s.style.background = `linear-gradient(135deg, ${c[0]} 50%, ${c[1]} 50%)`; return nodo('label', {}, nodo('input', { type: 'radio', name: 'color', value: i, checked: i === pref.color, ariaLabel: `Pintura ${i + 1}` }), s); }));
$(`[name=dif][value=${pref.dif}]`).checked = true; $(`[name=tiempo][value=${pref.tiempo}]`).checked = true;
function verVehiculo() { const f = ficha(pref.vehiculo); $('#g-nombre').textContent = f.nombre; $('.clase').textContent = f.claseNombre; botonCorrer(); $('.desc').textContent = f.descripcion; for (const [k, x] of Object.entries(f.datos)) { const d = $(`.medidas .${k}`); d.firstChild.style.transform = `scaleX(${limitar(x, 0.04, 1)})`; d.setAttribute('role', 'img'); d.setAttribute('aria-label', `${Math.round(x * 100)} de 100`); } $('.vehiculos input:checked')?.parentNode.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); guardar(); }
$('#garaje').addEventListener('change', ({ target: t }) => { sonido.toque(); if (t.name === 'tiempo') pref.tiempo = t.value; if (t.name === 'veh') pref.vehiculo = t.value; if (t.name === 'clase') { const l = VEHICULOS.filter((v) => v.clase === t.value); pref.vehiculo = (l.filter((v) => abierto(v.id)).at(-1) ?? l[0]).id; verModelos(); } if (t.name === 'color') pref.color = Number(t.value); if (t.name === 'dif') pref.dif = t.value; verVehiculo(); if (t.name !== 'dif') enseñar(); });
$('[data-volver]').addEventListener('click', () => ir('portada'));
lienzo.addEventListener('pointerdown', (e) => { if (pantalla === 'garaje') { arrastre = e.clientX; lienzo.setPointerCapture(e.pointerId); } }); lienzo.addEventListener('pointermove', (e) => { if (arrastre !== null) { giroMuestra -= (e.clientX - arrastre) * 0.008; arrastre = e.clientX; } }); addEventListener('pointerup', () => { arrastre = null; });

// ---------- Ajustes ----------
const dA = $('#ajustes'), dP = $('#pausa'); $(`[name=calidad][value=${pref.calidad}]`).checked = true; $('[name=efectos]').value = pref.efectos; $('[name=musica]').value = pref.musica; $('[name=vibra]').checked = pref.vibra; ($(`[name=ayuda][value="${pref.ayuda}"]`) ?? $('[name=ayuda]')).checked = true;
$$('[data-abre=ajustes]').forEach((b) => b.addEventListener('click', () => dA.showModal()));
dA.addEventListener('input', ({ target: t }) => { if (t.name === 'efectos' || t.name === 'musica') { pref[t.name] = Number(t.value); sonido.volumen({ [t.name]: t.value / 100 }); } if (t.name === 'vibra') pref.vibra = t.checked; if (t.name === 'ayuda') { pref.ayuda = Number(t.value); if (carrera) carrera.vehiculos[carrera.jugador].ayuda = pref.ayuda; } if (t.name === 'calidad') { pref.calidad = t.value; cambiarCalidad(); } guardar(); });
dA.addEventListener('close', () => { if (pausado) dP.showModal(); });
async function cambiarCalidad() {
  const q = CALIDADES[pref.calidad]; res.escala = res.techo = q.escala; const c = carrera; esc.desmontar(); esc.liberar(); esc = new Escenario(r, pref.calidad); if (montado) { await esc.montar(circuitoPorId(montado), mundo.datos); if (c) esc.ponerCoches(c, pref.color).then(() => { esc.cam.nueva = true; }); else enseñar(); } dimensionar();
}

// ---------- Carrera ----------
async function empezar() {
  if (!montado) return; boton.disabled = true; muestra = null; carrera?.destruir(); const c = circuitoPorId(montado);
  carrera = new Carrera(c, mundo.datos, { jugador: pref.vehiculo, rivales: CALIDADES[pref.calidad].rivales, dificultad: pref.dif, vueltas: Number(param.get('vueltas')) || c.vueltas, semilla: (Math.random() * 1e6) | 0, lluvia: pref.tiempo === 'lluvia' || (pref.tiempo === 'azar' && Math.random() < 0.45) });
  carrera.vehiculos[carrera.jugador].ayuda = pref.ayuda; marca = { vuelo: 0, derrape: 0, rutas: new Set() }; await Promise.all([esc.ponerCoches(carrera, pref.color), esc.clima(carrera.lluvia)]); await esc.compilar(); esc.huellas.limpiar(); esc.post.limpiarLente(); esc.cam.nueva = true; esc.cam.sacude = 0; hud.preparar(carrera); ir('hud'); activarEntrada(true); hud.guia(guiaControles()); if (con.matches && innerHeight > innerWidth) hud.aviso('Gira el móvil para ver más pista', 3); pausado = false; lento = 1; acum = 0; calentar = 3;
  sonido.iniciar().then(() => { sonido.motores(carrera.vehiculos); sonido.musica(true); sonido.callar(false); sonido.llover(carrera?.lluvia); }); boton.disabled = false; document.activeElement?.blur();
}
boton.addEventListener('click', empezar);
function pausar() { if (pantalla !== 'hud' || pausado) return; pausado = true; activarEntrada(false); sonido.callar(true); dP.returnValue = ''; dP.showModal(); }
$('.pausar').addEventListener('click', pausar); document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
dP.addEventListener('close', () => { const v = dP.returnValue; if (v === 'ajustes') { dA.showModal(); return; } pausado = false; sonido.callar(false); if (v === 'salir') { salir(); return; } activarEntrada(true); if (v === 'repetir') empezar(); if (v === 'reaparecer') carrera.reaparecer(carrera.jugador); });
function salir() { carrera?.destruir(); carrera = null; sonido.parar(); sonido.llover(false); esc.quitarCoches(); esc.clima(false); ir('garaje'); enseñar(); }
$('[data-salir]').addEventListener('click', salir); $('[data-repetir]').addEventListener('click', empezar);

function resultados() {
  const c = carrera, yo = c.corredores[c.jugador], p = yo.puesto; activarEntrada(false);
  $('#fin-titulo').textContent = p === 1 ? 'Has ganado' : p <= 3 ? `Podio: ${p}.º` : `Has quedado ${p}.º`; const rec = pref.records[c.circuito.id], nuevo = !rec || yo.mejor < rec; if (nuevo) { pref.records[c.circuito.id] = yo.mejor; guardar(); verCircuito(c.circuito.id); }
  $('.detalle').textContent = `${c.circuito.nombre}. Tu mejor vuelta: ${reloj(yo.mejor)}${nuevo ? ', tu récord en este circuito.' : `. Tu récord: ${reloj(rec)}.`}`;
  // Experiencia: se suma, se anima la barra y se anuncia lo que se desbloquea.
  const antesXp = pref.xp, n0 = nivelDe(antesXp), l = puntos({ puesto: p, total: c.corredores.length, vueltas: c.vueltas, dificultad: pref.dif, vuelo: marca.vuelo, derrape: marca.derrape, rutas: marca.rutas.size, limpia: yo.muertes === 0, record: nuevo && !!rec }), suma = l.reduce((s, q) => s + q[1], 0); pref.xp += suma; guardar();
  const n1 = nivelDe(pref.xp), nuevos = desbloqueados(n0, n1), b = $('.premio .barra'), q0 = tramo(antesXp), q1 = tramo(pref.xp); b.style.setProperty('--k', q0.k); setTimeout(() => b.style.setProperty('--k', n1 > n0 ? 1 : q1.k), 300); if (n1 > n0) setTimeout(() => b.style.setProperty('--k', q1.k), 1700);
  $('.sube').textContent = n1 > n0 ? `Subes al nivel ${n1}${nuevos.length ? `. Desbloqueas ${nuevos.map((m) => m.nombre).join(' y ')}` : ''}` : `+${suma} puntos. Te faltan ${q1.falta - q1.dentro} para el nivel ${n1 + 1}`;
  $('.premio ul').replaceChildren(...l.map(([a, x]) => nodo('li', {}, nodo('b', { textContent: `+${x} ` }), a))); verNivel(); verModelos();
  $('#final tbody').replaceChildren(...c.orden.map((id, i) => { const k = c.corredores[id], tr = nodo('tr', { className: k.jugador ? 'yo' : '' }); tr.append(...[i + 1, k.nombre, c.vehiculos[id].f.nombre, k.final === null ? 'En pista' : reloj(k.final), Number.isFinite(k.mejor) ? reloj(k.mejor) : 'Sin vuelta'].map((x) => nodo('td', { textContent: x }))); return tr; })); ir('final');
}

// ---------- Bucle ----------
let antes = performance.now(), acum = 0, lento = 1, calentar = 0, finEn = 0, tBarro = 0;
let marca = { vuelo: 0, derrape: 0, rutas: new Set() };
function guiaControles() {
  const m = navigator.getGamepads?.().some?.((g) => g?.connected);
  return m ? [['Acelerar', ['RT']], ['Frenar', ['LT']], ['Girar', ['Palanca']], ['Nitro', ['A'], true], ['Freno de mano: derrapa', ['X'], true], ['Volver a la pista', ['B']], ['Cámara', ['Y']]] : [['Acelerar', ['W']], ['Frenar', ['S']], ['Girar', ['A', 'D']], ['Nitro', ['Mayús'], true], ['Freno de mano: derrapa', ['Espacio'], true], ['Volver a la pista', ['R']], ['Cámara', ['C']], ['Pausa', ['Esc']]];
}
const con = matchMedia('(pointer: coarse)'), ponerTactil = () => document.body.classList.toggle('con-tactil', con.matches); con.addEventListener('change', ponerTactil); ponerTactil(); montarTactil($('.tactil'));

function sucesos(yo) {
  for (const s of carrera.sucesos.splice(0)) {
    const mio = s.id === carrera.jugador, v = carrera.vehiculos[s.id];
    if (s.tipo === 'cuenta') { hud.cuenta(s.n); sonido.cuenta(s.n); esc.decorado.semaforo(s.n); }
    if (s.tipo === 'ya') { hud.cuenta(0); sonido.cuenta(0); esc.decorado.semaforo(0); setTimeout(() => hud.ocultarGuia(), 3500); }
    if (s.tipo === 'explota') { esc.explosion(s.id); sonido.explota(mio ? 2 : Math.hypot(v.com[0] - yo.com[0], v.com[2] - yo.com[2])); if (mio) { lento = 0.4; hud.aviso(s.boca ? 'Boca abajo' : s.lava ? 'A la lava' : 'Destrozado', 1.3); } else if (Math.hypot(v.com[0] - yo.com[0], v.com[2] - yo.com[2]) < 60) hud.aviso(`${carrera.corredores[s.id].nombre} se ha estrellado`, 1.6); }
    if (s.tipo === 'carril' && mio) { sonido.carril(); vibrar(fotograma.mando, 0.5, 0.8, 220); }
    if (s.tipo === 'agua' && mio) hud.aviso('Al agua', 1.3);
    if (s.tipo === 'vuelca' && mio) hud.aviso('Volcado', 1.3);
    if (s.tipo === 'perdido' && mio) hud.aviso('Vuelve a la pista', 4.5);
    if (s.tipo === 'cae' && mio) { hud.aviso('Al vacío', 1.3); lento = 0.6; }
    if (s.tipo === 'reaparece') { esc.reaparecido(s.id); if (mio) { esc.cam.nueva = true; esc.post.limpiarLente(); lento = 1; } }
    if (s.tipo === 'vuelta' && mio) { const q = carrera.vueltas - s.vuelta; if (q > 0) hud.aviso(`${reloj(s.tiempo)}${q === 1 ? '. Última vuelta' : ''}`, 2.6); }
    if (s.tipo === 'meta' && mio) { hud.aviso(s.puesto === 1 ? 'Victoria' : `Meta: ${s.puesto}.º`, 3); finEn = 3.4; }
  }
}

function fotograma(ahora) {
  requestAnimationFrame(fotograma); const crudo = ahora - antes; antes = ahora; if (pantalla === 'portada' || document.hidden) return; let dt = Math.min(0.05, crudo / 1000);
  if (carrera && (pantalla === 'hud' || pantalla === 'final')) {
    if (pausado) return; const yo = carrera.vehiculos[carrera.jugador];
    if (calentar > 0) { calentar--; dt = 1 / 60; }
    if (pantalla === 'hud') {
      const e = leer(dt), k = carrera.corredores[carrera.jugador]; if (e.pulsado('pausa')) { pausar(); return; } if (e.pulsado('camara')) esc.cam.modo = (esc.cam.modo + 1) % 3; if (e.pulsado('reaparecer') && carrera.estado === 'carrera' && !yo.roto) carrera.reaparecer(carrera.jugador);
      if (k.final === null && !carrera.auto) Object.assign(yo.entrada, { gas: e.gas, freno: e.freno, giro: e.giro, mano: e.mano, turbo: e.turbo, cabeceo: e.cabeceo }); fotograma.atras = e.atras; fotograma.mando = e.mando;
    }
    lento += (1 - lento) * Math.min(1, dt * (yo.roto ? 1.6 : 5)); carrera.ritmo = lento; const dv = dt * lento; acum += dv; let n = 0; const vuelo = yo.tAire;
    while (acum >= DT && n < 8) { carrera.paso(); acum -= DT; n++; } if (n === 8) acum = 0;
    const g = yo.aterrizaje, im = yo.impacto; if (g > 2.2) { sonido.aterriza(limitar(g / 8, 0.15, 1.2)); vibrar(fotograma.mando, g / 9, 0.4, 160); if (vuelo > 1.25 && !yo.tAire && performance.now() > hud.finAviso) hud.aviso(`${vuelo.toFixed(1).replace('.', ',')} s en el aire`, 1.4); }
    if (im > 1.6 && ahora - (sonido.uc ?? 0) > 180) { sonido.uc = ahora; sonido.choque(limitar(im / 7, 0.1, 1)); esc.cam.sacude = Math.max(esc.cam.sacude, limitar(im / 9, 0, 0.9)); vibrar(fotograma.mando, im / 7, im / 5, 140); }
    if (carrera.estado === 'carrera' && pantalla === 'hud') { if (yo.enAire > 0.25) marca.vuelo += dv; else if (Math.abs(yo.deriva ?? 0) > 0.22 && yo.rapidez > 9) marca.derrape += dv; const al = carrera.caminos.alternos.indexOf(carrera.seguimiento[carrera.jugador].camino); if (al >= 0) { const c = `${carrera.corredores[carrera.jugador].vuelta}-${al}`; if (!marca.rutas.has(c)) { marca.rutas.add(c); hud.aviso(carrera.caminos.alternos[al].nombre, 1.5); } } }
    sucesos(yo); esc.actualizar(dv, limitar(acum / DT, 0, 1), carrera.jugador); if (!pref.vibra) esc.cam.sacude = 0;
    esc.perseguir(yo, dv, { mirarAtras: fotograma.atras }); const agua = Math.max(...yo.ruedas.map((q) => q.agua)); esc.dibujar(dv, { velocidad: limitar(yo.rapidez / 52, 0, 1) * (yo.lanzado ? 1.5 : 0.8), golpe: esc.cam.sacude, foco: esc.coches[carrera.jugador].grupo.position, lavar: agua > 0.4 ? 0.5 : 0 });
    sonido.actualizar(yo, esc.camara); if (pantalla === 'hud') { hud.actualizar(); const s = carrera.seguimiento[carrera.jugador]; if (s.contra > 1.2 && performance.now() > hud.finAviso) hud.aviso('Vas en sentido contrario', 1); else if (yo.temp > 0.82 && yo.turboActivo && ahora > tBarro) { hud.aviso('Suelta el nitro', 0.7); tBarro = ahora + 1500; } }
    if (finEn > 0 && (finEn -= dt) <= 0) { finEn = 0; resultados(); } vigilar(crudo);
  } else if (muestra && montado) {
    if (arrastre === null) giroMuestra += dt * 0.16; esc.actualizar(dt, 1, -1); const [d, h] = muestra.f.camara, p = muestra.grupo.position, movil = innerWidth < 760, D = d * (movil ? 1.9 : 0.94), cam = esc.camara, a = muestra.rumbo + giroMuestra; const x = p.x + Math.sin(a) * D, z = p.z + Math.cos(a) * D; cam.up.set(0, 1, 0); cam.position.set(x, p.y + h * 0.62, z); cam.fov = 42; cam.lookAt(p.x, p.y + muestra.f.cdg[1] * 0.95, p.z); cam.updateProjectionMatrix();
    cam.setViewOffset(innerWidth, innerHeight, movil ? 0 : -innerWidth * 0.13, movil ? innerHeight * 0.2 : innerHeight * 0.03, innerWidth, innerHeight); esc.dibujar(dt, { foco: p, radio: 14 }); cam.clearViewOffset(); vigilar(crudo);
  }
}

verCircuito(pref.circuito); verNivel(); verModelos(); verVehiculo(); ir('portada'); dimensionar(); pedirMundo(pref.circuito).catch(() => {}); iniciarFisica(); requestAnimationFrame(fotograma);
if (import.meta.env.DEV) Object.assign(window, { lodo: { get esc() { return esc; }, get carrera() { return carrera; }, res, pref, empezar, r } });
