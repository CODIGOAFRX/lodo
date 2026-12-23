// Vehículos en pantalla: un solo material por coche, suciedad que se acumula, brazos de suspensión y restos al explotar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { adaptar, RUIDO } from './comun.js';
import { escena } from './cargar.js';

// tipo: 0 fijo, 1 pintura, 2 pintura secundaria, 3 cristal, 4 faro, 5 piloto, 6 pegatina, 7 goma, 8 casco
const TIPOS = {
  pintura: [1, [1, 1, 1], 0.1, 0.3], pintura2: [2, [1, 1, 1], 0, 0.36], negro: [0, [0.022, 0.022, 0.024], 0, 0.6], metal: [0, [0.36, 0.36, 0.38], 0.95, 0.42],
  cromo: [0, [0.82, 0.82, 0.84], 1, 0.1], goma: [7, [0.02, 0.019, 0.018], 0, 0.88], vidrio: [3, [0.012, 0.016, 0.02], 0, 0.04], luz: [4, [0.85, 0.85, 0.8], 0, 0.12],
  piloto: [5, [0.45, 0.01, 0.01], 0, 0.2], traje: [0, [0.03, 0.035, 0.05], 0, 0.85], casco: [8, [0.85, 0.85, 0.85], 0, 0.18], calca: [6, [1, 1, 1], 0, 0.4], motor: [0, [0.1, 0.1, 0.105], 0.85, 0.5],
};
export const COLORES = [['#d63a0c', '#f0ebe0'], ['#0e5fa8', '#f2b705'], ['#e9b008', '#17181a'], ['#157a4a', '#efe9dc'], ['#b3122a', '#d9d9d9'], ['#ece7dc', '#d63a0c'], ['#1c1f24', '#ff7a1a'], ['#0f8f96', '#101418'], ['#6d28a8', '#f3e14b'], ['#e2661a', '#132a43'], ['#8fae1b', '#1a1a1a'], ['#c7ccd1', '#0e5fa8']];

const cache = new Map();

/** Pasa un atributo comprimido a coma flotante. */
function suelto(a) { const k = a.itemSize, v = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) { v[i * k] = a.getX(i); v[i * k + 1] = a.getY(i); if (k > 2) v[i * k + 2] = a.getZ(i); } return new THREE.BufferAttribute(v, k); }

/** Carga un modelo y funde sus materiales en atributos por vértice. */
export function cargarModelo(id) {
  if (cache.has(id)) return cache.get(id);
  const p = escena(`modelos/${id}`).then((modelo) => {
    const piezas = {};
    for (const nodo of modelo.children) {
      const l = [];
      nodo.traverse((m) => {
        if (!m.isMesh) return;
        const [tipo, c, me, ru] = TIPOS[m.material.name.replace(/\.\d+$/, '')] ?? TIPOS.negro, g = m.geometry.clone(), n = g.attributes.position.count; for (const q of ['position', 'normal', 'uv']) if (g.attributes[q]) g.setAttribute(q, suelto(g.attributes[q])); g.applyMatrix4(m.matrixWorld);
        const a = new Float32Array(n * 4), b = new Float32Array(n * 3), co = g.attributes.color, uv = g.attributes.uv;
        for (let i = 0; i < n; i++) { a.set([...c, tipo], i * 4); b[i * 3] = me; b[i * 3 + 1] = ru; b[i * 3 + 2] = co ? co.getX(i) : 1; }
        const s = new THREE.BufferGeometry(); s.setIndex(g.index); s.setAttribute('position', g.attributes.position); s.setAttribute('normal', g.attributes.normal);
        s.setAttribute('uv', uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2)); s.setAttribute('aBase', new THREE.BufferAttribute(a, 4)); s.setAttribute('aPbr', new THREE.BufferAttribute(b, 3)); l.push(s);
      });
      if (!l.length) continue;
      const g = l.length > 1 ? mergeGeometries(l) : l[0]; g.computeBoundingSphere(); g.computeBoundingBox(); piezas[nodo.name.replace(/\.?0\d\d$/, '')] = g;
    }
    return piezas;
  });
  cache.set(id, p); return p;
}

