// Capas del suelo a partir de fotos escaneadas, y atlas de polvo y barro dibujados en la GPU.
import * as THREE from 'three';
import { Pasada } from './comun.js';
import { imagen } from './cargar.js';

const PERIODICO = /* glsl */ `
uvec3 pcg3(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 az(ivec2 p, int per, int s){ p = ((p%per)+per)%per; return vec3(pcg3(uvec3(p, s)))*(1.0/4294967295.0); }
float vr(vec2 p, int per, int s){ vec2 i=floor(p), f=p-i; f=f*f*f*(f*(f*6.0-15.0)+10.0); ivec2 q=ivec2(i);
  return mix(mix(az(q,per,s).x,az(q+ivec2(1,0),per,s).x,f.x),mix(az(q+ivec2(0,1),per,s).x,az(q+ivec2(1,1),per,s).x,f.x),f.y); }
float fbm(vec2 uv, int per, int s, int oct){ float r=0.0,a=0.5,n=0.0; for(int i=0;i<oct;i++){ r+=a*vr(uv*float(per),per,s+i); n+=a; a*=0.5; per*=2; } return r/n; }
`;

const UNIR = /* glsl */ `
uniform sampler2D tC, tN, tH; uniform int uPaso; uniform vec3 uTinte; uniform vec4 uAj; // saturación, contraste, rugosidad, ganancia de altura
void main(){ vec2 u=vUv;
  if(uPaso==0){ vec3 c=texture(tC,u).rgb; c=mix(c/12.92,pow((c+0.055)/1.055,vec3(2.4)),step(0.04045,c)); float l=dot(c,vec3(0.2126,0.7152,0.0722)); c=max(vec3(0.0),l+(c-l)*uAj.x); c=max(vec3(0.0),mix(vec3(0.18),c/0.18*0.18,1.0)); c=pow(c/0.18,vec3(uAj.y))*0.18*uTinte;
    sal=vec4(sqrt(clamp(c,0.0,1.0)), clamp((texture(tH,u).r-0.5)*uAj.w+0.5,0.0,1.0)); }
  else { vec3 n=texture(tN,u).rgb; sal=vec4(n.r,n.g,clamp(n.b*uAj.z,0.0,1.0),texture(tH,u).g); } }`;

/** Archivos de las cuatro capas del suelo de un tema. */
export const archivosSuelo = (tema) => tema.suelos.map((s) => ['c.webp', 'n.jpg', 'h.jpg'].map((x) => `suelo/${s.n}_${x}`));

/** Monta las cuatro capas del suelo (barro, firme, roca y exterior) a partir de materiales escaneados. */
export async function crearTexturasSuelo(renderer, tema, tam = 1024) {
  const op = { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 8 };
  const capas = await Promise.all(archivosSuelo(tema).map(async (l, i) => ({ s: tema.suelos[i], t: await Promise.all(l.map((f) => imagen(f, { dato: true, repetir: true, aniso: 1 }))) })));
  const A = new THREE.WebGLArrayRenderTarget(tam, tam, 4, op), B = new THREE.WebGLArrayRenderTarget(tam, tam, 4, op);
  const p = new Pasada(UNIR, { tC: { value: null }, tN: { value: null }, tH: { value: null }, uPaso: { value: 0 }, uTinte: { value: new THREE.Vector3() }, uAj: { value: new THREE.Vector4() } });
  capas.forEach(({ s, t }, i) => { [p.u.tC.value, p.u.tN.value, p.u.tH.value] = t; p.u.uTinte.value.set(...(s.tinte ?? [1, 1, 1])); p.u.uAj.value.set(s.sat ?? 1, s.con ?? 1, s.rug ?? 1, s.alt ?? 1.4); p.u.uPaso.value = 0; p.dibujar(renderer, A, i); p.u.uPaso.value = 1; p.dibujar(renderer, B, i); t.forEach((x) => x.dispose()); });
  renderer.setRenderTarget(null); p.liberar();
  return { color: A.texture, normal: B.texture, liberar() { A.dispose(); B.dispose(); } };
}

/** Atlas 4×4 de nubes de polvo (R alfa, G luz lateral, B luz superior) y otro de terrones de barro. */
export function crearAtlas(renderer) {
  const op = { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false };
  const nubes = new THREE.WebGLRenderTarget(1024, 1024, op), terrones = new THREE.WebGLRenderTarget(512, 512, op);
  const COM = `${PERIODICO}
  float den(vec2 p, vec2 s){ float a=fbm(p*0.25+s,6,3,5), b=fbm(p*0.25+s*1.7+a*0.12,14,9,4); return clamp(1.25-length(p)*1.35-(a-0.5)*1.5-(b-0.5)*0.75,0.0,1.0); }`;
  new Pasada(`${COM}
  void main(){ vec2 g=vUv*4.0, c=floor(g), p=(fract(g)-0.5)*2.16, s=c*0.137+0.03; float d=den(p,s), lx=0.0, ly=0.0;
    for(int i=1;i<=5;i++){ float t=float(i)*0.085; lx+=den(p+vec2(t,0),s); ly+=den(p+vec2(0,t),s); }
    float borde=smoothstep(1.06,0.8,length(p));
    sal=vec4(smoothstep(0.02,0.75,d)*borde, exp(-lx*0.55), exp(-ly*0.55), 1.0); }`).dibujar(renderer, nubes);
  new Pasada(`${COM}
  float f(vec2 p, vec2 s){ float a=atan(p.y,p.x), r=length(p); float w=0.0; for(int k=1;k<6;k++){ vec3 h=az(ivec2(s*97.0),4096,k); w+=(h.x-0.5)*cos(a*float(k+1)+h.y*6.28)/float(k); }
    float cuerpo=0.52+w*0.42-r; for(int k=0;k<5;k++){ vec3 h=az(ivec2(s*97.0),4096,20+k); vec2 q=(h.xy-0.5)*1.5; cuerpo=max(cuerpo,(0.06+h.z*0.13)-length(p-q)); } return cuerpo; }
  void main(){ vec2 g=vUv*4.0, c=floor(g), p=(fract(g)-0.5)*2.1, s=c+1.0; float d=f(p,s); float e=0.03;
    vec2 n=vec2(f(p+vec2(e,0),s)-f(p-vec2(e,0),s), f(p+vec2(0,e),s)-f(p-vec2(0,e),s))/(2.0*e); float b=smoothstep(0.0,0.2,d);
    n*=-(1.0-b*0.7)*0.7; n+=(vec2(fbm(vUv,60,3,4),fbm(vUv,60,7,4))-0.5)*1.9;
    sal=vec4(n*0.5+0.5, smoothstep(-0.02,0.03,d), b); }`).dibujar(renderer, terrones);
  // Sombra de las nubes sobre el terreno, repetible.
  const cielo = new THREE.WebGLRenderTarget(256, 256, { ...op, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  new Pasada(`${PERIODICO} void main(){ float a=fbm(vUv,4,60,5), b=fbm(vUv+a*0.12,9,71,3); sal=vec4(vec3(a*0.75+b*0.25),1.0); }`).dibujar(renderer, cielo);
  renderer.setRenderTarget(null);
  return { nubes: nubes.texture, terrones: terrones.texture, sombraNubes: cielo.texture, liberar() { nubes.dispose(); terrones.dispose(); cielo.dispose(); } };
}
