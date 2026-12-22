// Mar del atolón: fondo a la vista en la orilla, turquesa en la laguna, azul mar adentro y espuma que sube y baja.
import * as THREE from 'three';
import { adaptar, Pasada } from './comun.js';
import { ALTURA_GLSL } from './terreno.js';

/** Loseta de olas: RG pendiente del rizado, B ruido suave, A ruido fino. Se calcula una vez y luego solo se lee. */
function loseta(renderer) {
  const o = new THREE.WebGLRenderTarget(512, 512, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, anisotropy: 8 });
  const p = new Pasada(`uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
    float r(vec2 u, int n, int s){ vec2 p=u*float(n), i=floor(p), f=p-i; f=f*f*f*(f*(f*6.0-15.0)+10.0); ivec2 q=ivec2(i);
      #define A(a,b) float(pcg(uvec3(((q+ivec2(a,b))%n+n)%n,s)).x)*(1.0/4294967295.0)
      return mix(mix(A(0,0),A(1,0),f.x),mix(A(0,1),A(1,1),f.x),f.y); }
    float f(vec2 u, int n, int s){ float t=0.0,a=0.5; for(int i=0;i<4;i++){ t+=a*r(u,n,s+i); a*=0.5; n*=2; } return t/0.9375; }
    float h(vec2 u){ float a=1.0-abs(f(u,7,3)*2.0-1.0), b=1.0-abs(f(u+0.37,13,9)*2.0-1.0); return a*a*0.6+b*b*0.4; }
    void main(){ float e=1.0/512.0; sal=vec4((h(vUv+vec2(e,0))-h(vUv-vec2(e,0)))*5.0+0.5,(h(vUv+vec2(0,e))-h(vUv-vec2(0,e)))*5.0+0.5,f(vUv,5,20),f(vUv,34,40)); }`);
  p.dibujar(renderer, o); renderer.setRenderTarget(null); p.liberar(); return o;
}

export function crearMar(renderer, nivel, tema) {
  const olas = loseta(renderer);
  const v = (c) => ({ value: new THREE.Vector3(...c) });
  const mat = adaptar(new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.1, metalness: 0, depthWrite: false, envMapIntensity: 1.1 }), {
    clave: 'mar', uniformes: { uOrilla: v(tema.marOrilla), uLaguna: v(tema.marLaguna), uHondo: v(tema.marHondo), tOlas: { value: olas.texture } },
    fragmento: (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${ALTURA_GLSL}\nuniform sampler2D tOlas; uniform vec3 uOrilla, uLaguna, uHondo;
        vec3 olaG(vec2 p, vec2 d, float l, float a, float t){ float k=6.2832/l, f=dot(normalize(d),p)*k+t*sqrt(9.8*k); return vec3(normalize(d)*k*a*cos(f), a*sin(f)); }`)
        .replace('#include <map_fragment>', `
        vec2 xz=vMundo.xz; float t=uTiempo, lej=length(cameraPosition-vMundo), cerca=1.0-smoothstep(40.0,420.0,lej);
        float suelo=alturaT(xz)-smoothstep(0.0,260.0,max(abs(xz.x),abs(xz.y))-MITAD)*30.0;
        vec4 g0=texture2D(tOlas,xz*0.0061+t*0.0011), a1=texture2D(tOlas,xz*0.043+vec2(t*0.011,t*0.007)), a2=texture2D(tOlas,xz.yx*vec2(0.101,-0.101)+vec2(-t*0.019,t*0.013));
        float prof=vMundo.y+sin(t*0.55+g0.b*12.0)*0.05-suelo; if(prof<0.0) discard;
        vec2 q=xz+g0.rg*14.0; vec3 o=olaG(q,vec2(1.0,0.35),17.0,0.10,t)+olaG(q,vec2(0.6,1.0),9.3,0.05,t*1.05);
        float calma=smoothstep(0.0,1.6,prof); vec2 riz=(a1.rg-0.5)*0.62+(a2.gr-0.5)*0.42*cerca; vec3 nW=normalize(vec3(-(o.xy+riz)*mix(0.35,1.0,calma),1.0).xzy);
        float h1=1.0-exp(-prof*0.85), h2=smoothstep(1.6,6.5,prof+g0.b*1.2); vec3 c=mix(uOrilla,uLaguna,h1); c=mix(c,uHondo,h2); c*=0.86+0.28*g0.b;
        // Espuma: el filo del agua y dos rompientes que avanzan hacia la orilla.
        float ruido=a1.b, fino=a2.a, filo=smoothstep(0.13,0.03,prof+ruido*0.05-0.02), ola=fract(prof*1.15+t*0.16+g0.b*3.0), romp=smoothstep(0.80,0.98,ola)*smoothstep(1.0,0.985,ola)*smoothstep(1.35,0.25,prof)*smoothstep(0.42,0.66,ruido+(fino-0.5)*0.5);
        float esp=clamp(filo*smoothstep(0.3,0.62,fino*0.5+ruido*0.5)+romp*0.9,0.0,1.0)*(0.35+0.65*cerca);
        diffuseColor.rgb=mix(c,vec3(0.92,0.96,0.96),esp); diffuseColor.a=max(mix(0.10,0.96,1.0-exp(-prof*0.95))*smoothstep(0.0,0.05,prof),esp*0.92);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.07,0.22,1.0-cerca),0.8,esp);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize((viewMatrix*vec4(nW,0.0)).xyz); vec3 nonPerturbedNormal=normal;');
    },
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5600, 5600, 1, 1).rotateX(-Math.PI / 2), mat); m.position.y = nivel; m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1;
  return { grupo: m, liberar() { olas.dispose(); mat.dispose(); m.geometry.dispose(); } };
}
