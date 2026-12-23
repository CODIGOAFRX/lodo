// Rocas, árboles, hierba y mobiliario de carrera. Todo instanciado y repartido por zonas para descartar lo que no se ve.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { adaptar, RUIDO, U } from './comun.js';
import { ALTURA_GLSL } from './terreno.js';
import { azar } from '../util.js';
import { imagen, geometria } from './cargar.js';
import { geoPalmera, geoSelva, texPalma } from './vegetacion.js';
import { Estructuras } from '../fisica/estructuras.js';
import { MITAD, alturaEn } from '../mundo/generador.js';

const COLOR = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

/** Pinta toda una geometría de un color (atributo por vértice). */
function tinte(g, c, k = 1) {
  g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); COLOR.set(c).multiplyScalar(k);
  for (let i = 0; i < n; i++) { a[i * 3] = COLOR.r; a[i * 3 + 1] = COLOR.g; a[i * 3 + 2] = COLOR.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g;
}
const caja = (x, y, z, w, h, d, c, ry = 0, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateZ(rz); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return tinte(g, c); };
const cil = (x, y, z, r, h, c, seg = 10, r2 = r) => tinte(new THREE.CylinderGeometry(r2, r, h, seg).translate(x, y, z), c);
const barra = (a, b, r, c, seg = 7) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return tinte(g, c); };
const unir = (l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)));


/** Roca escaneada: su propia foto y relieve, con el pie manchado del color del suelo. */
function materialRoca(color, normal, arm, tema, clave) {
  const v = (c) => ({ value: new THREE.Vector3(...c) });
  return adaptar(new THREE.MeshStandardMaterial({ map: color, normalMap: normal, roughnessMap: arm, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) }), {
    clave: `roca-${clave}`, uniformes: { uSeco: v(tema.seco), uTinteR: v(tema.rocaTinte) },
    fragmento: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSeco, uTinteR;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float pie=smoothstep(0.5,0.0,vMundo.y-luzM.g); diffuseColor.rgb=mix(diffuseColor.rgb*uTinteR,uSeco*0.75,pie*0.7); aoM*=mix(1.0,0.5,pie); }'); },
  });
}

/** Abeto con ramas de verdad: cada rama lleva varias ramitas fotografiadas. `lejos` da la versión barata. */
function geoPino(sem, delgado, lejos) {
  const r = azar(sem), l = [], alto = delgado ? 12.5 : 15.5, pisos = lejos ? 9 : delgado ? 19 : 22, N1 = new THREE.Vector3();
  const carta = (org, dir, largo, ancho, rollo, tono) => {
    const g = new THREE.PlaneGeometry(ancho, largo, 1, lejos ? 1 : 2).translate(0, largo * 0.5, 0), p = g.attributes.position, u = g.attributes.uv, c = (r() * 4) | 0;
    for (let q = 0; q < p.count; q++) { const v = p.getY(q) / largo; p.setZ(q, -v * v * largo * 0.16); u.setXY(q, ((c % 2) + 0.02 + u.getX(q) * 0.96) / 2, 1 - ((c >> 1) + 1 - 0.01 - u.getY(q) * 0.97) / 2); }
    g.rotateY(rollo); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); g.translate(org.x, org.y, org.z);
    const n = g.attributes.normal; for (let q = 0; q < p.count; q++) { N1.set(p.getX(q), (p.getY(q) - org.y) * 0.4 + 1.1, p.getZ(q)).normalize(); n.setXYZ(q, N1.x, N1.y, N1.z); } l.push(tinte(g, new THREE.Color(tono, tono, tono)));
  };
  for (let i = 0; i < pisos; i++) {
    const t = i / (pisos - 1), y = alto * (0.12 + 0.85 * t), R = (1 - t) ** 0.85 * (delgado ? 2.1 : 3.3) + 0.35, n = lejos ? 5 : t > 0.88 ? 3 : t > 0.6 ? 5 : 6;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + i * 2.4 + r() * 0.5, cae = 0.05 + (1 - t) * 0.32 - t * 0.55 + (r() - 0.5) * 0.15, dir = new THREE.Vector3(Math.cos(a), -cae, Math.sin(a)).normalize(), tono = 0.55 + 0.5 * t + r() * 0.12;
      if (lejos) { carta(new THREE.Vector3(0, y, 0), dir, R * 1.1, R * 1.5, 0, tono); continue; }
      const m = R > 1.6 ? 4 : R > 0.9 ? 3 : 2; // ramitas a lo largo de la rama
      for (let j = 0; j < m; j++) { const s = j / m, org = dir.clone().multiplyScalar(R * s * 0.85); org.y += y - s * s * R * 0.12; const la = j === m - 1 ? 0 : (j % 2 ? 1 : -1) * (0.55 + r() * 0.2), d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), la); carta(org, d2, R * (j === m - 1 ? 0.55 : 0.6) + 0.35, R * 0.62 + 0.4, (r() - 0.5) * 0.9, tono * (0.78 + 0.3 * s)); }
    }
  }
  carta(new THREE.Vector3(0, alto * 0.93, 0), new THREE.Vector3(0, 1, 0), alto * 0.1, alto * 0.07, 0, 1.1); carta(new THREE.Vector3(0, alto * 0.93, 0), new THREE.Vector3(0, 1, 0), alto * 0.1, alto * 0.07, 1.57, 1.1);
  const g = unir(l); return g;
}
function geoTroncoPino(delgado, lejos) { const alto = delgado ? 12.5 : 15.5, g = new THREE.CylinderGeometry(0.03, delgado ? 0.17 : 0.24, alto * 0.98, lejos ? 5 : 9, lejos ? 1 : 5).translate(0, alto * 0.48, 0), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { u.setXY(i, u.getX(i) * 1.5, u.getY(i) * alto * 0.7); const k = Math.max(0, 1 - p.getY(i) / 0.7); p.setX(i, p.getX(i) * (1 + k * 0.7)); p.setZ(i, p.getZ(i) * (1 + k * 0.7)); } return g; }

