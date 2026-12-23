// Banco de pruebas visual (solo desarrollo): prueba.html?c=canon&v=trofeo&t=8&q=media
import * as THREE from 'three';
import { circuitoPorId } from './mundo/circuitos.js';
import { iniciarFisica, DT } from './fisica/mundo.js';
import { Carrera } from './juego/carrera.js';
import { Escenario } from './graficos/escenario.js';
const q = new URLSearchParams(location.search), c = circuitoPorId(q.get('c') ?? 'canon');
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), powerPreference: 'high-performance' });
r.setSize(innerWidth, innerHeight, false); r.debug.checkShaderErrors = true;
await iniciarFisica();
const mundo = await new Promise((ok) => { const w = new Worker(new URL('./mundo/generar.worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => data.mundo && (w.terminate(), ok(data.mundo)); w.postMessage(c.id); });
const e = new Escenario(r, q.get('q') ?? 'media'); await e.montar(c, mundo);
const car = new Carrera(c, mundo, { jugador: q.get('v') ?? 'trofeo', rivales: Number(q.get('n') ?? 9), lluvia: q.get('ll') === '1' }); await e.clima(q.get('ll') === '1'); car.auto = true;
await e.ponerCoches(car); e.tamano(innerWidth, innerHeight, Number(q.get('e') ?? e.q.escala), 1); e.cam.nueva = true;
if (q.get('s')) { const p = car.caminos.principal; car.cuenta = 0; car.vehiculos.forEach((v, i) => { const k = p.idx(Math.round(Number(q.get('s')) * p.n) + (i === car.jugador ? 0 : (i % 2 ? 1 : -1) * 9 * ((i >> 1) + 1))), d = ((i % 3) - 1) * 4; v.colocar(p.x[k] + p.tz[k] * d, p.z[k] - p.tx[k] * d, Math.atan2(p.tx[k], p.tz[k]), 22); Object.assign(car.seguimiento[i], { i: k, total: k, d }); }); }
const j = car.jugador, av = (s, dib = true) => { for (let i = 0; i < Math.round(s * 60); i++) { car.paso(); car.paso(); for (const s of car.sucesos.splice(0)) { if (s.tipo === 'explota') e.explosion(s.id); if (s.tipo === 'reaparece') e.reaparecido(s.id); } e.actualizar(1 / 60, 1, j); e.perseguir(car.vehiculos[j], 1 / 60); } if (dib) pinta(); };
const pinta = () => e.dibujar(1 / 60, { velocidad: car.vehiculos[j].rapidez / 50, foco: e.coches[j].grupo.position });
Object.assign(window, { THREE, e, car, av, pinta, r, DT }); av(Number(q.get('t') ?? 4)); window.listo = true; document.title = 'listo'; document.body.append(Object.assign(document.createElement('p'), { textContent: 'LISTO', style: 'position:fixed;top:0;margin:0;font-size:6px;color:#666' }));

// Órbita alrededor de un vehículo, sin desenfoque, para revisar detalles.
window.vista = (ang = 40, dist = 6, alto = 1.6, id = j, mira = 0.8) => { const p = e.coches[id].grupo.position, g = Math.atan2(car.vehiculos[id].lz[0], car.vehiculos[id].lz[2]) + (ang * Math.PI) / 180; const x = p.x + Math.sin(g) * dist, z = p.z + Math.cos(g) * dist; e.camara.up.set(0, 1, 0); e.camara.position.set(x, Math.max(p.y + alto, car.mundo.altura(x, z) + 0.4), z); e.camara.lookAt(p.x, p.y + mira, p.z); e.camara.fov = 50; e.camara.updateProjectionMatrix(); e.actualizar(0, 1, -1); e.dibujar(1 / 60); e.dibujar(1 / 60); };
window.dos = (s) => { av(s, false); pinta(); av(1 / 60, true); };
// Guarda la vista actual como imagen de portada.
window.guardar = async (n, w = 1920, h = 1080) => { r.setSize(w, h, false); e.tamano(w, h, 1); e.dibujar(1 / 60); e.dibujar(1 / 60); const b = await new Promise((ok) => r.domElement.toBlob(ok, 'image/webp', 0.82)); await fetch(`/__imagen?n=${n}`, { method: 'POST', body: b }); r.setSize(innerWidth, innerHeight, false); e.tamano(innerWidth, innerHeight, 1); return b.size; };
// Coste real por fotograma (CPU + GPU en serie), obligando a terminar cada uno.
window.medir = (n = 60, w = 1920, h = 1080, esc = e.q.escala) => { r.setSize(w, h, false); e.tamano(w, h, esc, 1); const gl = r.getContext(), px = new Uint8Array(4), t = { fis: 0, act: 0, dib: 0, gpu: 0 }; for (let i = -6; i < n; i++) { if (i === 0) for (const k in t) t[k] = 0; let a = performance.now(), b; car.paso(); car.paso(); for (const s of car.sucesos.splice(0)) { if (s.tipo === 'explota') e.explosion(s.id); if (s.tipo === 'reaparece') e.reaparecido(s.id); } b = performance.now(); t.fis += b - a; a = b; e.actualizar(1 / 60, 1, j); e.perseguir(car.vehiculos[j], 1 / 60); b = performance.now(); t.act += b - a; a = b; pinta(); b = performance.now(); t.dib += b - a; a = b; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.gpu += performance.now() - a; } for (const k in t) t[k] = +(t[k] / n).toFixed(2); t.total = +(t.fis + t.act + t.dib + t.gpu).toFixed(2); r.setSize(innerWidth, innerHeight, false); e.tamano(innerWidth, innerHeight, e.q.escala, 1); return t; };
// Avanza hasta que el protagonista esté en pleno salto.
window.volar = (min = 0.7) => { for (let i = 0; i < 1500 && car.vehiculos[j].tAire < min; i++) av(1 / 60, false); e.post.limpiarLente(); return car.vehiculos[j].tAire; };

// Alinea varios modelos en la recta de salida para revisarlos: fila(['moto250','lince'])
import { CocheVisual, cargarModelo, COLORES } from './graficos/flota.js';
import { ficha } from './fisica/fichas.js';
window.fila = async (ids, { sep = 3.2, ang = 35, dist = 7, alto = 1.5, mira = 0.8, barro = 0.02, giro = 0.25, fov = 40 } = {}) => {
  e.coches.forEach((c) => { c.grupo.visible = false; }); (window._f ?? []).forEach((c) => e.escena.remove(c.grupo)); e.brazos.count = 0; const p = car.caminos.principal, k = p.idx(-30), h = car.mundo; let nb = 0; window._f = [];
  for (const [i, id] of ids.entries()) { const f = ficha(id), c = new CocheVisual(await cargarModelo(id), f, { colores: COLORES[i % 12], dorsal: 7 + i * 4, nombre: f.nombre, tema: e.tema, semilla: i }); c.u.uBarro.value = barro; const d = (i - (ids.length - 1) / 2) * sep, x = p.x[k] + p.tz[k] * d, z = p.z[k] - p.tx[k] * d, y = h.altura(x, z), a = Math.atan2(p.tx[k], p.tz[k]), q = [0, Math.sin(a / 2), 0, Math.cos(a / 2)]; for (let n = 0; n < 12; n++) c.poner({ p: [x, y, z], pA: [x, y, z], q, qA: q, ruedas: f.ruedas.map((r) => ({ ...r, comp: c.sag, ang: 0.3, giro: r.dirige * giro })) }, 1); e.escena.add(c.grupo); c.grupo.updateMatrixWorld(); nb = c.brazos(e.brazos, nb); window._f.push(c); }
  e.brazos.count = nb; e.brazos.instanceMatrix.needsUpdate = true; const x = p.x[k], z = p.z[k], y = h.altura(x, z), a = Math.atan2(p.tx[k], p.tz[k]) + (ang * Math.PI) / 180; e.camara.up.set(0, 1, 0); e.camara.position.set(x + Math.sin(a) * dist, y + alto, z + Math.cos(a) * dist); e.camara.lookAt(x, y + mira, z); e.camara.fov = fov; e.camara.updateProjectionMatrix(); e.part.grupo.visible = false; e.post.limpiarLente(); const F = new THREE.Vector3(x, y, z); e.dibujar(1 / 60, { foco: F, radio: 12 }); e.dibujar(1 / 60, { foco: F, radio: 12 }); return nb;
};

// Cámara libre sobre un camino: libre(alterno | -1, índice de control, atrás, arriba, lado)
window.libre = (a, ctl, atras = 18, alto = 6, lado = 0, mira = 0) => { const c = a < 0 ? car.caminos.principal : car.caminos.alternos[a], i = c.idx(Math.round(c.metros(ctl) / c.paso)), p = e.camara.position; e.camara.up.set(0, 1, 0); p.set(c.x[i] - c.tx[i] * atras + c.tz[i] * lado, c.y[i] + alto, c.z[i] - c.tz[i] * atras - c.tx[i] * lado); e.camara.lookAt(c.x[i], c.y[i] + mira, c.z[i]); e.camara.fov = 62; e.camara.updateProjectionMatrix(); e.part.grupo.visible = false; e.actualizar(0, 1, -1); const F = new THREE.Vector3(c.x[i], c.y[i], c.z[i]); e.dibujar(1 / 60, { foco: F }); e.dibujar(1 / 60, { foco: F }); };

// Cámara delante de la pantalla número `n` (-1, -2 y -3 son los pórticos) o del carril `c`.
import { asentar, carriles, pantallas } from './mundo/senales.js';
window.cartel = (n, dist = 9, lado = 0, alto = 2.2) => { const l = pantallas(car.caminos), q0 = l.at(n < 0 ? -n - 1 : n + 3), h = (x, z) => car.mundo.altura(x, z), q = q0.tipo === 'portico' ? { ...q0, giro: q0.rumbo + Math.PI, y: q0.cam.y[q0.i] + 4.5 } : asentar(q0, h), p = e.camara.position, s = Math.sin(q.giro), c = Math.cos(q.giro); p.set(q.x + s * dist + c * lado, 0, q.z + c * dist - s * lado); p.y = Math.max(h(p.x, p.z), q.y - (q0.tipo === 'portico' ? 4.5 : 0)) + alto; e.camara.up.set(0, 1, 0); e.camara.lookAt(q.x, q.y + 3, q.z); e.camara.fov = 50; e.camara.updateProjectionMatrix(); e.camara.updateMatrixWorld(); const m = e.post.conMovimiento; e.post.conMovimiento = false; e.dibujar(1 / 60); e.dibujar(1 / 60); e.post.conMovimiento = m; return q0.dibujo; };
window.carril = (n, dist = 9, alto = 2.4) => { const q = carriles(car.caminos)[n], p = e.camara.position; p.set(q.x - q.sen * dist, 0, q.z - q.cos * dist); p.y = car.mundo.altura(p.x, p.z) + alto; const x = q.x + q.sen * 10, z = q.z + q.cos * 10; e.camara.up.set(0, 1, 0); e.camara.lookAt(x, car.mundo.altura(x, z), z); e.camara.updateMatrixWorld(); const m = e.post.conMovimiento; e.post.conMovimiento = false; e.dibujar(1 / 60); e.dibujar(1 / 60); e.post.conMovimiento = m; };
