// Lluvia: gotas en el aire, salpicaduras en el suelo y relámpagos. Todo lo mueve la GPU alrededor de la cámara.
import * as THREE from 'three';
import { COMUN, RUIDO, U } from './comun.js';
import { ALTURA_GLSL } from './terreno.js';

export class Lluvia {
  constructor(cantidad = 1) {
    const quad = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3), malla = (n, mat) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', quad); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = n; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6; return m; };
    this.u = { uCam: { value: new THREE.Vector3() }, uVelCam: { value: new THREE.Vector3() }, uLuz: { value: new THREE.Color(0.6, 0.65, 0.7) } };
    const tapa = 'uniform sampler2D tDistancia; uniform vec2 uPantalla; void tapar(){ if(1.0/gl_FragCoord.w>texture2D(tDistancia,gl_FragCoord.xy/uPantalla).b+0.05) discard; }', base = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...U, ...this.u } };
    this.gotas = malla(Math.round(5200 * cantidad), new THREE.ShaderMaterial({
      ...base,
      vertexShader: `uniform float uTiempo; uniform vec3 uCam, uVelCam; ${RUIDO} varying vec2 vU; varying float vA; varying vec3 vMundo;
        void main(){ vec3 h=azar3(ivec3(gl_InstanceID,3,1)), caja=vec3(46.0,26.0,46.0), cae=vec3(3.2,-24.0-h.z*7.0,1.8);
          vec3 p=h*caja+cae*uTiempo; p=mod(p-uCam+caja*0.5,caja)-caja*0.5; float d=length(p); p+=uCam;
          vec3 rel=cae-uVelCam*0.8, u=normalize(rel), lado=normalize(cross(u,normalize(p-uCam))); float largo=clamp(length(rel)*0.013,0.25,0.95);
          vec3 q=p+u*position.y*largo+lado*position.x*(0.0055+d*0.0009); vU=position.xy; vMundo=q; vA=smoothstep(0.7,2.6,d)*(1.0-smoothstep(16.0,23.0,d))*(0.55+0.45*h.x); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.0); }`,
      fragmentShader: `${COMUN} uniform vec3 uLuz; varying vec2 vU; varying float vA; varying vec3 vMundo; ${tapa} void main(){ tapar(); float a=(1.0-vU.x*vU.x)*(1.0-vU.y*vU.y)*vA*0.62; gl_FragColor=vec4(niebla(uLuz*1.25,vMundo)*a,a*0.7); }`,
    }));
    this.saltos = malla(Math.round(1500 * cantidad), new THREE.ShaderMaterial({
      ...base,
      vertexShader: `uniform float uTiempo; uniform vec3 uCam; ${ALTURA_GLSL} ${RUIDO} varying vec2 vU; varying float vT; varying vec3 vMundo;
        void main(){ float dur=0.32, f=azar3(ivec3(gl_InstanceID,9,2)).x, t=uTiempo/dur+f, n=floor(t); vT=t-n; vec3 h=azar3(ivec3(gl_InstanceID,int(n),7)); vec2 c=(h.xy-0.5)*26.0+uCam.xz; vec3 p=vec3(c.x,alturaT(c)+0.03,c.y);
          vec3 v=normalize(uCam-p), der=normalize(cross(vec3(0.0,1.0,0.0),v)); float s=(0.022+0.04*h.z)*(0.5+vT); p+=der*position.x*s*1.25+vec3(0.0,1.0,0.0)*(position.y+0.8)*s; vU=position.xy; vMundo=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: `${COMUN} uniform vec3 uLuz; varying vec2 vU; varying float vT; varying vec3 vMundo; ${tapa} void main(){ tapar(); float r=length(vec2(vU.x,(vU.y+0.8)*0.9)), a=smoothstep(0.32,0.0,abs(r-0.35-vT*0.55))*(1.0-vT)*step(-0.8,vU.y)*0.2; gl_FragColor=vec4(niebla(uLuz*1.4,vMundo)*a,a*0.7); }`,
    }));
    this.grupo = new THREE.Group(); this.grupo.add(this.gotas, this.saltos); this.rayo = 0; this.proximo = 6 + Math.random() * 10;
  }

  /** Devuelve la intensidad del relámpago; `trueno(segundos)` avisa de cuándo suena. */
  actualizar(dt, camara, velocidad, trueno, conRayos) {
    this.u.uCam.value.copy(camara.position); this.u.uVelCam.value.fromArray(velocidad);
    if (!conRayos) return 0; this.proximo -= dt; this.rayo = Math.max(0, this.rayo - dt * 3.4);
    if (this.proximo < 0) { this.rayo = 1; this.proximo = 9 + Math.random() * 16; trueno?.(0.5 + Math.random() * 2.2); }
    return this.rayo > 0.55 ? 1 : this.rayo > 0.4 ? 0.15 : this.rayo; // doble destello
  }
  liberar() { for (const m of [this.gotas, this.saltos]) { m.geometry.dispose(); m.material.dispose(); } }
}
