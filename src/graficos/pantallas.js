// Pantallas de LED castigadas que guían la carrera, y carriles de aceleración iluminados en el suelo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { adaptar, RUIDO } from './comun.js';
import { asentar, CARRIL, carriles, DIBUJOS, pantallas } from '../mundo/senales.js';

const W = 512, H = 288, NARANJA = '#ff5a14', ROJO = '#ff1f10', CIAN = '#19d8ff', BLANCO = '#fff2e2', AMBAR = '#ffb014';

/** Lámina con los 16 dibujos. Los de curva y el de acelerar se repiten en horizontal para poder desfilar. */
async function lamina(circuito, alternos) {
  await Promise.all([document.fonts.load('900 100px Anybody'), document.fonts.load('700 40px Anybody')]).catch(() => {});
  const c = document.createElement('canvas'); c.width = W * 4; c.height = H * 4; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.lineJoin = 'miter';
  const letra = (t, px, py, tam, color, ancho = 460, peso = 900) => { x.font = `${peso} ${tam}px Anybody, "Arial Black", sans-serif`; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; const k = Math.min(1, ancho / x.measureText(t).width); x.save(); x.translate(px, py); x.scale(k, 1); x.fillText(t, 0, 0); x.restore(); };
  const galon = (px, s, g, color, h = 104) => { x.fillStyle = color; x.beginPath(); x.moveTo(px - s * g * 0.5, 144 - h); x.lineTo(px + s * g * 0.5, 144 - h); x.lineTo(px + s * (g * 0.5 + 58), 144); x.lineTo(px + s * g * 0.5, 144 + h); x.lineTo(px - s * g * 0.5, 144 + h); x.lineTo(px + s * (58 - g * 0.5), 144); x.fill(); };
  const flecha = (px, py, s, t, color) => { x.fillStyle = color; x.beginPath(); x.moveTo(px + s * t, py); x.lineTo(px, py - t * 0.85); x.lineTo(px, py - t * 0.36); x.lineTo(px - s * t, py - t * 0.36); x.lineTo(px - s * t, py + t * 0.36); x.lineTo(px, py + t * 0.36); x.lineTo(px, py + t * 0.85); x.fill(); };
  const aviso = (titulo, color, icono) => { x.fillStyle = color; x.fillRect(0, 0, W, 12); x.fillRect(0, H - 12, W, 12); icono(color); letra(titulo, 256, 232, 64, BLANCO); };
  const linea = (color, g, pts) => { x.strokeStyle = color; x.lineWidth = g; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.stroke(); };
  const coche = (px, py, a, color) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = color; x.fillRect(-34, -20, 68, 18); x.fillRect(-20, -34, 36, 16); x.beginPath(); x.arc(-21, 2, 10, 0, 7); x.arc(21, 2, 10, 0, 7); x.fill(); x.restore(); };
  const D = {
    izquierda: () => { for (const k of [64, 192, 320, 448]) galon(k, -1, 40, NARANJA); }, derecha: () => { for (const k of [64, 192, 320, 448]) galon(k, 1, 40, NARANJA); },
    'cerrada-izquierda': () => { for (const k of [43, 128, 213, 299, 384, 469]) galon(k, -1, 38, ROJO, 118); }, 'cerrada-derecha': () => { for (const k of [43, 128, 213, 299, 384, 469]) galon(k, 1, 38, ROJO, 118); },
    salto: () => aviso('SALTO', AMBAR, (q) => { linea(q, 14, [[90, 180], [210, 180], [262, 118]]); coche(338, 86, -0.35, BLANCO); }),
    vacio: () => aviso('A FONDO', ROJO, (q) => { linea(q, 14, [[50, 126], [190, 126], [190, 184]]); linea(q, 14, [[322, 184], [322, 126], [462, 126]]); coche(256, 76, -0.12, BLANCO); }),
    puente: () => aviso('PUENTE', AMBAR, (q) => { linea(q, 14, [[70, 118], [442, 118]]); for (const k of [110, 207, 305, 402]) linea(q, 10, [[k, 118], [k, 182]]); coche(256, 96, 0, BLANCO); }),
    caida: () => aviso('PRECIPICIO', ROJO, (q) => { linea(q, 14, [[90, 92], [262, 92], [262, 186], [420, 186]]); coche(318, 126, 0.75, BLANCO); }),
    barro: () => aviso('BARRO', AMBAR, () => {}), agua: () => aviso('AGUA', CIAN, (q) => { for (const y of [108, 142, 176]) { x.strokeStyle = q; x.lineWidth = 12; x.beginPath(); for (let k = 0; k <= 60; k++) x[k ? 'lineTo' : 'moveTo'](90 + k * 5.5, y + Math.sin(k * 0.62) * 9); x.stroke(); } }),
    acelera: () => { for (const k of [64, 192, 320, 448]) galon(k, 1, 44, CIAN, 130); }, rampa: () => aviso('RAMPA', AMBAR, (q) => { x.fillStyle = q; x.beginPath(); x.moveTo(120, 184); x.lineTo(300, 184); x.lineTo(300, 112); x.fill(); coche(366, 78, -0.4, BLANCO); }), recto: () => letra('LODO', 256, 144, 190, NARANJA),
  };
  alternos.forEach((a, k) => { D[`ruta${k}`] = (lado) => {
    const i = lado > 0, xr = i ? 128 : 384, xp = i ? 384 : 128, riesgo = a.riesgo > 0.6 ? ROJO : a.riesgo > 0.3 ? AMBAR : CIAN; // la ruta alternativa, en el lado por el que sale
    x.fillStyle = riesgo; x.fillRect(i ? 0 : 256, 0, 256, 10); x.fillStyle = BLANCO; x.fillRect(i ? 256 : 0, 0, 256, 10); x.fillRect(253, 26, 6, 236);
    flecha(xr, 104, i ? -1 : 1, 66, riesgo); x.save(); x.translate(xp, 104); x.rotate(-Math.PI / 2); flecha(0, 0, 1, 62, BLANCO); x.restore(); letra(a.nombre.toUpperCase(), xr, 226, 46, riesgo, 226); letra('PISTA', xp, 226, 46, BLANCO, 200);
  }; });
  const lados = Object.fromEntries(circuito.filter((p) => p.tipo === 'portico').map((p) => [p.dibujo, p.lado]));
  DIBUJOS.forEach((n, k) => { if (!D[n]) return; x.save(); x.translate((k % 4) * W, (k >> 2) * H); x.beginPath(); x.rect(0, 0, W, H); x.clip(); D[n](lados[n]); x.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Material de la pantalla: matriz de LED, fallos de señal, filas muertas, cristal y barro seco. */
function materialLED(tex) {
  return adaptar(new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.4, metalness: 0, envMapIntensity: 0.55 }), {
    clave: 'led', uniformes: { tLam: { value: tex } },
    vertice: (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPan; varying vec2 vPu; varying vec4 vPan;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPu=uv; vPan=aPan;'); },
    fragmento: (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${RUIDO}\nuniform sampler2D tLam; varying vec2 vPu; varying vec4 vPan;
        vec3 celda(vec2 u, float k, vec2 dx, vec2 dy){ u=clamp(u,vec2(0.012),vec2(0.988)); return textureGrad(tLam,(vec2(mod(k,4.0),3.0-floor(k*0.25))+u)*0.25,dx*0.25,dy*0.25).rgb; } // el tamaño del píxel se toma de la pantalla, no de la rejilla de LED`)
        .replace('#include <map_fragment>', `
        float sem=vPan.y, T=uTiempo; vec2 red=vec2(112.0,63.0)*vPan.w; // aPan: dibujo, semilla, desfile, densidad
        float nitido=1.0-smoothstep(0.10,0.26,max(fwidth(vPu.x)*red.x,fwidth(vPu.y)*red.y)); vec2 ce=(floor(vPu*red)+0.5)/red, u=mix(vPu,ce,nitido);
        float corte=step(0.975,azar3(ivec3(int(floor(vPu.y*21.0)),int(floor(T*9.0)),int(sem*97.0))).x)*step(0.74,vr2(vec2(T*0.6,sem*31.0))); float des=corte*(azar3(ivec3(int(floor(T*9.0)),int(floor(vPu.y*21.0)),5)).y-0.5)*0.24; u.x+=des;
        if(abs(vPan.z)>0.001) u.x=fract(u.x+T*vPan.z);
        float ab=0.0022+abs(des)*0.12; vec2 dx=dFdx(vPu), dy=dFdy(vPu); vec3 luzL=vec3(celda(u+vec2(ab,0.0),vPan.x,dx,dy).r,celda(u,vPan.x,dx,dy).g,celda(u-vec2(ab,0.0),vPan.x,dx,dy).b); luzL+=vec3(0.010,0.012,0.018);
        vec2 pd=fract(vPu*red)-0.5; float punto=mix(0.62,smoothstep(0.5,0.18,length(pd))*1.5,nitido);
        vec3 mod3=azar3(ivec3(ivec2(floor(vPu*vec2(8.0,4.0))),int(sem*53.0))); float vivo=mod3.x>0.965?0.05:mod3.x>0.9?0.45+0.35*step(0.4,vr2(vec2(T*7.0,mod3.y*40.0))):1.0; vivo*=step(0.012,azar3(ivec3(int(floor(vPu.x*red.x)),7,int(sem*31.0))).x);
        float barrido=0.88+0.12*sin((vPu.y*3.0+T*0.8)*6.283), baila=0.93+0.07*vr2(vec2(T*13.0,sem*9.0));
        // Suciedad: barro que salpica desde abajo, chorretones y polvo pegado.
        vec2 q=vPu*vec2(1.78,1.0)+sem*7.0; float m1=fbm2(q*2.4), m2=fbm2(q*9.0+3.0), chorro=vr2(vec2(q.x*26.0,q.y*1.6))*smoothstep(0.9,0.2,vPu.y); float mugre=smoothstep(0.60,0.74,m1*0.6+m2*0.25+(1.0-smoothstep(0.0,0.6,vPu.y))*0.24+chorro*0.10), polvo=0.18+0.30*m2; polvo=mix(polvo,polvo*0.35,uLluvia);
        vec2 bo=min(vPu,1.0-vPu)*vec2(1.78,1.0); mugre=max(mugre,smoothstep(0.05,0.0,min(bo.x,bo.y)-m2*0.035));
        diffuseColor.rgb=mix(vec3(0.012,0.013,0.016),vec3(0.07,0.055,0.042),polvo*0.3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.15,0.095,0.058)*(0.7+0.6*m2),mugre);
        vec3 emiL=luzL*luzL*punto*vivo*barrido*baila*(1.0-polvo*0.45)*(1.0-mugre*0.85)*17.0;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.42+polvo*0.4,0.95,mugre);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emiL;');
    },
  });
}

/** Carril de aceleración: placas de acero hundidas en el barro con galones que corren hacia delante. */
const materialCarril = () => adaptar(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), {
  clave: 'carril', vertice: (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCu=uv;'); },
  fragmento: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${RUIDO}\nvarying vec2 vCu;`).replace('#include <map_fragment>', `
      float L=${CARRIL.largo.toFixed(1)}, A=${CARRIL.ancho.toFixed(1)}; vec2 m=vec2((vCu.x-0.5)*A,vCu.y*L); float n1=fbm2(vMundo.xz*0.9), n2=fbm2(vMundo.xz*4.0), mugre=smoothstep(0.58,0.74,n1*0.7+n2*0.3+0.10*smoothstep(0.55,1.0,abs(m.x)/A*2.0));
      float junta=smoothstep(0.03,0.0,abs(fract(m.y/2.4)-0.5)*2.4-1.17), rombo=smoothstep(0.35,0.5,abs(fract(m.x*4.0+m.y*4.0)-0.5)+abs(fract(m.x*4.0-m.y*4.0)-0.5)-0.28);
      float g=fract((m.y-abs(m.x)*0.85)/2.4-uTiempo*2.1), galon=smoothstep(0.0,0.06,g-0.46)*smoothstep(1.0,0.94,g)*step(abs(m.x),A*0.40), carril=smoothstep(0.05,0.02,abs(abs(m.x)-A*0.455)); float ola=0.45+0.55*pow(fract(m.y/L-uTiempo*1.25),2.0);
      vec2 pc=fract(m*11.0)-0.5; float led=mix(0.6,smoothstep(0.5,0.2,length(pc))*1.5,1.0-smoothstep(0.3,0.9,fwidth(m.x)*11.0));
      diffuseColor.rgb=mix(vec3(0.06,0.065,0.07)*(0.8+0.5*rombo),vec3(0.012),junta); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.17,0.105,0.062)*(0.7+0.6*n2),mugre*0.95);
      vec3 emiC=(vec3(0.02,1.35,2.0)*galon*led*ola*7.0+vec3(1.9,0.42,0.03)*carril*5.0)*(1.0-mugre*0.88);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(0.62,0.95,mugre);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emiC;'); },
});

const COLOR = new THREE.Color();
/** Pieza con color por vértice y UV en metros, para que el óxido tenga siempre el mismo tamaño. */
function pieza(g, c, m) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2), k = new Float32Array(p.count * 3); COLOR.set(c);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); u[i * 2] = (ax > ay && ax > az ? p.getZ(i) : p.getX(i)) * 0.42; u[i * 2 + 1] = (ay > ax && ay > az ? p.getZ(i) : p.getY(i)) * 0.42; k.set([COLOR.r, COLOR.g, COLOR.b], i * 3); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('normal', n); o.setAttribute('uv', new THREE.BufferAttribute(u, 2)); o.setAttribute('color', new THREE.BufferAttribute(k, 3)); return o;
}
const MT = new THREE.Matrix4(), V = (x, y, z) => new THREE.Vector3(x, y, z);
const caja = (x, y, z, w, h, d, c, r = 0.03, rx = 0, rz = 0) => pieza(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), c, MT.makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z).clone());
const tubo = (a, b, r, c, seg = 8) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length(); return pieza(new THREE.CylinderGeometry(r, r, l, seg), c, new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); };
const cable = (a, b, cae, r = 0.022) => pieza(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(...a), V((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - cae, (a[2] + b[2]) / 2), V(...b)), 10, r, 5), '#0b0b0c');

/** Marco blindado alrededor de una pantalla de `w`×`h` centrada en `y`. */
function marco(w, h, y, z = 0) {
  const l = [caja(0, y, z - 0.17, w + 0.34, h + 0.34, 0.26, '#5a5f66', 0.05), caja(0, y + h / 2 + 0.13, z + 0.02, w + 0.52, 0.2, 0.3, '#8b9097', 0.05), caja(0, y - h / 2 - 0.13, z + 0.02, w + 0.52, 0.2, 0.3, '#8b9097', 0.05)];
  for (const s of [1, -1]) { l.push(caja(s * (w / 2 + 0.15), y, z + 0.02, 0.2, h + 0.2, 0.3, '#8b9097', 0.05)); for (const q of [1, -1]) l.push(caja(s * (w / 2 + 0.1), y + q * (h / 2 + 0.08), z + 0.06, 0.52, 0.46, 0.3, '#d8571c', 0.06)); for (let k = 0; k < 4; k++) l.push(pieza(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6).rotateX(Math.PI / 2).translate(s * (w / 2 + 0.15), y - h * 0.36 + k * h * 0.24, z + 0.19), '#c8ccd0')); }
  for (let k = 0; k < Math.round(w / 0.6); k++) l.push(caja(-w / 2 + 0.3 + k * 0.6, y, z - 0.33, 0.1, h * 0.94, 0.09, '#3c4046', 0.02)); // aletas de refrigeración
  l.push(caja(-w * 0.2, y - h * 0.12, z - 0.45, 0.8, 0.95, 0.28, '#4a3f36', 0.04), caja(w * 0.24, y + h * 0.1, z - 0.42, 0.5, 0.6, 0.22, '#6b6f75', 0.04), cable([-w * 0.2, y - h * 0.4, z - 0.45], [w * 0.24, y - h * 0.1, z - 0.42], 0.5), cable([-w * 0.3, y - h * 0.4, z - 0.4], [-w * 0.36, y - h / 2 - 0.9, z - 0.2], 0.3));
  // Visera con focos y luz de aviso.
  l.push(caja(0, y + h / 2 + 0.3, z + 0.26, w * 0.96, 0.05, 0.62, '#33363b', 0.02, 0.2)); for (const s of [-0.3, 0.3]) l.push(tubo([s * w, y + h / 2 + 0.2, z], [s * w, y + h / 2 + 0.62, z + 0.42], 0.03, '#3c4046'), caja(s * w, y + h / 2 + 0.64, z + 0.5, 0.34, 0.2, 0.22, '#24262a', 0.04, 0.5));
  return l;
}
const PW = 4.7, PH = 2.64, PY = 3.15; // pantalla lateral
function poste() {
  const l = marco(PW, PH, PY); for (const s of [1, -1]) { const x = s * 1.75; l.push(caja(x, 1.35, -0.34, 0.2, 5.0, 0.2, '#7d6a58', 0.02), caja(x, 1.35, -0.34, 0.34, 5.0, 0.07, '#7d6a58', 0.01), tubo([x, 1.7, -0.36], [x * 0.92, -0.05, -1.7], 0.055, '#6d5f52'), caja(x, 0.05, -0.34, 1.0, 0.62, 1.0, '#8f8b84', 0.09), caja(x, 0.42, -0.34, 0.5, 0.08, 0.5, '#4a4d52', 0.02)); for (let k = 0; k < 3; k++) l.push(caja(x + (k - 1) * 0.44, 0.13 + (k % 2) * 0.02, 0.42, 0.5, 0.24, 0.32, k % 2 ? '#6f6350' : '#7c6f59', 0.1, 0, (k - 1) * 0.08)); }
  l.push(tubo([-1.75, 1.45, -0.34], [1.75, 0.65, -0.34], 0.035, '#6d5f52'), tubo([1.75, 1.45, -0.34], [-1.75, 0.65, -0.34], 0.035, '#6d5f52')); return mergeGeometries(l);
}
/** Celosía de cuatro largueros entre dos puntos, vertical u horizontal. */
function celosia(a, b, lado, c) {
  const A = V(...a), B = V(...b), d = B.clone().sub(A), n = Math.max(3, Math.round(d.length() / (lado * 1.25))), hor = Math.abs(d.x) > Math.abs(d.y), U = hor ? V(0, 1, 0) : V(1, 0, 0), W2 = V(0, 0, 1), l = [], e = (k, i, j) => { const p = A.clone().addScaledVector(d, k / n).addScaledVector(U, i * lado / 2).addScaledVector(W2, j * lado / 2); return [p.x, p.y, p.z]; };
  for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) l.push(tubo(e(0, i, j), e(n, i, j), 0.06, c));
  for (let k = 0; k < n; k++) { const s = k % 2 ? 1 : -1; l.push(tubo(e(k, s, 1), e(k + 1, -s, 1), 0.032, c, 6), tubo(e(k, s, -1), e(k + 1, -s, -1), 0.032, c, 6), tubo(e(k, 1, s), e(k + 1, 1, -s), 0.032, c, 6), tubo(e(k, -1, s), e(k + 1, -1, -s), 0.032, c, 6)); } return l;
}
const GH = 3.9, GW = GH * (W / H), GY = 7.9;
function portico(p, yi, yd, y) {
  const w = p.ancho, l = [...celosia([w, yi - 0.6, 0], [w, y + GY + 1.0, 0], 0.62, '#8a7460'), ...celosia([-w, yd - 0.6, 0], [-w, y + GY + 1.0, 0], 0.62, '#8a7460'), ...celosia([-w - 0.3, y + GY + 0.6, -0.55], [w + 0.3, y + GY + 0.6, -0.55], 0.7, '#8a7460'), ...marco(GW, GH, y + GY)];
  for (const [s, q] of [[1, yi], [-1, yd]]) { l.push(caja(s * w, q + 0.1, 0, 1.5, 0.9, 1.5, '#8f8b84', 0.12)); for (let k = 0; k < 5; k++) l.push(caja(s * w, q + 0.8 + k * 0.34, 0.36, 0.7, 0.17, 0.04, k % 2 ? '#141414' : '#e06a1e', 0.01)); }
  l.push(cable([-w * 0.9, y + GY + 0.3, -0.5], [-GW / 2, y + GY - 0.8, -0.3], 0.7), cable([w * 0.9, y + GY + 0.3, -0.5], [GW / 2, y + GY - 0.5, -0.3], 0.9)); return mergeGeometries(l).applyMatrix4(new THREE.Matrix4().makeRotationY(p.rumbo + Math.PI).setPosition(p.x, 0, p.z));
}

/** Construye las pantallas y los carriles de un circuito. `altura(x, z)` da el terreno. */
export async function crearPantallas(caminos, altura, { oxido, oxidoN, oxidoA }) {
  const grupo = new THREE.Group(), lista = pantallas(caminos), tex = await lamina(lista, caminos.alternos), led = materialLED(tex), hierro = adaptar(new THREE.MeshStandardMaterial({ map: oxido, normalMap: oxidoN, roughnessMap: oxidoA, vertexColors: true, color: new THREE.Color(2.1, 2.1, 2.1), roughness: 1, metalness: 0.35 }), { clave: 'hierro' }), suelo = materialCarril(), gs = [];
  const lat = lista.filter((p) => p.tipo === 'lateral').map((p) => asentar(p, altura)).filter(Boolean), por = lista.filter((p) => p.tipo === 'portico'), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const g = poste(), postes = new THREE.InstancedMesh(g, hierro, lat.length), plano = new THREE.PlaneGeometry(1, 1), pan = new THREE.InstancedMesh(plano, led, lat.length + por.length), a = new Float32Array((lat.length + por.length) * 4); gs.push(g, plano);
  const dato = (i, p, den) => { const k = DIBUJOS.indexOf(p.dibujo), desfila = { izquierda: 0.22, derecha: -0.22, 'cerrada-izquierda': 0.34, 'cerrada-derecha': -0.34 }[p.dibujo] ?? 0; a.set([k, ((i * 0.618) % 1) + 0.01, desfila, den], i * 4); };
  lat.forEach((p, i) => { Q.setFromEuler(E.set(0, p.giro, (((i * 37) % 7) - 3) * 0.008)); M.compose(V(p.x, p.y, p.z), Q, V(1, 1, 1)); postes.setMatrixAt(i, M); pan.setMatrixAt(i, M.multiply(new THREE.Matrix4().makeScale(PW, PH, 1).setPosition(0, PY, 0.02))); dato(i, p, 1); });
  const vigas = por.map((p, k) => { const cx = Math.cos(p.rumbo), sx = Math.sin(p.rumbo), h = (s) => altura(p.x - cx * s, p.z + sx * s), y = p.cam.y[p.i], i = lat.length + k; Q.setFromEuler(E.set(0, p.rumbo + Math.PI, 0)); M.compose(V(p.x, 0, p.z), Q, V(1, 1, 1)); pan.setMatrixAt(i, M.multiply(new THREE.Matrix4().makeScale(GW, GH, 1).setPosition(0, y + GY, 0.02))); dato(i, p, 1.3); return portico(p, h(p.ancho), h(-p.ancho), y); });
  plano.setAttribute('aPan', new THREE.InstancedBufferAttribute(a, 4));
  if (vigas.length) { const v = mergeGeometries(vigas), m = new THREE.Mesh(v, hierro); gs.push(v); m.castShadow = m.receiveShadow = true; grupo.add(m); }
  const tiras = carriles(caminos).map((c) => { const n = 30, k = 4, t = new THREE.PlaneGeometry(1, 1, k, n), p = t.attributes.position, u = t.attributes.uv; for (let i = 0; i < p.count; i++) { const l = u.getY(i) * CARRIL.largo, w = (u.getX(i) - 0.5) * CARRIL.ancho, x = c.x + c.sen * l + c.cos * w, z = c.z + c.cos * l - c.sen * w; p.setXYZ(i, x, altura(x, z) + 0.06, z); } t.setIndex(Array.from(t.index.array).reduce((o, _, i, q) => (i % 3 ? o : (o.push(q[i], q[i + 2], q[i + 1]), o)), [])); t.computeVertexNormals(); return t; });
  if (tiras.length) { const t = mergeGeometries(tiras), m = new THREE.Mesh(t, suelo); gs.push(t); m.receiveShadow = true; m.renderOrder = 2; grupo.add(m); }
  for (const m of [postes, pan]) { m.castShadow = m.receiveShadow = m === postes; m.computeBoundingSphere(); grupo.add(m); }
  return { grupo, liberar() { gs.forEach((q) => q.dispose()); [led, hierro, suelo].forEach((m) => m.dispose()); [tex, oxido, oxidoN, oxidoA].forEach((q) => q.dispose()); postes.dispose(); pan.dispose(); } };
}
