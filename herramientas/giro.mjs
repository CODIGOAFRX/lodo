// Banco de conducción en llano: node herramientas/giro.mjs [vehículos]. Mide con teclas todo o nada, como un jugador.
import { iniciarFisica, MundoFisico } from '../src/fisica/mundo.js';
import { Vehiculo } from '../src/fisica/vehiculo.js';
import { VEHICULOS } from '../src/fisica/fichas.js';
import { N } from '../src/mundo/generador.js';
import { limitar } from '../src/util.js';
await iniciarFisica();
const control = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) control[i * 4 + 1] = 255;
const m = new MundoFisico({ H: new Float32Array(N * N), control, aguas: [], decorado: [] }, 'canon'), g = 180 / Math.PI;
const ids = process.argv[2]?.split(',') ?? ['moto', 'quad', 'buggy', 'rally', 'trofeo', 'bestia', 'camion'];
const R = Number(process.env.TECLA ?? 6.5);
function correr(f, v0, seg, mando) {
  const v = new Vehiculo(m, f); v.colocar(0, 0, 0, v0, 0.05); let s = 0, ant = 0, ang = 0; const r = [];
  for (let i = 0; i < seg * 120; i++) { const t = i / 120, e = mando(t, v), o = e.giro ?? 0, k = (o === 0 ? 10 : o * s < 0 ? 12 : R) / 120; s += limitar(o - s, -k, k); Object.assign(v.entrada, { gas: 0, freno: 0, mano: 0, turbo: false, cabeceo: 0 }, e, { giro: s }); v.paso(1 / 120); m.paso();
    const h = Math.atan2(v.lz[0], v.lz[2]); ang += Math.atan2(Math.sin(h - ant), Math.cos(h - ant)); ant = h; const vh = Math.hypot(v.v[0], v.v[2]), b = vh > 2 ? Math.atan2(v.lat, v.vel) * g : 0; r.push({ t, ang: ang * g, b, v: vh, r: v.w[1], ly: v.ly[1], x: v.p[0], z: v.p[2] }); }
  v.destruir(); return r;
}
const hasta = (r, a) => (r.find((q) => Math.abs(q.ang) >= a)?.t ?? NaN).toFixed(2), mb = (r) => Math.max(...r.map((q) => Math.abs(q.b))).toFixed(0);
for (const id of ids) {
  const f = VEHICULOS.find((q) => q.id === id), gas = (t, v) => ({ giro: t > 0.3 ? 1 : 0, gas: v.vel < 17 ? 1 : 0.35 });
  const a = correr(f, 16.7, 4, gas), b = correr(f, 25, 4, (t) => ({ giro: t > 0.3 ? 1 : 0, gas: 0.5 })), c = correr(f, 13, 3.4, (t) => ({ giro: t > 0.2 && t < 2.2 ? 1 : 0, gas: t > 0.9 ? 1 : 0.2 })), d = correr(f, 18, 2.6, (t) => ({ giro: t > 0.3 ? 1 : 0, mano: t > 0.5 && t < 1.1 ? 1 : 0, gas: t > 1.1 ? 1 : 0 })), e = correr(f, 25, 3, (t) => ({ giro: t > 0.3 && t < 0.8 ? 1 : 0, gas: 1 }));
  console.log(id.padEnd(7), '60km/h 45º', hasta(a, 45), '90º', hasta(a, 90), 'deriva', mb(a), 'vf', a.at(-1).v.toFixed(0), '| 90km/h 45º', hasta(b, 45), '90º', hasta(b, 90), 'deriva', mb(b), '| gas a fondo: deriva', mb(c), 'al acabar', c.at(-1).b.toFixed(0), 'giro', c.at(-1).ang.toFixed(0), '| mano: 90º', hasta(d, 90), 'deriva', mb(d), '| recto tras girar: r', e.at(-1).r.toFixed(2), 'b', e.at(-1).b.toFixed(0), '| vuelco', Math.min(...[a, b, c, d, e].flat().map((q) => q.ly)).toFixed(2));
}
