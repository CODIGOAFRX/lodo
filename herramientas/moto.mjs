// Mide si la moto obedece al manillar en terreno irregular: node herramientas/moto.mjs [modelo]
//  sola   grados que se desvía en 2,5 s sin tocar el manillar (media y peor caso)
//  gira   grados que gira en 1 s a tope de manillar, a la izquierda y a la derecha
import { circuitoPorId } from '../src/mundo/circuitos.js';
import { mundo } from './cache.mjs';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
await iniciarFisica();
export function medir(modelo = 'moto250', circuitos = ['valle', 'canon', 'jungla'], cada = 97) {
  const G = 180 / Math.PI, sola = [], gira = [], pide = [];
  for (const id of circuitos) {
    const c = circuitoPorId(id), car = new Carrera(c, mundo(c), { rivales: 0, jugador: modelo }), v = car.vehiculos[0], p = car.caminos.principal;
    const probar = (i, d, vel, giro, seg) => {
      v.colocar(p.x[i] + p.tz[i] * d, p.z[i] - p.tx[i] * d, Math.atan2(p.tx[i], p.tz[i]), vel); let total = 0, antes = Math.atan2(v.lz[0], v.lz[2]);
      for (let k = 0; k < seg * 120; k++) { const t = k / 120; Object.assign(v.entrada, { gas: v.vel < vel ? 1 : 0.2, freno: 0, giro: t > 0.4 ? giro : 0, mano: 0, turbo: false, cabeceo: 0 }); v.paso(1 / 120); car.mundo.paso(); const a = Math.atan2(v.lz[0], v.lz[2]); let q = a - antes; if (q > Math.PI) q -= 2 * Math.PI; if (q < -Math.PI) q += 2 * Math.PI; if (t > 0.4) total += q; antes = a; if (v.ly[1] < 0.2) break; }
      return total * G;
    };
    // Rectas sin saltos ni estructuras, por el centro y por los bordes, donde el suelo cae de lado.
    for (let i = 60; i < p.n - 120; i += cada) { const s = i * p.paso; if (p.elementos.some((e) => ['salto', 'rampa', 'puente', 'vado'].includes(e.tipo) && s > e.s0 - 60 && s < e.fin + 5)) continue; for (const d of [-0.7, 0, 0.7]) { sola.push(Math.abs(probar(i, d * p.ancho[i], 18, 0, 2.5))); if (d === 0) for (const g of [1, -1]) { gira.push(probar(i, 0, 18, g, 1.4) * g); } } }
    car.destruir();
  }
  const o = (l) => [...l].sort((a, b) => a - b), q = (l, k) => o(l)[Math.floor((l.length - 1) * k)].toFixed(0);
  return { modelo, casos: sola.length, sola: `media ${(sola.reduce((a, b) => a + b, 0) / sola.length).toFixed(1)}º · peor 10 % ${q(sola, 0.9)}º · máx ${q(sola, 1)}º`, gira: `mín ${q(gira, 0)}º · típico ${q(gira, 0.5)}º · máx ${q(gira, 1)}º`, soloMedia: sola.reduce((a, b) => a + b, 0) / sola.length, solo90: Number(q(sola, 0.9)), giraMin: Number(q(gira, 0.05)), giraMed: Number(q(gira, 0.5)) };
}
if (process.argv[1]?.endsWith('moto.mjs')) for (const m of (process.argv[2] ?? 'moto250,motoraid').split(',')) console.log(medir(m));
