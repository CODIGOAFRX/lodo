// Carga de imágenes y modelos del juego. Los modelos viajan empaquetados con gzip (.glz).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = import.meta.env.BASE_URL, imagenes = new THREE.TextureLoader(), gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Imagen de public/mat como textura. `dato` indica que no es color. */
export async function imagen(ruta, { repetir = false, dato = false, aniso = 8 } = {}) {
  const t = await imagenes.loadAsync(`${BASE}mat/${ruta}`); t.colorSpace = dato ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = aniso; if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** Baja archivos de public/mat a la caché del navegador mientras se hace otra cosa. */
export const adelantar = (rutas) => { for (const r of rutas) fetch(`${BASE}mat/${r}`, { priority: 'low' }).then((x) => x.arrayBuffer()).catch(() => {}); };

/** Escena de un modelo empaquetado. */
export async function escena(ruta) {
  const r = await fetch(`${BASE}${ruta}.glz`); if (!r.ok) throw new Error(`No se ha podido cargar ${ruta} (${r.status})`);
  const datos = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { scene } = await gltf.parseAsync(datos, ''); scene.updateMatrixWorld(true); return scene;
}

/** Geometría de la primera malla de un modelo de decorado. */
export async function geometria(ruta) { let m; (await escena(`mat/${ruta}`)).traverse((o) => { if (o.isMesh) m ??= o; }); return m.geometry.clone().applyMatrix4(m.matrixWorld); }
