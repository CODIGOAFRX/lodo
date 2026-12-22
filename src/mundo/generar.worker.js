// Genera un circuito. La fase más lenta va por filas, así que se reparte entre varios hilos.
import { mezclarFilas, N, rematar, trazar } from './generador.js';
import { circuitoPorId } from './circuitos.js';

const POR_FILAS = ['dBorde', 'ladera', 'dOtro', 'enCam', 'suma', 'peso', 'barro', 'techo'];

function repartir(id, c, D, hilos) {
  const H = new Float32Array(N * N), control = new Uint8Array(N * N * 4); let hechos = 0;
  return Promise.all(Array.from({ length: hilos }, (_, k) => new Promise((ok, no) => {
    const b0 = Math.floor((k * N) / hilos), b1 = Math.floor(((k + 1) * N) / hilos), trozo = { regional: D.regional, pasos: D.pasos };
    for (const n of POR_FILAS) trozo[n] = D[n] && D[n].slice(b0 * N, b1 * N);
    const w = new Worker(new URL('./filas.worker.js', import.meta.url), { type: 'module' });
    w.onerror = (e) => { w.terminate(); no(e); };
    w.onmessage = ({ data }) => { H.set(data.H, b0 * N); control.set(data.control, b0 * N * 4); w.terminate(); self.postMessage({ avance: 0.4 + (0.3 * ++hechos) / hilos }); ok(); };
    w.postMessage({ id, D: trozo, b0, b1 }, POR_FILAS.filter((n) => trozo[n]).map((n) => trozo[n].buffer));
  }))).then(() => ({ H, control }));
}

self.onmessage = async ({ data: id }) => {
  const c = circuitoPorId(id), avisar = (p) => self.postMessage({ avance: p }), D = trazar(c, avisar), hilos = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
  let m; try { m = await repartir(id, c, D, hilos); } catch { m = mezclarFilas(c, D, 0, N); } // sin hilos anidados, todo aquí
  const mundo = rematar(c, D, m.H, m.control, avisar);
  self.postMessage({ mundo }, [mundo.H.buffer, mundo.control.buffer, mundo.sombra.buffer, mundo.ao.buffer, ...(mundo.brillo ? [mundo.brillo.buffer] : [])]);
};
