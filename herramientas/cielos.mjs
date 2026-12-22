// Convierte los cielos HDR a WebP de 8 bits con curva logarítmica (solo el hemisferio superior) y localiza el sol.
// node herramientas/cielos.mjs <nombre> <salida> [solo-sol]
import { readFileSync } from 'node:fs'; import { spawnSync } from 'node:child_process';
const [n, sal, solo] = process.argv.slice(2), b = readFileSync(`fuentes/cielos/${n}.hdr`); let p = 0; const linea = () => { let s = ''; while (b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s; };
let l; while ((l = linea()) !== ''); const [, H, , W] = linea().split(' ').map((x, i) => (i % 2 ? Number(x) : x)); const M = Math.ceil(H * 0.53), px = new Float32Array(W * M * 3), sc = new Uint8Array(W * 4);
for (let y = 0; y < M; y++) {
  p += 4; for (let c = 0; c < 4; c++) { let x = 0; while (x < W) { let k = b[p++]; if (k > 128) { k -= 128; const v = b[p++]; while (k--) sc[c * W + x++] = v; } else while (k--) sc[c * W + x++] = b[p++]; } }
  for (let x = 0; x < W; x++) { const f = 2 ** (sc[3 * W + x] - 136); for (let c = 0; c < 3; c++) px[(y * W + x) * 3 + c] = sc[c * W + x] * f; }
}
let m = [0, 0, 0], sx = 0, sy = 0, sw = 0; for (let i = 0; i < W * M; i++) { const v = px[i * 3 + 1]; if (v > m[0]) m = [v, i % W, (i / W) | 0]; }
for (let y = Math.max(0, m[2] - 20); y < Math.min(M, m[2] + 20); y++) for (let x = m[1] - 20; x < m[1] + 20; x++) { const i = y * W + ((x + W) % W), v = px[i * 3 + 1]; if (v > m[0] * 0.5) { sx += x * v; sy += y * v; sw += v; } }
const media = [0, 0, 0]; let w = 0; for (let y = 0; y < H / 2; y += 4) { const c = Math.cos((0.5 - y / H) * Math.PI); for (let x = 0; x < W; x += 4) { for (let k = 0; k < 3; k++) media[k] += Math.min(8, px[(y * W + x) * 3 + k]) * c; w += c; } }
const hor = [0, 0, 0]; for (let x = 0; x < W; x += 4) for (let k = 0; k < 3; k++) hor[k] += px[((H / 2 - 40) * W + x) * 3 + k] / (W / 4);
console.log(JSON.stringify({ n, W, H, sol: { u: +(sx / sw / W).toFixed(4), altura: +((0.5 - sy / sw / H) * 180).toFixed(1), max: +m[0].toFixed(0) }, media: media.map((v) => +(v / w).toFixed(3)), horizonte: hor.map((v) => +v.toFixed(3)) }));
if (!solo) {
  const K = 32, cod = (v) => Math.round(255 * Math.min(1, Math.log2(1 + v * 24) / Math.log2(1 + K * 24))), out = Buffer.alloc(W * M * 3); for (let i = 0; i < W * M * 3; i++) out[i] = cod(px[i]);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${M}`, '-i', '-', '-c:v', 'libwebp', '-quality', '88', '-frames:v', '1', sal], { input: out, maxBuffer: 1e9 }); if (r.status) console.error(String(r.stderr));
}
