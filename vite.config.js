import { defineConfig } from 'vite';
import { writeFile, mkdir } from 'node:fs/promises';

const RUTA = '/proyecto/lodo/';
// Cabeceras del Worker: el código lleva huella en el nombre y se guarda un año; los materiales, una semana.
const CABECERAS = `${RUTA}*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; connect-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), camera=(), microphone=(), gamepad=(self), fullscreen=(self)

${RUTA}assets/*
  Cache-Control: public, max-age=31536000, immutable
${['mat', 'modelos', 'img'].map((d) => `\n${RUTA}${d}/*\n  Cache-Control: public, max-age=604800\n`).join('')}`;
const cabeceras = { name: 'cabeceras', apply: 'build', async closeBundle() { await writeFile('dist/_headers', CABECERAS); } };

// Solo en desarrollo: el banco de pruebas guarda aquí las imágenes de portada (fuentes/portadas); luego `preparar.mjs img/` las aligera).
const guardarImagen = { name: 'guardar-imagen', apply: 'serve', configureServer(s) { s.middlewares.use('/__imagen', async (q, r) => { const n = new URL(q.url, 'http://x').searchParams.get('n') ?? ''; if (q.method !== 'POST' || !/^[a-z]+$/.test(n)) { r.statusCode = 400; return r.end(); } const t = []; for await (const c of q) t.push(c); await mkdir('fuentes/portadas', { recursive: true }); await writeFile(`fuentes/portadas/${n}.webp`, Buffer.concat(t)); r.end('ok'); }); } };

// En producción cuelga de /proyecto/lodo/; en desarrollo, de la raíz.
export default defineConfig(({ command }) => ({ base: command === 'build' ? RUTA : '/', plugins: [guardarImagen, cabeceras], worker: { format: 'es' }, build: { outDir: `dist${RUTA}`, emptyOutDir: true, rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules.three/ }] } } }, target: 'es2022', cssMinify: false, /* el minificador junta font y font-stretch en una regla no válida */  assetsInlineLimit: 0, chunkSizeWarningLimit: 6000 } }));
