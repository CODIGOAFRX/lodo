// Une cuatro fotos con transparencia en un atlas 2×2 y extiende el color fuera del recorte para que no salgan halos.
// node herramientas/atlas.mjs <salida> <foto1> <foto2> <foto3> <foto4>
import { spawnSync } from 'node:child_process';
const [sal, ...f] = process.argv.slice(2), W = 512, A = W * 2, o = Buffer.alloc(A * A * 4);
f.forEach((q, k) => { const b = spawnSync('ffmpeg', ['-v', 'error', '-i', q, '-vf', `scale=${W}:${W}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e9 }).stdout; for (let y = 0; y < W; y++) b.copy(o, (((k >> 1) * W + y) * A + (k % 2) * W) * 4, y * W * 4, (y + 1) * W * 4); });
const ok = new Uint8Array(A * A); for (let i = 0; i < A * A; i++) if (o[i * 4 + 3] > 40) ok[i] = 1; else { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = 0; }
for (let p = 0; p < 24; p++) { const n = ok.slice(); for (let y = 1; y < A - 1; y++) for (let x = 1; x < A - 1; x++) { const i = y * A + x; if (ok[i]) continue; let r = 0, g = 0, b = 0, c = 0; for (const d of [1, -1, A, -A]) if (ok[i + d]) { r += o[(i + d) * 4]; g += o[(i + d) * 4 + 1]; b += o[(i + d) * 4 + 2]; c++; } if (c) { o[i * 4] = r / c; o[i * 4 + 1] = g / c; o[i * 4 + 2] = b / c; n[i] = 1; } } ok.set(n); }
for (let i = 0; i < A * A; i++) if (ok[i] && o[i * 4 + 3] < 3) o[i * 4 + 3] = 3; // con alfa cero WebP tira el color
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${A}x${A}`, '-i', '-', '-c:v', 'libwebp', '-quality', '86', '-frames:v', '1', sal], { input: o, maxBuffer: 1e9 }); if (r.status) console.error(String(r.stderr));
