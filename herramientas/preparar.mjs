// Convierte lo que hay en fuentes/ a lo que carga el juego (public/).
// node herramientas/preparar.mjs            todo
// node herramientas/preparar.mjs <filtro>   solo las salidas cuya ruta contenga el filtro: suelo/mossy, modelos/lince, img/…
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { availableParallelism } from 'node:os';

const filtro = process.argv[2] ?? '', T = 'fuentes/texturas', tareas = [];
const SUELOS = 'red_mud_stones dry_ground_rocks cliff_side gravelly_sand brown_mud_03 brown_mud_rocks_01 rock_face_04 rocky_terrain_02 brown_mud burned_ground_01 terrain_red_01 aerial_beach_01 coast_sand_02 damp_beach_sand rock_face_03 forest_ground_04 forest_leaves_02 mossy_rock'.split(' ');
// Oclusión (R), rugosidad (G) y metal (B) en una sola imagen 4:4:4, para que los canales no se mezclen.
const arm = (sal, ao, rug, t) => ff(sal, '-i', ao ?? rug, '-i', rug, '-filter_complex', `[0]scale=${t}:${t},setsar=1,format=gray${ao ? '' : ',geq=lum=255'}[r];[1]scale=${t}:${t},setsar=1,format=gray,split[g][x];[x]geq=lum=0[b];[g][b][r]mergeplanes=0x001020:gbrp,format=yuvj444p[o]`, '-map', '[o]', '-q:v', 4);
const ROCAS = 'namaqualand_boulder_03 namaqualand_boulder_04 namaqualand_boulder_05 rock_09 rock_moss_set_01 quiver_tree_02'.split(' ');
const MODELOS = 'moto125 moto250 moto450 motoraid quad400 quad4x4 quad700 coyote escarabajo chacal lince gato halcon nomada centella coloso ranchera cabra mamut acorazado siroco titan rayo cantera'.split(' ');
for (const d of ['mat/suelo', 'mat/cielo', 'mat/hoja', 'mat/roca', 'mat/planta', 'modelos', 'img']) mkdirSync(`public/${d}`, { recursive: true });

const orden = (p, a) => new Promise((ok, no) => { const h = spawn(p, a); let e = ''; h.stderr.on('data', (d) => (e += d)); h.on('close', (c) => (c ? no(new Error(`${p}: ${e.slice(0, 300)}`)) : ok())); });
const ff = (sal, ...a) => tareas.push([sal, () => orden('ffmpeg', ['-v', 'error', '-y', ...a.map(String), '-frames:v', '1', `public/${sal}`])]);
const webp = (sal, de, t, q) => ff(sal, '-i', de, '-vf', `scale=${t}:${t}:flags=lanczos`, '-c:v', 'libwebp', '-quality', q);

// Suelo a 2048. n = normal XY + rugosidad; h = altura + oclusión. En JPG 4:4:4 para no mezclar los canales.
for (const n of SUELOS) {
  const f = (x) => `${T}/${n}/${x}.jpg`, m = (t) => `scale=${t}:${t},setsar=1`;
  webp(`mat/suelo/${n}_c.webp`, f('color'), 2048, 76);
  ff(`mat/suelo/${n}_n.jpg`, '-i', f('normal'), '-i', f('rug'), '-filter_complex', `[0]${m(2048)},format=gbrp,extractplanes=r+g[r][g];[1]${m(2048)},format=gray[b];[g][b][r]mergeplanes=0x001020:gbrp,format=yuvj444p[o]`, '-map', '[o]', '-q:v', 5);
  ff(`mat/suelo/${n}_h.jpg`, '-i', f('alt'), '-i', f('ao'), '-filter_complex', `[0]${m(1024)},format=gray,split[r][x];[1]${m(1024)},format=gray[g];[g][x][r]mergeplanes=0x001020:gbrp,format=yuvj444p[o]`, '-map', '[o]', '-q:v', 4);
}
for (const [n, t] of [['metal_plate', 1024], ['weathered_brown_planks', 1024], ['pine_bark', 512], ['palm_tree_bark', 512], ['bark_willow_02', 512], ['rusty_metal_02', 1024]]) { webp(`mat/hoja/${n}_c.webp`, `${T}/${n}/color.jpg`, t, 78); webp(`mat/hoja/${n}_n.webp`, `${T}/${n}/normal.jpg`, t, 82); arm(`mat/hoja/${n}_arm.jpg`, `${T}/${n}/ao.jpg`, `${T}/${n}/rug.jpg`, t); }
for (const n of ROCAS) for (const [m, s, q] of [['diff', 'c', 80], ['nor_gl', 'n', 84]]) webp(`mat/roca/${n}_${s}.webp`, `fuentes/modelos/${n}/textures/${n}_${m}_1k.jpg`, 1024, q);
for (const n of ROCAS) { const t = `fuentes/modelos/${n}/textures/${n}`; if (n === 'rock_moss_set_01') arm(`mat/roca/${n}_arm.jpg`, null, `${t}_rough_1k.jpg`, 1024); else ff(`mat/roca/${n}_arm.jpg`, '-i', `${t}_arm_1k.jpg`, '-vf', 'format=yuvj444p', '-q:v', 4); }
for (const [n, f] of [['fern_02', 'fern_02'], ['anthurium_botany_01', 'anthurium_botany_01'], ['calathea_orbifolia_01', 'calathea_orbifolia_01'], ['pachira_aquatica_01', 'pachira_aquatica_01_leaves']]) webp(`mat/planta/${n}.webp`, `fuentes/modelos/${n}/textures/${f}_diff_1k.jpg`, 512, 82);
for (const n of ['canon', 'valle', 'caldera', 'playa', 'jungla']) tareas.push([`img/${n}.webp`, async () => copyFileSync(`fuentes/portadas/${n}.webp`, `public/img/${n}.webp`)]);

