// Dónde van las pantallas que guían y los carriles de aceleración. Sin gráficos: también lo usan la física y la IA.
import { limitar, modulo } from '../util.js';

/** Dibujo de cada pantalla. El orden es el de la lámina de `graficos/pantallas.js`. */
export const DIBUJOS = ['izquierda', 'derecha', 'cerrada-izquierda', 'cerrada-derecha', 'salto', 'vacio', 'puente', 'caida', 'barro', 'agua', 'acelera', 'rampa', 'ruta0', 'ruta1', 'ruta2', 'recto'];

const punto = (cam, i, d) => { i = cam.idx(Math.round(i)); return { x: cam.x[i] + cam.tz[i] * d, z: cam.z[i] - cam.tx[i] * d, rumbo: Math.atan2(cam.tx[i], cam.tz[i]), i, d, cam }; };

/** Pantallas de un circuito: `lateral` va sobre un poste junto a la pista y `portico`, cruzado por encima. */
export function pantallas({ principal: p, alternos }) {
  const l = [], libre = (cam, i, hueco) => !l.some((q) => q.cam === cam && Math.abs(modulo(q.i - i + cam.n / 2, cam.n) - cam.n / 2) < hueco), obra = (cam, s) => cam.elementos.some((e) => (e.tipo === 'puente' || e.tipo === 'salto' || e.tipo === 'rampa' || e.tipo === 'vado') && s > e.s0 - 6 && s < e.fin + 3);
  const poner = (cam, i, lado, dibujo, mas = {}) => { i = cam.idx(Math.round(i)); for (let k = 0; k < 30 && obra(cam, i * cam.paso); k++) i = cam.idx(i - 1); l.push({ tipo: 'lateral', dibujo, ...punto(cam, i, lado * (cam.ancho[i] + 3.4)), ...mas }); };
  // Desvíos: un pórtico antes de cada ruta alternativa, con las dos opciones.
  alternos.forEach((a, k) => {
    const i = p.idx(a.i0 - 62), j = Math.min(a.n - 1, 45), lado = Math.sign(p.lateral(a.x[j], a.z[j], p.cercano(a.x[j], a.z[j], a.i0 + 40, 60, 90))) || 1; // 1 = la ruta sale por la izquierda
    let q = i; for (let n = 0; n < 60 && obra(p, q * p.paso); n++) q = p.idx(q - 1);
    l.push({ tipo: 'portico', dibujo: `ruta${k}`, lado, ...punto(p, q, 0), ancho: p.ancho[q] + 2.2 });
  });
  for (const cam of [p, ...alternos]) {
    // Avisos de lo que viene.
    for (const e of cam.elementos) {
      const d = { salto: e.vacio ? 'vacio' : 'salto', rampa: 'rampa', puente: e.lanza ? 'vacio' : 'puente', precipicio: 'caida', vado: 'agua' }[e.tipo]; if (!d) continue;
      const i = e.s0 / cam.paso - (e.vacio || e.lanza ? 85 : 48); if ((!cam.cerrado && i < 12) || !libre(cam, i, d === 'vacio' ? 25 : 60)) continue;
      poner(cam, i, e.tipo === 'precipicio' ? -(e.lado || 1) : (Math.floor(e.s0) % 2 ? 1 : -1), d);
    }
    // Curvas: una pantalla por fuera a la entrada y, si es cerrada, otra en el vértice.
    for (let i = 0, ultimo = -200; i < cam.n; i++) {
      if (Math.abs(cam.k[i]) < 0.0125 || i - ultimo < 85) continue;
      let pico = i; for (let j = i; j < i + 70 && (cam.cerrado || j < cam.n); j++) if (Math.abs(cam.k[cam.idx(j)]) > Math.abs(cam.k[cam.idx(pico)])) pico = j;
      ultimo = pico; const k = cam.k[cam.idx(pico)], fuera = -Math.sign(k), cerrada = Math.abs(k) > 0.0185, hacia = k > 0 ? 'izquierda' : 'derecha';
      if (!cam.cerrado && (pico < 15 || pico > cam.n - 12)) continue;
      if (libre(cam, pico - 26, 22)) poner(cam, pico - 26, fuera, cerrada ? `cerrada-${hacia}` : hacia); if (cerrada && libre(cam, pico + 6, 22)) poner(cam, pico + 6, fuera, `cerrada-${hacia}`);
    }
  }
  return l;
}

/** Altura del pie de una pantalla y, si la ladera la enterraría, el otro lado de la pista. */
export function asentar(q, altura) {
  const piso = q.cam.y[q.i]; let { x, z, d } = q; if (altura(x, z) > piso + 1.6) { d = -d; ({ x, z } = punto(q.cam, q.i, d)); if (altura(x, z) > piso + 1.6) return null; }
  // Mira a quien llega, un poco girada hacia el centro de la pista.
  return { ...q, x, z, d, y: Math.max(altura(x, z), piso - 0.6), suelo: altura(x, z), giro: q.rumbo + Math.PI + Math.sign(d) * 0.3 };
}

export const CARRIL = { largo: 17, ancho: 3.6 };
/** Carriles de aceleración: en rectas limpias, a un lado, y centrados antes de los saltos al vacío. */
export function carriles({ principal: p, alternos }) {
  const l = [], poner = (cam, i, d) => { const q = punto(cam, i, d); l.push({ ...q, sen: Math.sin(q.rumbo), cos: Math.cos(q.rumbo) }); };
  const libre = (cam, a, b) => !cam.elementos.some((e) => !['barro', 'precipicio', 'pared', 'lomas'].includes(e.tipo) && a < e.fin + 12 && b > e.s0), recta = (cam, i, n, tope) => { for (let j = 0; j < n; j += 4) if (Math.abs(cam.k[cam.idx(i + j)]) > tope) return false; return true; };
  for (const cam of [p, ...alternos]) {
    for (const e of cam.elementos) if (e.vacio) { const i = Math.round((e.s0 - 58) / cam.paso); if (i > 14 && libre(cam, i * cam.paso, i * cam.paso + CARRIL.largo) && recta(cam, i, 40, 0.014)) poner(cam, i, 0); }
    let ultimo = -1e9, lado = 1; for (let i = cam.cerrado ? 40 : 45; i < cam.n - (cam.cerrado ? 60 : 90); i += 6) {
      const s = i * cam.paso; if (i - ultimo < (cam.cerrado ? 300 : 200) || !recta(cam, i - 6, 90, 0.0085) || !recta(cam, i + 84, 50, 0.0135) || !libre(cam, s - 8, s + CARRIL.largo + 95)) continue;
      if (cam.elementos.some((e) => e.tipo === 'precipicio' && s < e.fin && s + 125 > e.s0)) continue; // con el empujón no da tiempo a frenar
      if (cam === p && alternos.some((a) => Math.abs(i - a.i0) < 60 || Math.abs(i - a.i1) < 40)) continue;
      poner(cam, i, lado * limitar(cam.ancho[i] - 4.4, 0, 5)); lado = -lado; ultimo = i;
    }
  }
  return l;
}
/** Carril que pisa un punto, o null. */
export function enCarril(lista, x, z) { for (const c of lista) { const dx = x - c.x, dz = z - c.z, u = dx * c.sen + dz * c.cos; if (u > -0.5 && u < CARRIL.largo + 0.5 && Math.abs(dx * c.cos - dz * c.sen) < CARRIL.ancho / 2 + 0.5) return c; } return null; }
