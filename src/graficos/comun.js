// Uniformes y GLSL compartidos por todos los materiales: sombra horneada, niebla y ruido.
import * as THREE from 'three';
import { MITAD } from '../mundo/generador.js';

export const U = {
  uTiempo: { value: 0 },
  uSol: { value: new THREE.Vector3(0, 1, 0) },
  uSolColor: { value: new THREE.Color(1, 1, 1) },
  uCieloColor: { value: new THREE.Color(0.5, 0.6, 0.8) },
  uNiebla: { value: new THREE.Color(0.7, 0.7, 0.7) },
  uNieblaSol: { value: new THREE.Color(1, 0.8, 0.6) },
  uNieblaDens: { value: 0.0012 },
  uNieblaBase: { value: 0 },
  uNieblaCaida: { value: 0.02 },
  tLuz: { value: null }, // R: altura de sombra, G: altura del terreno, B: oclusión
  tAltura: { value: null },
  tNubes: { value: null }, // sombra de las nubes, repetible
  uNubes: { value: 0.55 }, // cuánto tapan el sol
  uLluvia: { value: 0 },
  uBarroColor: { value: new THREE.Color(0.2, 0.1, 0.05) },
};

export const RUIDO = /* glsl */ `
uvec3 pcg3(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 azar3(ivec3 p){ return vec3(pcg3(uvec3(p + 32768)))*(1.0/4294967295.0); }
float vr3(vec3 p){ vec3 i=floor(p), f=p-i; f=f*f*(3.0-2.0*f); ivec3 q=ivec3(i);
  float a=azar3(q).x, b=azar3(q+ivec3(1,0,0)).x, c=azar3(q+ivec3(0,1,0)).x, d=azar3(q+ivec3(1,1,0)).x;
  float e=azar3(q+ivec3(0,0,1)).x, g=azar3(q+ivec3(1,0,1)).x, h=azar3(q+ivec3(0,1,1)).x, k=azar3(q+ivec3(1,1,1)).x;
  return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),mix(mix(e,g,f.x),mix(h,k,f.x),f.y),f.z); }
float vr2(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.0-2.0*f); ivec3 q=ivec3(i,7);
  return mix(mix(azar3(q).x,azar3(q+ivec3(1,0,0)).x,f.x),mix(azar3(q+ivec3(0,1,0)).x,azar3(q+ivec3(1,1,0)).x,f.x),f.y); }
float fbm2(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*vr2(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=0.5; } return s; }
`;

export const COMUN = /* glsl */ `
uniform vec3 uSol, uSolColor, uCieloColor, uNiebla, uNieblaSol;
uniform float uTiempo, uNieblaDens, uNieblaBase, uNieblaCaida, uNubes, uLluvia;
uniform sampler2D tLuz, tNubes;
const float MITAD = ${MITAD.toFixed(1)};
vec4 luzMundo(vec2 xz){ vec2 n=vec2(textureSize(tLuz,0)); return texture2D(tLuz, ((xz+MITAD)/(2.0*MITAD)*(n-1.0)+0.5)/n); }
float sombraSol(vec3 p, vec4 l){ float n=texture2D(tNubes, p.xz*0.0021+vec2(uTiempo*0.0032, uTiempo*0.0019)).r; return smoothstep(-0.5, 0.9, p.y - l.r)*(1.0-uNubes*smoothstep(0.46,0.66,n)); }
vec3 niebla(vec3 c, vec3 p){
  vec3 r = p - cameraPosition; float d = length(r); vec3 v = r/max(d,0.001);
  float k = uNieblaCaida, y0 = cameraPosition.y - uNieblaBase, dy = v.y*d;
  float integral = abs(dy*k) > 0.001 ? (1.0-exp(-clamp(dy*k,-20.0,20.0)))/(dy*k) : 1.0;
  float opt = uNieblaDens*exp(-clamp(y0*k,-3.0,6.0))*d*clamp(integral,0.0,8.0);
  float f = 1.0 - exp(-opt);
  float s = pow(max(dot(v,uSol),0.0), 6.0);
  return mix(c, mix(uNiebla, uNieblaSol, s), f);
}
`;

const luces = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sombraSol(vMundo, luzM);',
);

/**
 * Adapta un material de three: sombra lejana del terreno, oclusión, niebla y máscara de movimiento.
 * `opciones.vertice` y `opciones.fragmento` son funciones que reciben el shader para añadir más cambios.
 */
export function adaptar(mat, { mascara = 1, uniformes = {}, vertice, fragmento, clave = '' } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, uniformes);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 pm = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            pm = instanceMatrix * pm;
          #endif
          vMundo = (modelMatrix * pm).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\n${COMUN}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nvec4 luzM = luzMundo(vMundo.xz); float aoM = 1.0;')
      // Mojado: oscurece lo poroso y deja brillo en lo que mira al cielo.
      .replace('#include <lights_physical_fragment>', `if(uLluvia>0.01){ float cielo=smoothstep(0.1,0.85,inverseTransformDirection(normal,viewMatrix).y), poro=smoothstep(0.15,0.6,roughnessFactor); diffuseColor.rgb*=mix(1.0,mix(0.92,0.6,poro),uLluvia); roughnessFactor=mix(roughnessFactor,mix(0.42,0.2,cielo),uLluvia*(0.35+0.5*cielo)); }
        #include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_begin>', luces)
      .replace('#include <aomap_fragment>', `
        float aoT = mix(1.0, luzM.b, smoothstep(9.0, 0.0, vMundo.y - luzM.g)) * aoM;
        reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(2.6,0.52,0.07)*luzM.a*exp(-max(vMundo.y-luzM.g,0.0)*0.22);
        reflectedLight.indirectDiffuse *= aoT; reflectedLight.indirectSpecular *= aoT * mix(0.45, 1.0, sombraSol(vMundo, luzM));`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb = niebla(gl_FragColor.rgb, vMundo); ${mat.transparent ? '' : `gl_FragColor.a = ${mascara.toFixed(1)};`}`);
    vertice?.(s); fragmento?.(s);
  };
  mat.customProgramCacheKey = () => `lodo-${clave}-${mascara}`;
  return mat;
}

/** Pasada a pantalla completa reutilizable. */
const triangulo = new THREE.BufferGeometry();
triangulo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
export class Pasada {
  constructor(fragmento, uniformes = {}, extra = {}) {
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: uniformes, ...extra,
      vertexShader: 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float; precision highp int; precision highp sampler2DArray; in vec2 vUv; out vec4 sal;\n${fragmento}`,
    });
    this.malla = new THREE.Mesh(triangulo, this.mat); this.malla.frustumCulled = false;
    this.escena = new THREE.Scene(); this.escena.add(this.malla);
    this.camara = new THREE.Camera();
    this.u = this.mat.uniforms;
  }
  dibujar(r, destino = null, capa = 0) { r.setRenderTarget(destino, capa); r.render(this.escena, this.camara); }
  liberar() { this.mat.dispose(); }
}
