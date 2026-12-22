// Agua de los vados: turbia, con ondas, reflejo del cielo y orilla según la profundidad real.
import * as THREE from 'three';
import { adaptar, RUIDO } from './comun.js';
import { ALTURA_GLSL } from './terreno.js';

export function crearAgua(aguas, tema) {
  const grupo = new THREE.Group(), v = (c) => ({ value: new THREE.Vector3(...c) });
  const mat = adaptar(new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.06, metalness: 0, depthWrite: false }), {
    clave: 'agua', uniformes: { uBarroC: v(tema.barro) },
    fragmento: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${ALTURA_GLSL}\n${RUIDO}\nuniform vec3 uBarroC;`)
      .replace('#include <map_fragment>', `
        vec2 xz=vMundo.xz; float prof=vMundo.y-alturaT(xz); if(prof<0.004) discard; float t=uTiempo;
        float a=fbm2(xz*1.7+vec2(t*0.35,t*0.2)), b=fbm2(xz*1.7+vec2(0.12,0.0)+vec2(t*0.35,t*0.2)), c=fbm2(xz*1.7+vec2(0.0,0.12)+vec2(t*0.35,t*0.2)); vec3 nW=normalize(vec3(a-b,0.55,a-c));
        diffuseColor.rgb=uBarroC*mix(0.95,0.5,smoothstep(0.0,0.6,prof)); float esp=smoothstep(0.09,0.02,prof)*smoothstep(0.35,0.6,fbm2(xz*5.0+t*0.3)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.5,0.42,0.34),esp*0.5); diffuseColor.a=smoothstep(0.0,0.22,prof)*0.93;`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize((viewMatrix*vec4(nW,0.0)).xyz); vec3 nonPerturbedNormal=normal;'); },
  });
  for (const w of aguas) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w.ancho, w.largo).rotateX(-Math.PI / 2), mat); m.position.set(w.x, w.y, w.z); m.rotation.y = Math.atan2(w.tx, w.tz); m.receiveShadow = true; m.renderOrder = 1; grupo.add(m); }
  return { grupo, liberar() { mat.dispose(); grupo.children.forEach((m) => m.geometry.dispose()); } };
}