/** Matorral de láminas cruzadas; cada ejemplar usa una de las cuatro fotos del atlas. */
function geoArbusto() {
  const l = []; for (let k = 0; k < 4; k++) { const g = new THREE.PlaneGeometry(1.7, 1.7).translate(0, 0.84, k * 0.06 - 0.1); g.rotateY((k / 4) * Math.PI); const n = g.attributes.normal, p = g.attributes.position; for (let q = 0; q < n.count; q++) { P.set(p.getX(q), 0.8, p.getZ(q)).normalize(); n.setXYZ(q, P.x, P.y, P.z); } l.push(tinte(g, '#ffffff')); }
  return unir(l);
}
function geoTronco(sem) {
  const r = azar(sem), l = [];
  const rama = (a, dir, largo, rad, nivel) => { const b = a.clone().addScaledVector(dir, largo), g = new THREE.CylinderGeometry(rad * 0.55, rad, largo, 6, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); l.push(tinte(g, '#1d1715')); if (nivel < 3) for (let k = 0; k < 2 + (nivel === 0); k++) rama(b.clone().addScaledVector(dir, -largo * r() * 0.4), dir.clone().add(new THREE.Vector3((r() - 0.5) * 1.7, r() * 0.7, (r() - 0.5) * 1.7)).normalize(), largo * (0.5 + r() * 0.3), rad * 0.52, nivel + 1); };
  rama(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(), 3, 0.26, 0); return unir(l);
}

/** Lona de patrocinadores ficticios. */
function texLonas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  const f = [['LODO', '#ff5a1f', '#fff'], ['BARRANCO', '#111', '#ffd23d'], ['TURBAL', '#f4f1ea', '#d4260f'], ['GRAVA & HIJOS', '#0f5f6b', '#fff'], ['OCTANO 98', '#ffd23d', '#111'], ['PERNO', '#d4260f', '#fff'], ['CARDÁN', '#23262b', '#ff7b2e'], ['MUELLE ROTO', '#fff', '#111']];
  f.forEach(([t, b, a], i) => { const y = i * 128; x.fillStyle = b; x.fillRect(0, y, 1024, 128); x.fillStyle = a; x.font = 'italic 900 92px "Arial Black", Impact, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center'; const w = x.measureText(t).width, k = Math.min(1, 900 / w); x.save(); x.translate(512, y + 70); x.scale(k, 1); x.fillText(t, 0, 0); x.restore(); x.globalAlpha = 0.18; x.fillStyle = '#2a1408'; for (let k = 0; k < 60; k++) { const r = Math.random() ** 3 * 16; x.beginPath(); x.arc(Math.random() * 1024, y + 128 - Math.random() ** 2 * 90, r, 0, 7); x.fill(); } x.globalAlpha = 1; });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const lona = (w, h, fila, x, y, z, ry = 0, rep = 1) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.02 + u.getX(i) * 0.96 * rep, 1 - (fila + 1) / 8 + 0.004 + (u.getY(i) * 0.992) / 8); g.rotateY(ry); g.translate(x, y, z); return tinte(g, '#ffffff'); };

/** Carga todo lo que necesita el decorado antes de construirlo. */
export async function cargarDecorado(tema, idTema) {
  const I = (f, o) => imagen(f, o), rep = { repetir: true }, rocas = [...new Set(tema.rocas)], base = (n) => n.replace(/_\d$/, (m) => (n.startsWith('rock_moss') && n.length > 16 ? '' : m)), R = {}; const fotos = [...new Set(rocas.map(base))];
  await Promise.all([...rocas.map(async (n) => { (R[n] ??= {}).geo = await geometria(`roca/${n}`); }), ...fotos.map(async (n) => { const [c, q, a] = await Promise.all([I(`roca/${n}_c.webp`), I(`roca/${n}_n.webp`, { dato: true }), I(`roca/${n}_arm.jpg`, { dato: true })]); c.flipY = q.flipY = a.flipY = false; R[`#${n}`] = { c, q, a }; })]);
  const [mata, hierba, metal, metalN, metalA, tabla, tablaN, tablaA, abeto, corteza, cortezaN, cortezaA] = await Promise.all([I(`hoja/${tema.mata}.webp`), I('hoja/hierba.webp'), I('hoja/metal_plate_c.webp', rep), I('hoja/metal_plate_n.webp', { ...rep, dato: true }), I('hoja/metal_plate_arm.jpg', { ...rep, dato: true }), I('hoja/weathered_brown_planks_c.webp', rep), I('hoja/weathered_brown_planks_n.webp', { ...rep, dato: true }), I('hoja/weathered_brown_planks_arm.jpg', { ...rep, dato: true }), ...(idTema === 'valle' ? [I('hoja/abeto.webp'), I('hoja/pine_bark_c.webp', rep), I('hoja/pine_bark_n.webp', { ...rep, dato: true }), I('hoja/pine_bark_arm.jpg', { ...rep, dato: true })] : [])]);
  let aloe = null; if (idTema === 'canon') { const [g, c, q, a] = await Promise.all([geometria('roca/quiver_tree_02'), I('roca/quiver_tree_02_c.webp'), I('roca/quiver_tree_02_n.webp', { dato: true }), I('roca/quiver_tree_02_arm.jpg', { dato: true })]); c.flipY = q.flipY = a.flipY = false; aloe = { g, c, q, a }; }
  const par = async (n) => { const [c, q, a] = await Promise.all([I(`hoja/${n}_c.webp`, rep), I(`hoja/${n}_n.webp`, { ...rep, dato: true }), I(`hoja/${n}_arm.jpg`, { ...rep, dato: true })]); return { c, q, a }; };
  const palma = idTema === 'playa' || idTema === 'jungla' ? { ...(await par('palm_tree_bark')), hoja: texPalma() } : null, selva = idTema === 'jungla' ? { ...(await par('bark_willow_02')), copa: await I('hoja/copa.webp') } : null, plantas = idTema === 'jungla' ? await Promise.all(PLANTAS.map(async ([n, e]) => { const [g, c] = await Promise.all([geometria(`planta/${n}`), I(`planta/${n}.webp`)]); c.flipY = false; return { g: tinte(g, '#ffffff'), c, q: null, e }; })) : null;
  return { palma, selva, plantas, R, base, mata, hierba, metal, metalN, metalA, tabla, tablaN, tablaA, abeto, corteza, cortezaN, cortezaA, aloe };
}