function texCalca(dorsal, c1, c2, nombre) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#f4f1e8'; x.fillRect(0, 0, 512, 256); x.fillStyle = c1; x.fillRect(0, 0, 256, 30); x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'italic 900 190px "Arial Black", Impact, sans-serif'; const t = String(dorsal), w = x.measureText(t).width; x.save(); x.translate(128, 148); x.scale(Math.min(1, 228 / w), 1.05); x.fillText(t, 0, 0); x.restore();
  x.fillStyle = c1; x.fillRect(256, 0, 256, 256);
  const tira = (y, bg, fg, txt) => { x.fillStyle = bg; x.fillRect(0, y, 512, 128); x.fillStyle = fg; x.font = 'italic 900 74px "Arial Black", Impact, sans-serif'; const w2 = x.measureText(txt).width; x.save(); x.translate(256, y + 68); x.scale(Math.min(1, 480 / w2), 1); x.fillText(txt, 0, 0); x.restore(); };
  tira(256, c2, c1, nombre.toUpperCase()); tira(384, '#111', '#f4f1e8', 'TURBAL · LODO');
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.flipY = false; return tx;
}

const FUENTE = '"Anybody", "Arial Black", Impact, sans-serif', MARCAS = ['TURBAL', 'OCTANO 98', 'BARRANCO', 'PERNO', 'CARDÁN', 'GRAVA & HIJOS'];
/** Librea dibujada en un lienzo: la mitad superior se proyecta en los costados y la inferior desde arriba. */
function texLibrea(c1, c2, semilla) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); let s = semilla * 7919 + 13; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const osc = (h, k) => { const q = new THREE.Color(h); q.multiplyScalar(k); return `#${q.getHexString()}`; }, c3 = osc(c1, 0.42), poli = (col, pts) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
  const rotulo = (t, px, py, h, col, inc = 0, al = 'left') => { x.save(); x.translate(px, py); x.transform(1, 0, inc, 1, 0, 0); x.font = `italic 900 ${h}px ${FUENTE}`; x.textAlign = al; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, 0, 0); x.restore(); };
  x.fillStyle = c1; x.fillRect(0, 0, 1024, 1024); const tipo = semilla % 5, m1 = MARCAS[semilla % 6], m2 = MARCAS[(semilla * 5 + 2) % 6];
  if (tipo === 0) { // zarpazo diagonal
    for (let i = 0; i < 6; i++) { const a = 330 + i * 78, w = 46 - i * 6; poli(i % 2 ? c3 : c2, [[a, 0], [a + w, 0], [a + w - 230, 512], [a - 230, 512]]); poli(i % 2 ? c3 : c2, [[a, 512], [a + w, 512], [a + w - 200, 1024], [a - 200, 1024]]); } poli(c2, [[800, 0], [1024, 0], [1024, 512], [600, 512]]); poli(c2, [[0, 800], [1024, 700], [1024, 1024], [0, 1024]]);
  } else if (tipo === 1) { // franjas longitudinales
    x.fillStyle = c2; x.fillRect(0, 205, 1024, 74); x.fillStyle = c3; x.fillRect(0, 290, 1024, 16); x.fillRect(0, 178, 1024, 14); x.fillStyle = c2; x.fillRect(380, 512, 90, 512); x.fillRect(554, 512, 90, 512); x.fillStyle = c3; x.fillRect(480, 512, 14, 512); x.fillRect(530, 512, 14, 512);
  } else if (tipo === 2) { // rombos rotos
    for (let i = 0; i < 90; i++) { const a = R() * 1100 - 40, b = R() * 1024, l = 24 + R() * 80 * (a / 1024 + 0.25); poli([c2, c3, osc(c1, 0.72)][(R() * 3) | 0], [[a, b], [a + l, b - l * 0.45], [a + l * 1.6, b], [a + l * 0.6, b + l * 0.45]]); }
  } else if (tipo === 3) { // cuña y flecos
    poli(c2, [[420, 0], [1024, 0], [1024, 512], [700, 512]]); for (let i = 0; i < 7; i++) poli(c2, [[420 - i * 42, i * 18], [430 - i * 42, i * 18], [600 - i * 30, 512], [575 - i * 30, 512]]); poli(c2, [[0, 760], [512, 640], [1024, 760], [1024, 1024], [0, 1024]]); poli(c3, [[0, 730], [512, 610], [1024, 730], [1024, 752], [512, 632], [0, 752]]);
  } else { // cuadros que se deshacen
    for (let i = 0; i < 22; i++) for (let j = 0; j < 22; j++) if ((i + j) % 2 && R() < i / 17) { x.fillStyle = c2; x.fillRect(i * 48, j * 48, 47, 47); } x.fillStyle = c3; x.fillRect(0, 392, 1024, 20);
  }
  rotulo(m1, 330, 402, 58, tipo === 1 ? c2 : '#f5f1e8', -0.15); rotulo(m2, 30, 128, 34, '#f5f1e8', -0.15); rotulo('LODO', 850, 120, 52, tipo === 1 ? '#f5f1e8' : c3, -0.15, 'center'); rotulo(m2, 512, 580, 46, '#f5f1e8', 0, 'center');
  x.globalAlpha = 0.05; x.fillStyle = '#000'; for (let i = 0; i < 160; i++) x.fillRect(R() * 1024, R() * 1024, 2 + R() * 46, 1.2); x.fillStyle = '#fff'; for (let i = 0; i < 120; i++) x.fillRect(R() * 1024, R() * 1024, 2 + R() * 34, 1); x.globalAlpha = 1;
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.flipY = false; return tx;
}

