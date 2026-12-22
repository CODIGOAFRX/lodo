// Un jugador que corta campo a través hacia los atajos: cuenta las veces que la carrera lo recoloca sin que se haya caído.
// node herramientas/atajos.mjs [circuito] [detalle]
import { CIRCUITOS } from '../src/mundo/circuitos.js';
import { mundo } from './cache.mjs';
import { iniciarFisica } from '../src/fisica/mundo.js';
import { Carrera } from '../src/juego/carrera.js';
import { velocidades } from '../src/ia/linea.js';
import { limitar } from '../src/util.js';
await iniciarFisica();
export function cortar(id, detalle = false, modelo = 'coloso', pruebas = [[-40, 14], [0, 30], [25, 55], [60, 95], [100, 150]]) {
  const c = CIRCUITOS.find((x) => x.id === id), m = mundo(c), r = { circuito: id, entradas: 0, injustas: 0, caidas: 0, atras: 0 };
  const car = new Carrera(c, m, { rivales: 0, jugador: modelo }), v = car.vehiculos[0], p = car.caminos.principal, s = car.seguimiento[0]; car.estado = 'carrera'; car.cuenta = 0;
  car.caminos.alternos.forEach((a, k) => {
    // Se entra al atajo desde antes, a tiempo, tarde y muy tarde; y se sale de él antes de que acabe.
    for (const [sale, entra] of pruebas) {
      const i0 = p.idx(a.i0 + sale), j0 = Math.min(a.n - 40, entra); r.entradas++;
      v.colocar(p.x[i0], p.z[i0], Math.atan2(p.tx[i0], p.tz[i0]), 16); Object.assign(s, { camino: p, i: i0, total: i0, d: 0, vuelve: 0, perdido: 0, volcado: 0, alto: v.com[1] }); car.corredores[0].final = null; car.sucesos.length = 0;
      let dentro = false, vuelo = 0, causa = '';
      for (let t = 0; t < 14 * 60; t++) {
        const cerca = a.cercanoGlobal(v.com[0], v.com[2]), dist = Math.hypot(v.com[0] - a.x[cerca], v.com[2] - a.z[cerca]); if (dist < a.ancho[cerca]) dentro = true;
        const q = dentro ? Math.min(a.n - 1, cerca + 14) : j0; if (dentro && cerca > a.n - 30) break;
        const dx = a.x[q] - v.com[0], dz = a.z[q] - v.com[2], ang = Math.atan2(dx * v.lz[2] - dz * v.lz[0], dx * v.lz[0] + dz * v.lz[2]), vo = dentro ? velocidades(a, v.f, car.mundo)[cerca] * 0.9 : 15;
        Object.assign(v.entrada, { giro: limitar(ang * 2.4, -1, 1), gas: v.vel < vo ? 1 : 0, freno: v.vel > vo + 3 ? 1 : 0, mano: 0, turbo: false, cabeceo: 0 }); vuelo = Math.max(vuelo * 0.985, v.tAire);
        const antes = [v.com[0], v.com[1], v.com[2]], total = s.total, cam = s.camino, ex = s.exceso; car.paso(); car.paso(); let fin = false;
        for (const e of car.sucesos.splice(0)) if (['cae', 'agua', 'explota', 'vuelca'].includes(e.tipo)) causa = e.tipo; else if (e.tipo === 'reaparece') { fin = true; const suelo = antes[1] - car.mundo.altura(antes[0], antes[2]), justa = causa !== '', avance = s.total - total; if (avance < -4) r.haciaAtras = (r.haciaAtras ?? 0) + 1; if (justa) r.caidas++; else r.injustas++; const atras = Math.hypot(v.com[0] - antes[0], v.com[2] - antes[2]); r.atras = Math.max(r.atras, atras); if (detalle) console.log(`  ${a.nombre} ${sale}/${entra} ${justa ? causa : 'INJUSTA'} a los ${(t / 60).toFixed(1)} s · ruta ${cam.nombre ?? 'principal'} · a ${ex.toFixed(0)} m del borde · altura sobre el suelo ${suelo.toFixed(1)} · bajo la ruta ${(cam.y[Math.min(cam.n - 1, s.i)] - antes[1]).toFixed(1)} · recolocado a ${atras.toFixed(0)} m · progreso ${(s.total - total).toFixed(0)}`); }
        if (fin) break;
      }
    }
  });
  car.destruir(); return r;
}
if (process.argv[1]?.endsWith('atajos.mjs')) for (const c of CIRCUITOS) if (!process.argv[2] || process.argv[2] === c.id) console.log(cortar(c.id, !!process.argv[3]));