// Plantas de sotobosque: archivo y escala de selva sobre el tamaño real.
const PLANTAS = [['fern_02', 2.5], ['anthurium_botany_01', 2.6], ['calathea_orbifolia_01', 3], ['pachira_aquatica_01', 1.9]];

export class Decorado {
  constructor(datos, tema, idTema, mat, calidad) {
    const { H } = datos; this.alturaEn = (x, z) => alturaEn(H, x, z);
    this.grupo = new THREE.Group(); this.liberables = []; this.mats = [];
    const porTipo = Map.groupBy ? Map.groupBy(datos.decorado, (o) => o.tipo) : datos.decorado.reduce((m, o) => (m.has(o.tipo) ? m.get(o.tipo).push(o) : m.set(o.tipo, [o]), m), new Map());
    const G = (g) => (this.liberables.push(g), g);
    this.fotos = [mat.palma?.hoja, mat.selva?.copa, ...(mat.plantas ?? []).map((p) => p.c)].filter(Boolean).concat(Object.values(mat).flatMap((x) => (x?.isTexture ? [x] : x?.c ? [x.c, x.q, x.a].filter(Boolean) : [])).concat(Object.values(mat.R).flatMap((x) => (x.c ? [x.c, x.q, x.a] : [])))); this.pares = [];
    const mR = {}; tema.rocas.forEach((n, k) => { const f = mat.base(n), m = (mR[f] ??= materialRoca(mat.R[`#${f}`].c, mat.R[`#${f}`].q, mat.R[`#${f}`].a, tema, f)); this.#instancias(G(mat.R[n].geo), m, (porTipo.get('roca') ?? []).filter((o) => o.v % 4 === k), (o) => { E.set((o.v % 7) * 0.09, o.giro, (o.v % 5) * 0.09); S.setScalar(o.escala * 1.35); P.set(o.x, o.y + o.escala * 0.35, o.z); }); }); this.mats.push(...Object.values(mR));

    const follaje = (tex, viento, clave) => adaptar(new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.82 }), {
      clave: `hoja-${clave}`,
      vertice: (s) => { s.uniforms.uTiempo = U.uTiempo; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTiempo;').replace('#include <uv_vertex>', `#include <uv_vertex>${clave === 'arb' ? '\n{ float c=floor(fract(sin(instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7)*43.7)*4.0); vMapUv=(vec2(mod(c,2.0),floor(c*0.5))+vMapUv*0.98+0.01)*0.5; }' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 b=instanceMatrix[3].xyz; float k=position.y*position.y*${viento}; transformed.x+=sin(uTiempo*1.3+b.x*0.21+b.z*0.13)*k; transformed.z+=cos(uTiempo*1.1+b.z*0.19)*k*0.7; transformed.y+=sin(uTiempo*3.1+position.x*2.0+b.x)*0.03*length(position.xz); }`); },
      fragmento: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 tx=vMapUv*vec2(textureSize(map,0)); float mip=max(0.0,0.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx))))); diffuseColor.a*=1.0+mip*0.55; }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat brilloH=dot(sampledDiffuseColor.rgb,vec3(0.3,0.6,0.1)); roughnessFactor=mix(0.92,0.64,smoothstep(0.02,0.3,brilloH));')
        .replace('#include <normal_fragment_begin>', `float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal; { float ce=smoothstep(26.0,9.0,length(vViewPosition)); if(ce>0.01){ vec3 a=dFdx(-vViewPosition), b=dFdy(-vViewPosition), r1=cross(b,normal), r2=cross(normal,a); float d=dot(a,r1), h=brilloH*0.045*ce; vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(d)*normal-clamp(g,-abs(d)*0.8,abs(d)*0.8)); } }`).replace('#include <opaque_fragment>', `
        { vec3 v=normalize(cameraPosition-vMundo); float tras=pow(max(dot(-v,uSol),0.0),3.0); outgoingLight+=diffuseColor.rgb*uSolColor*tras*0.22*sombraSol(vMundo,luzM); }
        #include <opaque_fragment>`); },
    });
    const colocar = (o) => { E.set(0, o.giro, 0); S.set(o.escala, o.escala, o.escala); P.set(o.x, o.y, o.z); };
    if (porTipo.has('pino')) {
      const m = follaje(mat.abeto, '0.0009', 'pino'), mt = adaptar(new THREE.MeshStandardMaterial({ map: mat.corteza, normalMap: mat.cortezaN, roughnessMap: mat.cortezaA, roughness: 1 }), { clave: 'corteza' }); this.mats.push(m, mt);
      [['pino', 3, false], ['pino2', 8, true]].forEach(([t, s, d]) => this.#pares([[G(geoPino(s, d, false)), m, 'variar'], [G(geoTroncoPino(d, false)), mt]], [[G(geoPino(s, d, true)), m, 'variar'], [G(geoTroncoPino(d, true)), mt]], porTipo.get(t) ?? [], colocar, calidad.pinos ?? 62));
    }
    const mCorteza = (f, clave, tono = 1) => { const m = adaptar(new THREE.MeshStandardMaterial({ map: f.c, normalMap: f.q, roughnessMap: f.a, roughness: 1, color: new THREE.Color(tono, tono, tono) }), { clave }); this.mats.push(m); return m; }, radio = calidad.pinos ?? 62;
    if (porTipo.has('palmera')) {
      const m = follaje(mat.palma.hoja, '0.0016', 'palma'), mt = mCorteza(mat.palma, 'corteza-palma'); this.mats.push(m);
      const formas = [['palmera', 3, { alto: 9.2, vence: 2.2 }], ['palmera', 9, { alto: 10.5, vence: 1.1 }], ['palmera2', 5, { alto: 6.8, vence: 3.4 }]];
      formas.forEach(([t, s, o], k) => { const [a, b] = geoPalmera(s, o), [c, d] = geoPalmera(s, { ...o, lejos: true }), lista = (porTipo.get(t) ?? []).filter((x) => t === 'palmera2' || x.v % 2 === k); if (lista.length) this.#pares([[G(b), m, 'variar'], [G(a), mt]], [[G(d), m, 'variar'], [G(c), mt]], lista, colocar, radio, idTema === 'jungla' ? 110 : 90, idTema === 'jungla' ? 520 : 900); });
    }
    if (porTipo.has('selva')) {
      const m = follaje(mat.selva.copa, '0.0005', 'copa'), mt = mCorteza(mat.selva, 'corteza-selva', 0.85); this.mats.push(m);
      [['selva', 2, { alto: 18, ancho: 6 }], ['selva', 7, { alto: 16, ancho: 5.2 }], ['selva2', 4, { alto: 11, ancho: 4, sotobosque: true }]].forEach(([t, s, o], k) => { const [a, b] = geoSelva(s, o), [c, d] = geoSelva(s, { ...o, lejos: true }), lista = (porTipo.get(t) ?? []).filter((x) => t === 'selva2' || x.v % 2 === k); if (lista.length) this.#pares([[G(b), m, 'variar'], [G(a), mt]], [[G(d), m, 'variar'], [G(c), mt]], lista, colocar, radio, 110, 520); });
    }
    if (porTipo.has('planta')) {
      const lejos = follaje(mat.mata, '0.03', 'arb'), gl2 = G(geoArbusto()); lejos.color.setRGB(0.62, 0.92, 0.42); this.mats.push(lejos);
      mat.plantas.forEach((p, k) => { const m = follaje(p.c, '0.02', `planta${k}`); m.alphaTest = 0; m.color.setRGB(...(k === 2 ? [0.6, 0.95, 0.42] : [0.85, 1.1, 0.6])); this.mats.push(m); this.#pares([[G(p.g), m, 'variar']], [[gl2, lejos, 'variar']], porTipo.get('planta').filter((o) => o.v % 4 === k), (o) => { colocar(o); S.multiplyScalar(p.e); }, radio * 0.35, 48, 130); });
    }
    if (porTipo.has('arbusto')) { const ag = idTema === 'jungla' ? 1.7 : 1, m = follaje(mat.mata, '0.03', 'arb'); if (idTema === 'jungla') m.color.setRGB(0.62, 0.92, 0.42); this.mats.push(m); this.#instancias(G(geoArbusto()), m, porTipo.get('arbusto'), (o) => { colocar(o); S.multiplyScalar(ag); }, 'variar'); }
    const mBase = adaptar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), { clave: 'base', relieve: 1 });
    if (porTipo.has('cactus')) { const mq = adaptar(new THREE.MeshStandardMaterial({ map: mat.aloe.c, normalMap: mat.aloe.q, roughnessMap: mat.aloe.a, roughness: 1 }), { clave: 'aloe' }); this.mats.push(mq); this.#instancias(G(mat.aloe.g), mq, porTipo.get('cactus'), (o) => { colocar(o); S.multiplyScalar(2.1); P.y -= 0.1; }); }
    this.#estructuras(datos.estructuras, mat, G);
    if (porTipo.has('tronco')) [1, 2, 3].forEach((s) => this.#instancias(G(geoTronco(s * 9)), mBase, porTipo.get('tronco').filter((o) => o.v % 3 === s - 1), colocar));

    // Neumáticos apilados en las curvas.
    const aro = new THREE.TorusGeometry(0.4, 0.17, 8, 18).rotateX(Math.PI / 2);
    const pila = G(unir([0, 1, 2].map((k) => tinte(aro.clone().rotateY(k * 0.7).translate((k % 2) * 0.06, 0.16 + k * 0.32, (k % 3) * 0.04), k === 1 ? '#c9c4b8' : '#1b1a19'))));
    this.#instancias(pila, mBase, porTipo.get('neumaticos') ?? [], colocar);
    this.bidones = this.#moviles(G(unir([cil(0, 0, 0, 0.29, 0.88, '#c2410c', 20), cil(0, 0.2, 0, 0.3, 0.03, '#8d2f08', 20), cil(0, -0.2, 0, 0.3, 0.03, '#8d2f08', 20), cil(0, 0.44, 0, 0.27, 0.02, '#5a2006', 20)])), mBase, porTipo.get('bidon')?.length ?? 0);
    this.sueltas = this.#moviles(G(tinte(aro.clone(), '#1b1a19')), mBase, porTipo.get('rueda')?.length ?? 0);

    // Mobiliario con lonas: vallas, carpas, gradas y arco de meta.
    const mLona = adaptar(new THREE.MeshStandardMaterial({ map: texLonas(), vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), { clave: 'lona', relieve: 1.6 }); this.mats.push(mLona);
    const liso = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.005, 0.03); return g; }; // zona blanca del atlas
    const vallas = porTipo.get('valla') ?? [];
    for (let f = 0; f < 8; f++) this.#instancias(G(unir([lona(5.7, 0.98, f, 0.012, 0.62, 0, Math.PI / 2), lona(5.7, 0.98, f, -0.012, 0.62, 0, -Math.PI / 2), liso(cil(0, 0.55, 2.85, 0.04, 1.3, '#777777')), liso(cil(0, 0.55, -2.85, 0.04, 1.3, '#777777'))])), mLona, vallas.filter((o) => Math.round(o.v) % 8 === f), colocar);
    const techo = (c) => { const g = new THREE.ConeGeometry(3.55, 1.5, 4, 1, true).rotateY(Math.PI / 4).translate(0, 3.35, 0); return liso(tinte(g, c)); };
    ['#e8e3d8', '#d4460f'].forEach((c, k) => this.#instancias(G(unir([techo(c), ...[[-2.3, -2.3], [2.3, -2.3], [2.3, 2.3], [-2.3, 2.3]].map(([x, z]) => liso(cil(x, 1.3, z, 0.05, 2.7, '#888888'))), lona(4.6, 0.5, k ? 1 : 4, 0, 2.4, 2.4), lona(4.6, 0.5, k ? 6 : 2, 0, 2.4, -2.4, Math.PI), liso(caja(0, 0.5, -0.8, 3.4, 0.9, 0.8, '#30343a')), liso(caja(1.4, 0.35, 1.2, 0.7, 0.7, 0.7, '#8a5a2b'))])), mLona, (porTipo.get('carpa') ?? []).filter((o) => o.v % 2 === k), colocar));
    const grada = [], rg = azar(5); for (let k = 0; k < 4; k++) { grada.push(liso(caja(0, 0.35 + k * 0.45, 1.6 - k * 0.9, 6.4, 0.1, 0.9, '#6d6f72'))); for (let j = 0; j < 9; j++) if (rg() < 0.86) { const x = -2.8 + j * 0.7 + rg() * 0.2, y = 0.4 + k * 0.45, z = 1.6 - k * 0.9, c = ['#d4460f', '#1f3b57', '#e8e3d8', '#2f6b4f', '#111318', '#c79a2b', '#7a1f2b'][(rg() * 7) | 0]; grada.push(liso(caja(x, y + 0.55, z, 0.4, 0.62, 0.26, c)), liso(caja(x, y + 0.16, z + 0.1, 0.34, 0.34, 0.4, '#23262d')), liso(tinte(new THREE.SphereGeometry(0.13, 8, 6).translate(x, y + 1.0, z), ['#c98f6b', '#8a5a3c', '#e0b08f'][(rg() * 3) | 0]))); if (rg() < 0.35) grada.push(liso(caja(x + 0.2, y + 1.05, z, 0.09, 0.6, 0.09, c))); } }
    this.#instancias(G(unir(grada)), mLona, porTipo.get('grada') ?? [], colocar);
    for (const o of porTipo.get('meta') ?? []) {
      const w = o.ancho, l = [];
      for (const s of [-1, 1]) { for (const [dx, dz] of [[0, 0.45], [0, -0.45], [0.9, 0.45], [0.9, -0.45]]) l.push(liso(barra([s * (w + dx), -1, dz], [s * (w + dx), 7.2, dz], 0.07, '#3a3d42'))); for (let y = 0; y < 7; y++) l.push(liso(barra([s * w, y, 0.45], [s * (w + 0.9), y + 1, 0.45], 0.035, '#3a3d42')), liso(barra([s * w, y, -0.45], [s * (w + 0.9), y + 1, -0.45], 0.035, '#3a3d42'))); l.push(lona(1.5, 5.4, 0, s * (w + 0.45), 3.2, 0.52), lona(1.5, 5.4, 0, s * (w + 0.45), 3.2, -0.52, Math.PI)); }
      l.push(liso(caja(0, 7, 0, w * 2 + 1.8, 0.14, 0.9, '#3a3d42')), liso(caja(0, 5.5, 0, w * 2, 0.14, 0.9, '#3a3d42')), lona(w * 1.1, 1.45, 0, 0, 6.25, 0.5), lona(w * 1.1, 1.45, 0, 0, 6.25, -0.5, Math.PI));
      for (const s of [-1, 1]) for (const c of [1, -1]) l.push(lona(w * 0.42, 1.45, s > 0 ? 4 : 1, s * w * 0.77, 6.25, c * 0.5, c > 0 ? 0 : Math.PI));
      this.#instancias(G(unir(l)), mLona, [o], colocar);
      // Semáforo de salida.
      this.luces = []; for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(G(new THREE.SphereGeometry(0.3, 16, 12)), adaptar(new THREE.MeshStandardMaterial({ color: 0x120808, emissive: 0x000000, roughness: 0.18 }), { clave: 'semaforo' })); b.position.set((k - 1.5) * 0.95, 4.95, -0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.giro).add(new THREE.Vector3(o.x, o.y, o.z)); this.grupo.add(b); this.luces.push(b); }
    }
    // Banderas al viento en los saltos.
    const pano = new THREE.PlaneGeometry(0.75, 2.6, 6, 8).translate(0.42, 2.7, 0);
    const mBand = adaptar(new THREE.MeshStandardMaterial({ color: '#ff5a1f', roughness: 0.75, side: THREE.DoubleSide }), { clave: 'bandera', relieve: 1.6, vertice: (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTiempo;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float k=max(position.x-0.05,0.0); transformed.z+=sin(uTiempo*7.0-position.x*5.0+instanceMatrix[3].x+position.y)*0.16*k; }`); } });
    this.#instancias(G(pano), mBand, porTipo.get('bandera') ?? [], colocar);
    this.#instancias(G(cil(0.03, 1.9, 0, 0.028, 4.4, '#dddddd', 6)), mBase, porTipo.get('bandera') ?? [], colocar);
    this.mats.push(mBase, mBand);
    if (calidad.matas) this.#matas(datos, tema, idTema, calidad.matas, mat.hierba);
  }

  /** Reparte las instancias en zonas de 160 m para que la cámara descarte las que no ve. */
  #instancias(g, mat, lista, poner, tono, T = 160) {
    if (!lista.length) return;
    const zonas = new Map();
    for (const o of lista) { const k = `${Math.floor(o.x / T)},${Math.floor(o.z / T)}`; (zonas.get(k) ?? zonas.set(k, []).get(k)).push(o); }
    for (const z of zonas.values()) {
      const m = new THREE.InstancedMesh(g, mat, z.length);
      z.forEach((o, i) => { poner(o); m.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S)); if (tono) { const t = 0.6 + (o.v % 100) / 260; m.setColorAt(i, COLOR.setRGB(t * (1 + (o.v % 13) / 90), t, t * 0.94)); } });
      m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; this.grupo.add(m);
    }
  }

  /** Dos niveles de detalle por zona de 70 m: `cerca` y `lejos` son listas de [geometría, material, tono]. */
  #pares(cerca, lejos, lista, poner, radio, T = 70, tope = 1e9) {
    const zonas = new Map(); for (const o of lista) { const k = `${Math.floor(o.x / T)},${Math.floor(o.z / T)}`; (zonas.get(k) ?? zonas.set(k, []).get(k)).push(o); }
    for (const z of zonas.values()) {
      const c = new THREE.Vector3(z.reduce((s, o) => s + o.x, 0) / z.length, 0, z.reduce((s, o) => s + o.z, 0) / z.length), hacer = (l, sombra) => l.map(([g, m, tono]) => { const n = this.grupo.children.length; this.#instancias(g, m, z, poner, tono, 1e6); const q = this.grupo.children.slice(n); q.forEach((x) => { x.castShadow = sombra; }); return q; }).flat();
      this.pares.push({ c, tope: tope + T / 2, r: radio + T / 2, a: hacer(cerca, true), b: hacer(lejos, false) });
    }
  }
  /** Elige el nivel de detalle de cada zona según la cámara. */
  detallar(p) { for (const z of this.pares) { const d = Math.hypot(p.x - z.c.x, p.z - z.c.z), si = d < z.r ? 1 : d < z.tope ? 0 : -1; if (z.si === si) continue; z.si = si; for (const m of z.a) m.visible = si === 1; for (const m of z.b) m.visible = si === 0; } }

  /** Rampas y puentes: tablero con textura real y armazón de tubos o vigas. */
  #estructuras(lista, mat, G) {
    if (!lista?.length) return;
    const mk = (c, n, a, metal) => adaptar(new THREE.MeshStandardMaterial({ map: c, normalMap: n, roughnessMap: a, vertexColors: true, color: metal ? new THREE.Color(2.4, 2.4, 2.5) : new THREE.Color(1.15, 1.1, 1.05), roughness: metal ? 0.85 : 1, metalness: metal ? 0.55 : 0, side: THREE.DoubleSide }), { clave: `est-${metal ? 1 : 0}` }), M1 = mk(mat.metal, mat.metalN, mat.metalA, true), M0 = mk(mat.tabla, mat.tablaN, mat.tablaA, false), porMat = [[], []]; this.mats.push(M1, M0);
    const pal = (a, b, w, col, di) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), g = di ? new THREE.CylinderGeometry(w, w, L, 8) : new THREE.BoxGeometry(w, L, w), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w * 1.5, u.getY(i) * L * 0.5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = A.add(B).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return tinte(g, col); };
    for (const e of lista) {
      const met = e.material === 'metal', L = porMat[met ? 0 : 1], w = e.ancho / 2, P3 = (u, v, y) => [e.x + e.sen * u + e.cos * v, y, e.z + e.cos * u - e.sen * v], Y = (u) => { const p = e.perfil; let k = 0; while (k < p.length - 2 && p[k + 1][0] < u) k++; const a = p[k], b = p[k + 1]; return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]); }, suelo = (u, v) => { const q = P3(u, v, 0); return this.alturaEn(q[0], q[2]); };
      const { v, t: tri } = Estructuras.malla(e), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(new THREE.BufferAttribute(tri, 1)); const s = g.toNonIndexed(), pos = s.attributes.position, uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) { const dx = pos.getX(i) - e.x, dz = pos.getZ(i) - e.z, u = dx * e.sen + dz * e.cos, k = dx * e.cos - dz * e.sen; uv[i * 2] = (met ? k : u) * 0.45 + pos.getY(i) * 0.2; uv[i * 2 + 1] = (met ? u : k) * 0.45; } s.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); s.computeVertexNormals(); tinte(s, met ? '#b9bcc0' : '#d8cbb8'); if (e.tipo === 'rampa') { const co = s.attributes.color; for (let i = 0; i < pos.count; i += 3) { const u = ((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3 - e.x) * e.sen + ((pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3 - e.z) * e.cos; if (u > e.largo * 0.88) for (let k = 0; k < 3; k++) co.setXYZ(i + k, 1.0, 0.13, 0.02); } } L.push(s);
      if (e.tipo === 'puente') {
        const largo = e.largo, paso = met ? 6 : 5; for (const b of Estructuras.bordillos(e)) { const q = new THREE.BoxGeometry(0.24, 0.5, b.largo), uu = q.attributes.uv; for (let i = 0; i < uu.count; i++) uu.setXY(i, uu.getX(i) * b.largo * 0.4, uu.getY(i) * 0.3); q.rotateX(b.inclina); q.rotateY(b.rumbo ?? e.rumbo); q.translate(b.x, b.y, b.z); L.push(tinte(q, met ? '#c96a1c' : '#a58a6a')); }
        for (let u = 2; u < largo - 1; u += paso) { const y = Y(u); for (const k of [1, -1]) { const f = suelo(u, k * w), hondo = Math.max(f - 1, y - 46); L.push(pal(P3(u, k * (w - 0.2), y - 0.2), P3(u, k * (w + (y - hondo) * 0.10), hondo), met ? 0.16 : 0.34, met ? '#8a4a22' : '#8d765a', met)); if (y - hondo > 5) for (let h = y - 4; h > hondo + 2; h -= 6) { const e1 = (y - h) * 0.10, e2 = (y - h + 6) * 0.10; if (k > 0) L.push(pal(P3(u, w + e1, h), P3(u, -w - e1, h), met ? 0.10 : 0.22, met ? '#8a4a22' : '#8d765a', met), pal(P3(u, w + e1, h), P3(u, -w - e2, Math.max(hondo, h - 6)), met ? 0.08 : 0.16, met ? '#8a4a22' : '#7d684e', met)); if (u + paso < largo - 1) L.push(pal(P3(u, k * (w + e1), h), P3(u + paso, k * (w + e1), h), met ? 0.09 : 0.18, met ? '#8a4a22' : '#7d684e', met)); } }
          L.push(pal(P3(u, w + 0.3, y - 0.55), P3(u, -w - 0.3, y - 0.55), met ? 0.2 : 0.32, met ? '#8a4a22' : '#8d765a')); if (!met) for (const k of [1, -1]) L.push(pal(P3(u, k * (w - 0.05), y - 0.5), P3(u, k * (w - 0.05), y + 1.15), 0.18, '#8d765a')); }
        if (!met) for (const k of [1, -1]) for (let u = 2; u + paso < largo - 1; u += paso) L.push(pal(P3(u, k * (w - 0.05), Y(u) + 1.05), P3(u + paso, k * (w - 0.05), Y(u + paso) + 1.05), 0.12, '#a58a6a'));
        if (e.perfil.some((p, i) => i && p[1] - e.perfil[i - 1][1] > 0.35)) for (const k of [1, -1]) L.push(pal(P3(largo - 0.4, k * w, Y(largo - 0.4)), P3(largo - 0.4, k * w, Y(largo - 0.4) + 3), 0.12, '#ff5a1f', true));
      } else { // armazón visible por los lados y la trasera
        const n = Math.max(2, Math.round(e.largo / 2.2)), col = met ? '#c9ccd0' : '#8d765a';
        for (let i = 1; i <= n; i++) { const u = (i / n) * (e.largo - 0.08), y = Y(u) - 0.1; for (const k of [1, -1]) { const f = suelo(u, k * w) - 0.2; if (y - f < 0.5) continue; L.push(pal(P3(u, k * (w + 0.06), y), P3(u, k * (w + 0.06), f), met ? 0.055 : 0.16, col, met)); if (i > 1) L.push(pal(P3(u, k * (w + 0.06), y), P3(((i - 1) / n) * e.largo, k * (w + 0.06), f), met ? 0.045 : 0.12, col, met)); } }
        for (const k of [1, -1]) for (let i = 1; i < e.perfil.length; i++) L.push(pal(P3(e.perfil[i - 1][0], k * (w + 0.04), e.perfil[i - 1][1] + 0.03), P3(e.perfil[i][0], k * (w + 0.04), e.perfil[i][1] + 0.03), met ? 0.07 : 0.14, e.tipo === 'rampa' ? '#ff5a1f' : col, met));
      }
    }
    [M1, M0].forEach((m, i) => { if (!porMat[i].length) return; const g = G(unir(porMat[i])), o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.grupo.add(o); });
  }

  #moviles(g, mat, n) { const m = new THREE.InstancedMesh(g, mat, Math.max(1, n)); m.count = n; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.grupo.add(m); return m; }

  actualizarMoviles(moviles) {
    let b = 0, r = 0; S.setScalar(1);
    for (const { tipo, cuerpo } of moviles) { const t = cuerpo.translation(), q = cuerpo.rotation(); M.compose(P.set(t.x, t.y, t.z), Q.set(q.x, q.y, q.z, q.w), S); tipo === 'bidon' ? this.bidones.setMatrixAt(b++, M) : this.sueltas.setMatrixAt(r++, M); }
    this.bidones.instanceMatrix.needsUpdate = this.sueltas.instanceMatrix.needsUpdate = true;
  }

  semaforo(n) { this.luces?.forEach((l, k) => { l.material.emissive.setRGB(...(n === 0 ? [0.1, 6, 0.6] : k < 4 - n ? [7, 0.25, 0.05] : [0, 0, 0])); }); }

  /** Hierba alrededor de la cámara: matas fotografiadas que coloca el propio sombreador. */
  #matas(datos, tema, idTema, cantidad, hierba) {
    const lado = Math.round(Math.sqrt(cantidad * tema.matas)), paso = 0.8, l = []; for (let k = 0; k < 2; k++) l.push(new THREE.PlaneGeometry(1, 0.5).translate(0, 0.24, 0).rotateY((k * Math.PI) / 2 + 0.3)); const q = mergeGeometries(l);
    const g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('normal', q.attributes.normal); g.setAttribute('uv', q.attributes.uv);
    const c = new Float32Array(lado * lado * 2); for (let i = 0; i < lado * lado; i++) { c[i * 2] = i % lado; c[i * 2 + 1] = (i / lado) | 0; } g.setAttribute('aCel', new THREE.InstancedBufferAttribute(c, 2)); g.instanceCount = lado * lado;
    const control = { value: null }; this.controlMatas = control; const verde = tema.matas > 0.9;
    const m = adaptar(new THREE.MeshStandardMaterial({ map: hierba, roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.4, color: new THREE.Color(...(idTema === 'playa' ? [1.25, 1.25, 0.8] : idTema === 'jungla' ? [0.62, 0.9, 0.42] : verde ? [0.8, 0.86, 0.62] : idTema === 'canon' ? [1.9, 1.45, 0.92] : [0.75, 0.66, 0.6])) }), {
      clave: `mata-${idTema}`, uniformes: { tControl: control, uFoco: (this.focoMatas = { value: new THREE.Vector2() }) },
      vertice: (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ALTURA_GLSL}\n${RUIDO}\nattribute vec2 aCel; uniform sampler2D tControl; uniform vec2 uFoco; uniform float uTiempo; varying float vAlt;`).replace('#include <begin_vertex>', `
        const float LADO=${lado.toFixed(1)}, PASO=${paso.toFixed(2)}; vec2 o=floor(uFoco/PASO), ce=mod(aCel-o,LADO)+o-LADO*0.5; vec3 h=azar3(ivec3(ivec2(ce),5));
        vec2 b=(ce+h.xy)*PASO; vec4 ct=textureLod(tControl,(b+${MITAD.toFixed(1)})/${(2 * MITAD).toFixed(1)},0.0); float dens=vr2(b*0.11)*0.7+vr2(b*0.4)*0.3;
        float e=smoothstep(0.35,0.05,ct.g)*step(${verde ? '0.27' : idTema === 'playa' ? '0.62' : '0.55'},dens)*(0.6+h.z*0.8)*smoothstep(LADO*PASO*0.5,LADO*PASO*0.36,distance(b,uFoco))*step(ct.a,0.1);
        float yb=alturaT(b); vec2 pe=vec2(alturaT(b+vec2(0.8,0.0))-yb,alturaT(b+vec2(0.0,0.8))-yb); e*=1.0-smoothstep(0.45,0.8,length(pe)/0.8);
        float an=h.x*6.283; mat2 ro=mat2(cos(an),sin(an),-sin(an),cos(an)); vec3 transformed=position*e*${verde ? '1.5' : '1.2'}; transformed.xz=ro*transformed.xz; vAlt=uv.y;
        float ce2=floor(h.y*4.99); vec4 re=ce2<1.0?vec4(0.18,0.5,0.31,0.48):ce2<2.0?vec4(0.57,0.54,0.25,0.44):ce2<3.0?vec4(0.015,0.02,0.17,0.46):ce2<4.0?vec4(0.23,0.02,0.265,0.44):vec4(0.565,0.02,0.245,0.46); vMapUv=re.xy+uv*re.zw;
        transformed.x+=sin(uTiempo*2.3+b.x*0.7+b.y*0.4)*0.07*vAlt*vAlt*e; transformed+=vec3(b.x,yb-0.03,b.y);`); },
      fragmento: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <map_fragment>', `#include <map_fragment>
${verde || idTema === 'playa' ? '' : '{ float lu=dot(diffuseColor.rgb,vec3(0.4,0.4,0.2)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lu)*vec3(1.25,1.02,0.66),0.92); }'}diffuseColor.rgb*=mix(0.55,1.25,vAlt); aoM=mix(0.45,1.0,vAlt);`).replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz); vec3 nonPerturbedNormal=normal;'); },
    });
    const malla = new THREE.Mesh(g, m); malla.frustumCulled = false; malla.receiveShadow = true; this.grupo.add(malla); this.mats.push(m); this.liberables.push(g);
  }

  liberar() { this.liberables.forEach((g) => g.dispose()); this.fotos.forEach((x) => x.dispose()); this.mats.forEach((m) => { m.map?.dispose(); m.dispose(); }); this.grupo.traverse((o) => o.isInstancedMesh && o.dispose()); }
}