function crearMaterial(u, rueda, cristal = false) {
  const m = adaptar(new (rueda || cristal ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)(cristal ? { roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : rueda ? { roughness: 0.5, metalness: 0 } : { roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }), {
    clave: `coche-${cristal ? 2 : rueda ? 1 : 0}`, coche: 'uIdCoche', uniformes: u,
    vertice: (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBase; attribute vec3 aPbr; varying vec4 vBase; varying vec3 vPbr, vLocal, vNL; varying vec2 vUvC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBase=aBase; vPbr=aPbr; vLocal=position; vNL=normal; vUvC=uv;'); },
    fragmento: (s) => { s.fragmentShader = s.fragmentShader.replace('void main() {', 'float fino(vec3 p, vec3 w){ return texture2D(tNubes,p.zy).r*w.x+texture2D(tNubes,p.xz).r*w.y+texture2D(tNubes,p.xy).r*w.z; }\nvoid main() {').replace('#include <common>', `#include <common>\n${RUIDO}
      varying vec4 vBase; varying vec3 vPbr, vLocal, vNL; varying vec2 vUvC; uniform vec3 uPintura, uPintura2, uBarroColor, uPolvo; uniform float uBarro, uMojado, uQuemado, uFrenando, uFaros, uAltoM; uniform sampler2D tCalca, tLibrea; uniform vec4 uCaja; uniform float uMedio, uIdCoche;
      vec3 vP3; float nB(vec3 p){ return vr3(p*2.6)*0.5+vr3(p*7.3+3.0)*0.3+vr3(p*19.0)*0.2; }`)
      .replace('#include <map_fragment>', `
        int tipo=int(vBase.a+0.5); vec3 col=vBase.rgb; float me=vPbr.x, ru=vPbr.y; vec3 emi=vec3(0.0);
        if(tipo==1){ ${rueda ? 'col=uPintura;' : `vec3 an=abs(normalize(vNL)); float lz=(uCaja.y-vLocal.z)/(uCaja.y-uCaja.x), ly=clamp((vLocal.y-uCaja.z)/(uCaja.w-uCaja.z),0.0,1.0);
            vec2 ul=vec2(vLocal.x>0.0?lz:1.0-lz,(1.0-ly)*0.5), ut=vec2(vLocal.x/uMedio*0.5+0.5,0.5+lz*0.5); vec3 cl=texture2D(tLibrea,vec2(vLocal.x>0.0?ul.x:1.0-ul.x,ul.y)).rgb; if(vLocal.x<0.0) cl=texture2D(tLibrea,vec2(1.0-ul.x,ul.y)).rgb;
            col=mix(cl,texture2D(tLibrea,ut).rgb,smoothstep(0.55,0.7,max(an.y,an.z*0.92))); ru=0.24;`} } else if(tipo==2) col=uPintura2; else if(tipo==8) col=mix(uPintura2,uPintura,step(0.5,fract(vLocal.x*6.0+0.25))*0.0+0.0);
        else if(tipo==6) col=texture2D(tCalca,vUvC).rgb;
        else if(tipo==4) emi=vec3(1.0,0.95,0.86)*uFaros*1.5; else if(tipo==5) emi=vec3(1.0,0.03,0.02)*(0.25+uFrenando*5.0);
        aoM=vPbr.z*vPbr.z;
        // Barniz sobre la pintura, con escamas metálicas que brillan de cerca; el resto lleva grano fino en la normal y la rugosidad.
        float capa=(tipo==1||tipo==2||tipo==8)?1.0:0.0, capaR=0.045, cercaC=smoothstep(16.0,4.0,length(vViewPosition)); vec3 wT=abs(vNL); wT=wT*wT*wT; wT/=wT.x+wT.y+wT.z+1e-4; vec3 escama=vec3(0.0); float gF=0.5;
        if(capa>0.5){ float cl=max(col.r,max(col.g,col.b)), sa=cl-min(col.r,min(col.g,col.b)); me=max(me,0.42*smoothstep(0.08,0.45,sa)); ru=0.42; capaR+=0.10*smoothstep(0.45,0.7,fino(vLocal*0.23,wT)); if(cercaC>0.01) { float gr=640.0, px=length(fwidth(vLocal))*gr; escama=(azar3(ivec3(floor(vLocal*gr)))-0.5)*0.16*cercaC*smoothstep(3.0,0.7,px); } }
        else if(tipo!=4&&tipo!=5&&tipo!=3){ float g1=fino(vLocal*0.9+0.2,wT); gF=cercaC>0.01?fino(vLocal*5.3,wT):0.5; ru=clamp(ru*mix(0.72,1.32,smoothstep(0.32,0.68,g1*0.55+gF*0.45)),0.05,1.0); col*=mix(0.86,1.12,g1); }
        // Barro: sube desde los bajos, en pegotes con relieve; el fresco brilla y el viejo se agrieta.
        vec3 nBarro=vec3(0.0); float barro=0.0;
        { float n=nB(vLocal), bajo=${rueda ? '0.62' : '1.0-smoothstep(0.1,uAltoM,vLocal.y)'}; float cara=${rueda ? '0.0' : 'max(0.0,-vNL.z)*0.16+max(0.0,vNL.y)*0.03+max(0.0,-vNL.y)*0.3'};
          float um=1.13-uBarro*(0.62+0.62*bajo)-cara*uBarro; if(tipo==3) um+=0.17; if(tipo==4) um+=0.25; if(tipo==1) um+=0.03; float cu=n*0.86+0.14*(1.0-aoM);
          barro=smoothstep(um,um+0.075,cu); float pel=smoothstep(um-0.42,um+0.05,cu)*min(1.0,uBarro*1.7)*(tipo==3?0.3:0.62);
          float gro=smoothstep(um,um+0.3,cu); vec3 cb=uBarroColor*mix(1.55,0.95,gro)*(0.8+0.5*vr3(vLocal*31.0)); cb=mix(cb,uPolvo*0.62,(1.0-uMojado)*0.4);
          col=mix(col,uPolvo*0.62,pel*(1.0-uMojado*0.6)); ru=mix(ru,0.88,pel); me*=1.0-pel*0.85; col=mix(col,cb,barro); me*=1.0-barro; ru=mix(ru,mix(0.9,0.36,uMojado*(0.5+0.5*gro)),barro); emi*=1.0-barro*0.92;
          if(barro>0.02&&length(vViewPosition)<22.0){ float e=0.012; vec3 g=vec3(nB(vLocal+vec3(e,0,0))-n,nB(vLocal+vec3(0,e,0))-n,nB(vLocal+vec3(0,0,e))-n)/e; nBarro=-g*0.05*barro; } }
        ru=mix(ru,ru*0.45,uMojado*(1.0-barro)*0.6); float sucia=max(barro,smoothstep(0.1,0.9,uBarro)*0.35*(1.0-uMojado*0.6)); capa*=1.0-barro; capaR=mix(capaR,0.5,sucia); capa*=1.0-uQuemado; escama*=1.0-barro;
        { float q=uQuemado*smoothstep(0.1,0.55,nB(vLocal*0.8+4.0)+uQuemado*0.4); col=mix(col,vec3(0.012),q); ru=mix(ru,0.95,q); me*=1.0-q; emi*=1.0-uQuemado; emi+=vec3(3.0,0.6,0.08)*pow(vr3(vLocal*6.0+uTiempo*0.6),5.0)*uQuemado*1.6; }
        diffuseColor.rgb=col; totalEmissiveRadiance=emi; ${cristal ? 'diffuseColor.a=mix(0.42,0.97,max(barro,uQuemado)); ' : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(ru,0.04,1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=me;')
      .replace('#include <normal_fragment_maps>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal;\n#endif\nnormal=normalize(normal+normalize(normalMatrix[0])*nBarro.x+normalize(normalMatrix[1])*nBarro.y+normalize(normalMatrix[2])*nBarro.z);\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normal;\n#endif\nnormal=normalize(normal+escama); if(gF!=0.5){ vec3 a=dFdx(-vViewPosition), b=dFdy(-vViewPosition), r1=cross(b,normal), r2=cross(normal,a); float d=dot(a,r1), h=gF*0.0022*cercaC*(1.0-barro); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(d)*normal-clamp(g,-abs(d),abs(d))); }')
      .replace('#include <clearcoat_normal_fragment_begin>', '')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat=capa; material.clearcoatRoughness=max(capaR,0.0525);\n#endif')
      .replace('#include <common>', '#include <common>\nuniform mat3 normalMatrix;'); },
  });
  if (rueda) (m.defines ??= {}).SIN_REFLEJO = 1;
  return m;
}

const P = new THREE.Vector3(), P2 = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), AR = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();

// Eje de dirección de las motos (tija y buje), del basculante y de la columna de los quads.
const TIJA = new THREE.Vector3(0, 1.02, 0.455), BUJE = new THREE.Vector3(0, 0.35, 0.74), EJE = BUJE.clone().sub(TIJA).normalize(), PIV = new THREE.Vector3(0, 0.47, -0.1), COL_A = new THREE.Vector3(0, 0.92, 0.45), COL = new THREE.Vector3(0, -0.32, 0.11).normalize();

export class CocheVisual {
  constructor(piezas, f, { colores, dorsal, nombre, tema, semilla = dorsal }) {
    this.f = f; this.grupo = new THREE.Group(); const b = piezas.cuerpo.boundingBox;
    this.u = { uIdCoche: { value: 0 }, uPintura: { value: new THREE.Color(colores[0]) }, uPintura2: { value: new THREE.Color(colores[1]) }, uPolvo: { value: new THREE.Vector3(...tema.polvo) }, uBarro: { value: 0.08 }, uMojado: { value: 0 }, uQuemado: { value: 0 }, uFrenando: { value: 0 }, uFaros: { value: 1.5 }, uAltoM: { value: b.max.y * 0.72 }, tCalca: { value: texCalca(dorsal, colores[0], colores[1], nombre) }, tLibrea: { value: texLibrea(colores[0], colores[1], semilla) }, uCaja: { value: new THREE.Vector4(b.min.z, b.max.z, Math.max(b.min.y, 0.2), b.max.y) }, uMedio: { value: Math.max(b.max.x, 0.3) } };
    this.mat = crearMaterial(this.u, false); this.matR = crearMaterial({ ...this.u }, true); this.matV = piezas.vidrio ? crearMaterial(this.u, false, true) : null;
    const malla = (n, m) => { const o = new THREE.Mesh(piezas[n], m); o.castShadow = o.receiveShadow = true; return o; };
    this.lejos = malla('cuerpo_l', this.mat); this.nodos = {}; this.grupo.add(this.lejos);
    for (const n of ['cuerpo', 'manillar', 'horquilla', 'basculante', 'piloto']) if (piezas[n]) this.grupo.add((this.nodos[n] = malla(n, this.mat)));
    if (piezas.vidrio) { this.nodos.vidrio = malla('vidrio', this.matV); this.nodos.vidrio.castShadow = false; this.nodos.vidrio.renderOrder = 3; this.grupo.add(this.nodos.vidrio); }
    this.cuerpo = this.nodos.cuerpo;
    this.ruedas = f.ruedas.map((r) => {
      const n = r.z > 0 || !piezas.rueda1 ? 'rueda0' : 'rueda1', g = new THREE.Group(), a = malla(n, this.matR), q = malla(`${n}_l`, this.matR);
      g.add(a, q); this.grupo.add(g); return { g, a, b: q, lado: r.x < 0 ? -1 : 1, y: r.radio, r };
    });
    this.sag = f.recorrido * f.hundida; this.restos = []; this.cuelga = 0; this.pica = 0; this.detalle(true);
  }
  detalle(si) { if (this.cerca === si) return; this.cerca = si; for (const n of Object.values(this.nodos)) n.visible = si; this.lejos.visible = !si; for (const r of this.ruedas) { r.a.visible = si; r.b.visible = !si; } }

  /** Copia la pose física interpolada y mueve dirección, horquilla, basculante y piloto. */
  poner(v, k) {
    P.set(v.pA[0] + (v.p[0] - v.pA[0]) * k, v.pA[1] + (v.p[1] - v.pA[1]) * k, v.pA[2] + (v.p[2] - v.pA[2]) * k);
    Q.set(...v.qA).slerp(Q2.set(...v.q), k); this.grupo.position.copy(P);
    if (this.f.dosRuedas && !v.roto) { this.incl = (this.incl ?? 0) + (-Math.atan(v.inclina ?? 0) * 0.92 - (this.incl ?? 0)) * 0.2; Q.multiply(Q2.setFromAxisAngle(D.set(0, 0, 1), this.incl)); }
    this.grupo.quaternion.copy(Q); const moto = this.f.dosRuedas, giro = v.ruedas[0].giro ?? 0;
    v.ruedas.forEach((r, i) => {
      const w = this.ruedas[i]; w.y += (r.radio - this.sag + Math.min(r.comp, this.f.recorrido) - w.y) * 0.5; const a = w.lado < 0 ? -r.ang : r.ang; w.a.rotation.x = w.b.rotation.x = a % (Math.PI * 2);
      if (!moto) { w.g.position.set(r.x, w.y, r.z); w.g.rotation.set(0, r.giro + (w.lado < 0 ? Math.PI : 0), 0, 'YXZ'); return; }
      const dy = w.y - r.radio;
      if (i === 0) { // delante: la rueda sube por el eje de la horquilla y gira con ella
        const t = dy / EJE.y; Q2.setFromAxisAngle(EJE, -giro * 1.05); const h = this.nodos.horquilla, m = this.nodos.manillar;
        for (const o of [m, h]) if (o) { o.quaternion.copy(Q2); o.position.copy(TIJA).sub(P2.copy(TIJA).applyQuaternion(Q2)); } h?.position.addScaledVector(EJE, t);
        P2.copy(BUJE).sub(TIJA).applyQuaternion(Q2).add(TIJA).addScaledVector(EJE, t); w.g.position.copy(P2); w.g.quaternion.copy(Q2);
      } else { const b = this.nodos.basculante, L = Math.hypot(r.radio - PIV.y, r.z - PIV.z), a0 = Math.asin((r.radio - PIV.y) / L), an = Math.asin(Math.max(-0.95, Math.min(0.95, (w.y - PIV.y) / L))) - a0; w.g.position.set(0, w.y, PIV.z - Math.cos(a0 + an) * L); w.g.rotation.set(0, 0, 0); if (b) { b.rotation.x = an; b.position.set(0, PIV.y - (PIV.y * Math.cos(an) - PIV.z * Math.sin(an)), PIV.z - (PIV.y * Math.sin(an) + PIV.z * Math.cos(an))); } }
    });
    if (!moto && this.nodos.manillar) { Q2.setFromAxisAngle(COL, -giro * 0.9); const m = this.nodos.manillar; m.quaternion.copy(Q2); m.position.copy(COL_A).sub(P2.copy(COL_A).applyQuaternion(Q2)); }
    if (this.nodos.piloto) { // el piloto se descuelga en las curvas, se echa atrás al frenar y se levanta en los saltos
      const o = this.nodos.piloto, lado = -giro * (moto ? 0.35 : 0.8) * Math.min(1, v.rapidez / 9 || 0), pic = v.enAire ? 0.1 : (v.entrada?.freno ? -0.07 : v.entrada?.gas ? 0.045 : 0); this.cuelga += (lado - this.cuelga) * 0.12; this.pica += (pic - this.pica) * 0.08; o.rotation.set(this.pica, 0, this.cuelga); o.position.set(-this.cuelga * -0.55, (v.enAire ? 0.05 : 0) - Math.abs(this.cuelga) * 0.12, -this.pica * 0.9);
    }
  }
  /** Coloca los brazos y amortiguadores que unen chasis y ruedas. */
  brazos(inst, i) {
    const id = inst.geometry.attributes.aId;
    if (this.f.dosRuedas) return i;
    this.grupo.updateMatrix();
    const poner = (a, b, r) => { D.copy(b).sub(a); const l = D.length(); M.compose(P2.copy(a).add(b).multiplyScalar(0.5), Q2.setFromUnitVectors(AR, D.divideScalar(l)), S.set(r, l, r)); id.setX(i, this.u.uIdCoche.value); inst.setMatrixAt(i++, M.premultiply(this.grupo.matrix)); S.set(1, 1, 1); };
    const e = this.f.masa > 1000 ? 1.25 : 0.8, a = this.ta ??= new THREE.Vector3(), b = this.tb ??= new THREE.Vector3();
    for (const w of this.ruedas) {
      const r = w.r, s = w.lado, y0 = r.radio, buje = Math.abs(r.x) - r.ancho * 0.3;
      for (const dz of [-0.16, 0.16]) { a.set(s * Math.abs(r.x) * 0.28, y0 + 0.02, r.z + dz * e); b.set(s * buje, w.y - 0.06, r.z); poner(a, b, 0.026 * e); }
      a.set(s * Math.abs(r.x) * 0.52, y0 + 0.42 * e, r.z - 0.08); b.set(s * buje * 0.86, w.y - 0.02, r.z - 0.05); poner(a, b, 0.042 * e);
    }
    return i;
  }
  explotar(v, escena, altura) {
    this.u.uQuemado.value = 1;
    this.ruedas.forEach((w, i) => { if (Math.random() < 0.25 && !this.f.dosRuedas) return; w.g.visible = false; const o = new THREE.Mesh(w.b.geometry, this.matR); o.castShadow = true; w.g.getWorldPosition(o.position); escena.add(o); this.restos.push({ o, v: new THREE.Vector3(v.v[0] * 0.7 + (Math.random() - 0.5) * 9, 5 + Math.random() * 7, v.v[2] * 0.7 + (Math.random() - 0.5) * 9), w: new THREE.Vector3(Math.random() * 14, Math.random() * 6, Math.random() * 6), r: v.ruedas[i].radio, altura }); });
  }
  moverRestos(dt) { for (const p of this.restos) { p.v.y -= 9.81 * dt; p.o.position.addScaledVector(p.v, dt); p.o.rotation.x += p.w.x * dt; p.o.rotation.y += p.w.y * dt; const y = p.altura(p.o.position.x, p.o.position.z) + p.r * 0.7; if (p.o.position.y < y) { p.o.position.y = y; p.v.y = Math.abs(p.v.y) * 0.45; p.v.x *= 0.8; p.v.z *= 0.8; p.w.multiplyScalar(0.8); } } }
  recomponer(escena) { this.u.uQuemado.value = 0; for (const p of this.restos) escena.remove(p.o); this.restos.length = 0; for (const w of this.ruedas) w.g.visible = true; this.u.uBarro.value *= 0.4; }
  liberar() { this.u.tCalca.value.dispose(); this.u.tLibrea.value.dispose(); this.matV?.dispose(); this.mat.dispose(); this.matR.dispose(); }
}

export function crearBrazos(max) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 8); g.setAttribute('aId', new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.InstancedMesh(g, adaptar(new THREE.MeshStandardMaterial({ color: '#8b8d92', metalness: 0.9, roughness: 0.34 }), { clave: 'brazo', coche: 'vId',
    vertice: (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aId; varying float vId;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvId=aId;'); },
    fragmento: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vId;'); } }), max);
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; return m;
}
