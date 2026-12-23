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
  tBruma: { value: null }, // cielo muy borroso: color del aire en cada dirección
  tDistancia: { value: null }, // en B, distancia de cada píxel a la cámara
  uPantalla: { value: new THREE.Vector2(1, 1) },
  tPrevio: { value: null }, // fotograma anterior a media resolución: color y, en alfa, distancia a la cámara
  uPrevVP: { value: new THREE.Matrix4() },
  uReflejo: { value: new THREE.Vector4(0, 0, 0, 0) }, // activo, rugosidad máxima, semilla del ruido, alcance en metros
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
uniform sampler2D tLuz, tNubes; uniform samplerCube tBruma;
float gNiebla = 0.0; // cuánto tapa el aire en este píxel
const float MITAD = ${MITAD.toFixed(1)};
vec4 luzMundo(vec2 xz){ vec2 n=vec2(textureSize(tLuz,0)); return texture2D(tLuz, ((xz+MITAD)/(2.0*MITAD)*(n-1.0)+0.5)/n); }
float sombraSol(vec3 p, vec4 l){ float n=texture2D(tNubes, p.xz*0.0021+vec2(uTiempo*0.0032, uTiempo*0.0019)).r; return smoothstep(-0.5, 0.9, p.y - l.r)*(1.0-uNubes*smoothstep(0.46,0.66,n)); }
vec3 niebla(vec3 c, vec3 p){
  vec3 r = p - cameraPosition; float d = length(r); vec3 v = r/max(d,0.001);
  float k = uNieblaCaida, y0 = cameraPosition.y - uNieblaBase, dy = v.y*d;
  float integral = abs(dy*k) > 0.001 ? (1.0-exp(-clamp(dy*k,-20.0,20.0)))/(dy*k) : 1.0;
  // Bancos de bruma que se mueven despacio, y aire que se come antes el azul que el rojo.
  float banco = 0.72 + 0.56*texture2D(tNubes, p.xz*0.0043+vec2(uTiempo*0.0021,-uTiempo*0.0013)).r;
  float opt = uNieblaDens*exp(-clamp(y0*k,-3.0,6.0))*d*clamp(integral,0.0,8.0)*banco;
  vec3 pasa = exp(-opt*vec3(0.86,1.0,1.2)); gNiebla = 1.0 - pasa.g;
  float mu = max(dot(v,uSol),0.0), s = 0.75*pow(mu, 6.0) + 0.25*0.19/pow(max(1.81-1.8*mu,0.02),1.5)*0.12; // halo ancho y corona de Mie
  vec3 aire = mix(uNiebla, textureLod(tBruma, vec3(v.x,max(v.y,0.04),v.z), 0.0).rgb, 0.4);
  return c*pasa + mix(aire, uNieblaSol, min(s,1.0))*(1.0-pasa);
}
`;

// Reflejo del entorno cercano: avanza por la imagen del fotograma anterior. Devuelve color y peso.
const REFLEJO = /* glsl */ `
uniform sampler2D tPrevio; uniform mat4 uPrevVP; uniform vec4 uReflejo;
vec4 reflejo(vec3 P, vec3 R, float rug){
  float peso = smoothstep(uReflejo.y, uReflejo.y*0.45, rug); if(uReflejo.x<0.5 || peso<0.01) return vec4(0.0); float lejosR=distance(P,cameraPosition); if(lejosR>60.0) return vec4(0.0); peso*=smoothstep(60.0,40.0,lejosR);
  vec2 tam = vec2(textureSize(tPrevio,0)); float j = fract(52.9829189*fract(dot(gl_FragCoord.xy+uReflejo.z*5.588238,vec2(0.06711056,0.00583715)))), ta = 0.0;
  for(int i=0;i<SALTOS;i++){
    float k=(float(i)+0.35+j*0.65)/float(SALTOS), t=uReflejo.w*k*k; vec4 q=uPrevVP*vec4(P+R*t,1.0); if(q.w<0.15) break;
    vec2 u=q.xy/q.w*0.5+0.5; if(u.x<0.0||u.y<0.0||u.x>1.0||u.y>1.0) break;
    float dz=q.w-texelFetch(tPrevio,ivec2(u*tam),0).a;
    if(dz>0.03+q.w*0.004){ if(dz<0.45+(t-ta)*1.5){
        float a=ta, b=t; for(int n=0;n<3;n++){ float m=(a+b)*0.5; q=uPrevVP*vec4(P+R*m,1.0); u=q.xy/q.w*0.5+0.5; if(q.w>texelFetch(tPrevio,ivec2(clamp(u,0.0,0.999)*tam),0).a+0.02) b=m; else a=m; }
        vec2 bo=smoothstep(0.0,0.1,u)*smoothstep(1.0,0.9,u); return vec4(min(textureLod(tPrevio,u,0.0).rgb,vec3(12.0)), peso*bo.x*bo.y*(1.0-smoothstep(0.7,1.0,k))); }
      if(dz<3.0) return vec4(0.0); }
    ta=t; }
  return vec4(0.0); }