// Geometría: cuantizada y comprimida con meshopt, y empaquetada con gzip sin pérdida (.glz), que el navegador abre sin ayuda.
const empaquetar = (de, a) => writeFileSync(a, gzipSync(readFileSync(de), { level: 9 }));
for (const n of MODELOS) tareas.push([`modelos/${n}.glz`, async () => { const t = `herramientas/salida/${n}.glb`; await orden(process.execPath, ['node_modules/gltfpack/cli.js', '-i', `fuentes/glb/${n}.glb`, '-o', t, '-cc', '-kn', '-km', '-kv', '-vp', '15', '-vn', '9', '-vtf']); empaquetar(t, `public/modelos/${n}.glz`); rmSync(t); }]);
for (const [d, l] of [['roca', ['namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'rock_09', 'rock_moss_set_01_0', 'rock_moss_set_01_1', 'rock_moss_set_01_2', 'quiver_tree_02']], ['planta', ['fern_02', 'anthurium_botany_01', 'calathea_orbifolia_01', 'pachira_aquatica_01']]]) for (const n of l) tareas.push([`mat/${d}/${n}.glz`, async () => empaquetar(`fuentes/ligeros/${d}/${n}.glb`, `public/mat/${d}/${n}.glz`)]);

mkdirSync('herramientas/salida', { recursive: true });
const cola = tareas.filter(([s]) => s.includes(filtro)); let i = 0, mal = 0;
await Promise.all(Array.from({ length: Math.max(2, availableParallelism() >> 1) }, async () => { while (i < cola.length) { const [s, f] = cola[i++]; try { await f(); } catch (e) { mal++; console.error(s, e.message); } } }));
console.log(cola.length - mal, 'archivos listos', mal ? `y ${mal} con fallo` : ''); if (mal) process.exitCode = 1;

// Hojas con transparencia deducida: la rama de abeto por su mapa de normales y la hierba por su fondo negro.
if (!filtro || filtro === 'hojas') {
  const crudo = (f, w) => spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=${w}:${w}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e9 }).stdout;
  const guardar = (b, w, h, f) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-c:v', 'libwebp', '-quality', '84', '-frames:v', '1', f], { input: b }); if (r.status) console.error(String(r.stderr)); };
  const F = 'fuentes/modelos/fir_tree_01/textures/fir_tree_01_twig_', c = crudo(`${F}diff_1k.jpg`, 1024), n = crudo(`${F}nor_gl_1k.jpg`, 1024), W = 1024;
  // Recortes de cada ramita en el atlas original: x, y, ancho, alto. Salida: tira de 4 celdas de 512.
  const R = [[300, 380, 360, 420], [650, 455, 330, 420], [655, 15, 330, 370], [300, 380, 360, 420]], o = Buffer.alloc(1024 * 1024 * 4);
  R.forEach(([x0, y0, w, h], k) => { const cx = (k % 2) * 512, cy = (k >> 1) * 512, e = Math.max(w, h) / 500; for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const u = Math.round(x0 + w / 2 + (x - 256) * e), v = Math.round(y0 + h - (511 - y) * e), q = ((cy + y) * 1024 + cx + x) * 4; if (u < x0 || v < y0 || u >= x0 + w || v >= y0 + h) continue; const i = (v * W + u) * 3;
    const d = Math.abs(n[i] - 116) + Math.abs(n[i + 1] - 115) + Math.abs(n[i + 2] - 233), sub = 511 - y, fuera = sub < 190 && Math.abs(x - 256) > 34 + sub * 0.86 ? 0 : 1, a = fuera * Math.max(0, Math.min(1, (d - 34) / 46)); o[q] = c[i]; o[q + 1] = c[i + 1]; o[q + 2] = c[i + 2]; o[q + 3] = a * 255; } });
  // Se extiende el color hacia fuera para que los mipmaps no saquen halos.
  for (let p = 0; p < 6; p++) for (let i = 4096; i < o.length - 4096; i += 4) if (!o[i + 3] && !o[i]) for (const s of [4, -4, 4096, -4096]) if (o[i + s]) { o[i] = o[i + s]; o[i + 1] = o[i + s + 1]; o[i + 2] = o[i + s + 2]; break; }
  guardar(o, 1024, 1024, `public/mat/hoja/abeto.webp`);
  const g = crudo('fuentes/modelos/grass_medium_01/textures/grass_medium_01_diff_1k.jpg', 1024), q = Buffer.alloc(1024 * 512 * 4), Y0 = 744;
  for (let y = 0; y < 280; y++) for (let x = 0; x < 1024; x++) { const i = ((Y0 + y) * 1024 + x) * 3, j = (Math.round(y * 1.82) * 1024 + x) * 4, l = Math.max(g[i], g[i + 1], g[i + 2]); for (let r = 0; r < 2; r++) { const k = j + r * 4096; if (k < q.length) { q[k] = Math.max(g[i], 40); q[k + 1] = Math.max(g[i + 1], 48); q[k + 2] = g[i + 2]; q[k + 3] = (x > 180 && x < 500 && y < 142) || (x > 580 && x < 830 && y < 128) || (y > 142 && y < 272 && ((x > 15 && x < 190) || (x > 235 && x < 505) || (x > 575 && x < 830))) ? Math.max(0, Math.min(255, (l - 22) * 6)) : 0; } } }
  guardar(q, 1024, 512, `public/mat/hoja/hierba.webp`);
}
