import { mezclarFilas } from './generador.js';
import { circuitoPorId } from './circuitos.js';
self.onmessage = ({ data: { id, D, b0, b1 } }) => { const m = mezclarFilas(circuitoPorId(id), D, b0, b1); self.postMessage(m, [m.H.buffer, m.control.buffer]); };