`;
const MAPAS = THREE.ShaderChunk.lights_fragment_maps
  .replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
    #if !defined( USE_CLEARCOAT ) && !defined( SIN_REFLEJO )
    { vec4 rf = reflejo(vMundo, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness); iblRadiance = mix(iblRadiance, rf.rgb, rf.a); gEspejo = rf.a; }
    #endif`)
  .replace('clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );', `{ vec3 cr = getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
    if(material.clearcoat > 0.05){ vec4 rf = reflejo(vMundo, inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), material.clearcoatRoughness); cr = mix(cr, rf.rgb, rf.a); } clearcoatRadiance += cr; }`);

// Relieve fino para lo que no lleva fotos: ruido en tres planos que mueve la normal, la rugosidad y un poco el color.
const RELIEVE = /* glsl */ `
float grano(vec3 p, vec3 w){ return texture2D(tNubes,p.zy).r*w.x+texture2D(tNubes,p.xz).r*w.y+texture2D(tNubes,p.xy).r*w.z; }
vec3 bultos(vec3 pv, vec3 n, float h){ vec3 a=dFdx(pv), b=dFdy(pv), r1=cross(b,n), r2=cross(n,a); float d=dot(a,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*n-g); }
`;

const luces = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sombraSol(vMundo, luzM);',
);

/**
 * Adapta un material de three: sombra lejana del terreno, oclusión, reflejos del entorno, niebla y, en alfa, los datos que
 * necesita el posproceso: 2 × número de vehículo (0 = quieto) más la parte del color que no es luz ambiente.
 * `opciones.vertice` y `opciones.fragmento` son funciones que reciben el shader para añadir más cambios.
 */
export function adaptar(mat, { uniformes = {}, vertice, fragmento, clave = '', coche = '0.0', relieve = 0 } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, uniformes);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 pm = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            pm = instanceMatrix * pm;
          #endif
          vMundo = (modelMatrix * pm).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\nfloat gEspejo = 0.0;\n#define SALTOS 10\n${COMUN}\n${REFLEJO}\n${relieve ? `${RELIEVE}varying vec3 vPieza;` : ''}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nvec4 luzM = luzMundo(vMundo.xz); float aoM = 1.0;')
      // Mojado: oscurece lo poroso y deja brillo en lo que mira al cielo.
      .replace('#include <lights_physical_fragment>', `if(uLluvia>0.01){ float cielo=smoothstep(0.1,0.85,inverseTransformDirection(normal,viewMatrix).y), poro=smoothstep(0.15,0.6,roughnessFactor); diffuseColor.rgb*=mix(1.0,mix(0.92,0.6,poro),uLluvia); roughnessFactor=mix(roughnessFactor,mix(0.42,0.2,cielo),uLluvia*(0.35+0.5*cielo)); }
        #include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_begin>', luces).replace('#include <lights_fragment_maps>', MAPAS)
      .replace('#include <aomap_fragment>', `
        float aoT = mix(1.0, luzM.b, smoothstep(9.0, 0.0, vMundo.y - luzM.g)) * aoM;
        reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(2.6,0.52,0.07)*luzM.a*exp(-max(vMundo.y-luzM.g,0.0)*0.22);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= aoT;
        #endif
        reflectedLight.indirectDiffuse *= aoT; reflectedLight.indirectSpecular *= mix(aoT * mix(0.45, 1.0, sombraSol(vMundo, luzM)), 1.0, gEspejo);`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb = niebla(gl_FragColor.rgb, vMundo);
        ${mat.transparent ? '' : `{ const vec3 LU = vec3(0.2126,0.7152,0.0722); float amb = dot(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, LU)/max(dot(outgoingLight, LU), 1e-4);
          #ifdef USE_CLEARCOAT
            amb += dot(clearcoatSpecularIndirect * material.clearcoat, LU)/max(dot(outgoingLight, LU), 1e-4);
          #endif
          gl_FragColor.a = floor(${coche}+0.5)*2.0 + clamp(1.0 - amb*(1.0-gNiebla), 0.0, 0.98); }`}`);
    if (mat.roughnessMap) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\naoM *= texelRoughness.r;');
    if (relieve) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPieza;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPieza = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float lejos=smoothstep(28.0,8.0,length(vViewPosition)); vec3 w=abs(normalize(cross(dFdx(vPieza),dFdy(vPieza))+1e-9)); w=pow(w,vec3(4.0)); w/=w.x+w.y+w.z;
          float g1=grano(vPieza*0.37,w), g2=lejos>0.01?grano(vPieza*2.3+0.31,w):0.5; roughnessFactor=clamp(roughnessFactor*mix(0.72,1.3,smoothstep(0.32,0.68,g1*0.6+g2*0.4)),0.05,1.0); diffuseColor.rgb*=mix(0.8,1.14,g1);
          if(lejos>0.01) normal=bultos(-vViewPosition,normal,(g1*0.012+g2*0.0045)*lejos*${relieve.toFixed(2)}); }`);
    }
    vertice?.(s); fragmento?.(s);
  };
  mat.customProgramCacheKey = () => `lodo-${clave}-${relieve}`;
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
