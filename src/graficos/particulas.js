// Partículas sin coste por fotograma: cada una guarda su nacimiento y la GPU calcula la trayectoria.
import * as THREE from 'three';
import { COMUN, U } from './comun.js';

const TRAYECTO = /* glsl */ `
attribute vec4 aPos, aVel, aTam, aCol; uniform float uGrav, uRoce, uAire;
varying vec2 vUv; varying vec4 vCol; varying vec3 vMundo; varying float vT; varying vec4 vRot; varying float vTipo;
vec3 donde(float t){ float k=uRoce; float e=(1.0-exp(-k*t))/k; return aPos.xyz+aVel.xyz*e+vec3(0.6,0.0,0.25)*uAire*t-vec3(0.0,uGrav*(t-e)/k,0.0); }
`;

class Sistema {
  constructor(max, mat) {
    this.max = max; this.i = 0; this.desde = Infinity; this.hasta = -1;
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    this.a = ['aPos', 'aVel', 'aTam', 'aCol'].map((n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; });
    for (let i = 0; i < max; i++) this.a[0].array[i * 4 + 3] = -1e4;
    g.instanceCount = max; this.malla = new THREE.Mesh(g, mat); this.malla.frustumCulled = false;
  }
  nueva(x, y, z, nace, vx, vy, vz, vida, t0, t1, giro, tipo, r, g, b, a) {
    const i = this.i, o = i * 4, [p, v, t, c] = this.a.map((q) => q.array);
    p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = nace; v[o] = vx; v[o + 1] = vy; v[o + 2] = vz; v[o + 3] = vida; t[o] = t0; t[o + 1] = t1; t[o + 2] = giro; t[o + 3] = tipo; c[o] = r; c[o + 1] = g; c[o + 2] = b; c[o + 3] = a;
    this.nuevas = (this.nuevas ?? 0) + 1; this.i = (i + 1) % this.max;
  }
  subir() {
    const n = Math.min(this.nuevas ?? 0, this.max); if (!n) return; this.nuevas = 0;
    const ini = (this.i - n + this.max) % this.max;
    for (const b of this.a) { b.clearUpdateRanges(); if (ini + n <= this.max) b.addUpdateRange(ini * 4, n * 4); else { b.addUpdateRange(ini * 4, (this.max - ini) * 4); b.addUpdateRange(0, (ini + n - this.max) * 4); } b.needsUpdate = true; }
  }
}

export class Particulas {
  constructor(atlas, tema, cantidad = 1) {
    const base = { uGrav: { value: 9.81 }, uRoce: { value: 0.35 }, uAire: { value: 0 }, uAmb: { value: new THREE.Color(...tema.medio).multiplyScalar(0.75) } };
    // Terrones: opacos, con normal y brillo húmedo, estirados según su velocidad.
    this.mTerron = new THREE.ShaderMaterial({
      uniforms: { ...U, ...base, tA: { value: atlas.terrones } }, side: THREE.DoubleSide,
      vertexShader: `uniform float uTiempo; ${TRAYECTO} void main(){ float t=uTiempo-aPos.w; vT=t/aVel.w; if(t<0.0||vT>1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
        vec3 p=donde(t), q=donde(t+0.012); vec4 v=viewMatrix*vec4(p,1.0), w=viewMatrix*vec4(q,1.0); vec2 d=w.xy-v.xy; float l=length(d); vec2 u=l>1e-4?d/l:vec2(0.0,1.0); float est=clamp(l/0.012*0.013/max(aTam.x,0.02),0.0,2.2);
        float an=aTam.z*t+aPos.x*7.0; vec2 c=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xy; float s=mix(aTam.x,aTam.y,vT)*smoothstep(0.8,3.6,-v.z); vec2 e=c*s; e+=u*dot(e,u)*est; v.xy+=e; v.z+=0.02; vRot=vec4(cos(an),sin(an),0.0,0.0);
        float k=floor(aTam.w); vUv=(vec2(mod(k,4.0),floor(k/4.0))+position.xy*0.48+0.5)/4.0; vCol=aCol; vMundo=p; vTipo=0.0; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `${COMUN} uniform sampler2D tA; uniform vec3 uAmb; varying vec2 vUv; varying vec4 vCol,vRot; varying vec3 vMundo; varying float vT,vTipo;
        void main(){ vec4 a=texture2D(tA,vUv); if(a.b<0.45) discard; vec2 n=a.xy*2.0-1.0; n=mat2(vRot.x,vRot.y,-vRot.y,vRot.x)*n; vec3 N=normalize((vec4(n,sqrt(max(0.05,1.0-dot(n,n))),0.0)*viewMatrix).xyz);
          vec3 V=normalize(cameraPosition-vMundo), H=normalize(V+uSol); vec4 L=luzMundo(vMundo.xz); float s=sombraSol(vMundo,L), nl=max(dot(N,uSol),0.0);
          vec3 c=vCol.rgb*(uSolColor*(nl*0.85+0.12)*s*0.21+mix(uAmb*(0.6+0.4*N.y),textureLod(tBruma,N,0.0).rgb*0.45,0.35)); c+=uSolColor*s*pow(max(dot(N,H),0.0),70.0)*0.10*vCol.a*(0.3+vCol.rgb*4.0); c+=textureLod(tBruma,reflect(-V,N),0.0).rgb*(0.015+0.07*pow(1.0-max(dot(N,V),0.0),4.0))*vCol.a;
          gl_FragColor=vec4(niebla(c,vMundo),1.0); }`,
    });
    this.mTerron.uniforms.uGrav = { value: 9.81 }; this.mTerron.uniforms.uRoce = { value: 0.35 };
    // Nubes: polvo, rociada, humo y fuego, con dispersión hacia el sol y contacto suave con el suelo.
    this.mNube = new THREE.ShaderMaterial({
      uniforms: { ...U, ...base, tA: { value: atlas.nubes }, uGrav: { value: 0.6 }, uRoce: { value: 1.7 }, uAire: { value: 1 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `uniform float uTiempo; ${TRAYECTO} void main(){ float t=uTiempo-aPos.w; vT=t/aVel.w; if(t<0.0||vT>1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
        vTipo=floor(aTam.w/16.0); vec3 p=donde(t); if(vTipo>0.5) p.y+=t*(vTipo<1.5?1.6:2.6); float s=mix(aTam.x,aTam.y,sqrt(vT)); vec4 v=viewMatrix*vec4(p,1.0); float an=aTam.z*t+aPos.x*3.0+aPos.z; vRot=vec4(cos(an),sin(an),0.0,0.0);
        v.xy+=mat2(vRot.x,vRot.y,-vRot.y,vRot.x)*position.xy*s; float k=mod(aTam.w,16.0); vUv=(vec2(mod(k,4.0),floor(k/4.0))+position.xy*0.49+0.5)/4.0; vCol=aCol; vMundo=(inverse(viewMatrix)*v).xyz; vCol.a*=smoothstep(1.2,8.5,-v.z); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `${COMUN} uniform sampler2D tA; uniform vec3 uAmb; varying vec2 vUv; varying vec4 vCol,vRot; varying vec3 vMundo; varying float vT,vTipo;
        void main(){ vec4 a=texture2D(tA,vUv); vec4 L=luzMundo(vMundo.xz); float al=a.r*vCol.a*smoothstep(0.0,0.08,vT)*(1.0-smoothstep(0.35,1.0,vT))*smoothstep(-0.05,0.7,vMundo.y-L.g); if(al<0.004) discard;
          vec3 sv=(viewMatrix*vec4(uSol,0.0)).xyz; sv.xy=mat2(vRot.x,-vRot.y,vRot.y,vRot.x)*sv.xy; float lx=sv.x>0.0?a.g:1.25-a.g, ly=sv.y>0.0?a.b:1.25-a.b; float luz=mix(0.75,(lx*abs(sv.x)+ly*abs(sv.y))/(abs(sv.x)+abs(sv.y)+0.001),0.85);
          vec3 V=normalize(vMundo-cameraPosition); float d=max(dot(V,uSol),0.0), s=sombraSol(vMundo,L); vec3 c;
          if(vTipo<1.5){ c=vCol.rgb*(uSolColor*s*(luz*0.26+0.2*pow(d,5.0)*(1.0-a.r*0.5))+uAmb*0.85); c=niebla(c,vMundo); gl_FragColor=vec4(c*al,al); }
          else { float q=a.r*(1.0-vT); vec3 f=mix(vec3(1.4,0.12,0.01),vec3(7.0,2.3,0.4),smoothstep(0.1,0.65,q)); f=mix(f,vec3(12.0,7.5,2.8),smoothstep(0.55,0.95,q)); gl_FragColor=vec4(f*al*1.3*vCol.rgb,al*0.55); } }`,
    });
    this.terrones = new Sistema(Math.round(7000 * cantidad), this.mTerron); this.nubes = new Sistema(Math.round(1100 * cantidad), this.mNube);
    this.terrones.malla.renderOrder = 0; this.nubes.malla.renderOrder = 5; this.cantidad = cantidad;
    this.grupo = new THREE.Group(); this.grupo.add(this.terrones.malla, this.nubes.malla);
  }

  terron(p, v, vida, tam, color, brillo = 0.6) { this.terrones.nueva(p[0], p[1], p[2], U.uTiempo.value, v[0], v[1], v[2], vida, tam, tam * 0.85, (Math.random() - 0.5) * 16, (Math.random() * 16) | 0, color[0], color[1], color[2], brillo); }
  /** tipo: 0 polvo o rociada, 1 humo que sube, 2 fuego */
  nube(p, v, vida, t0, t1, color, alfa, tipo = 0) { this.nubes.nueva(p[0], p[1], p[2], U.uTiempo.value, v[0], v[1], v[2], vida, t0, t1, (Math.random() - 0.5) * 0.9, tipo * 16 + ((Math.random() * 16) | 0), color[0], color[1], color[2], alfa); }
  subir() { this.terrones.subir(); this.nubes.subir(); }
  /** Color de la luz ambiente que reciben polvo y barro. */
  ambiente(c) { for (const m of [this.mTerron, this.mNube]) m.uniforms.uAmb.value.setRGB(...c).multiplyScalar(0.75); }
  liberar() { for (const s of [this.terrones, this.nubes]) s.geo.dispose(); this.mTerron.dispose(); this.mNube.dispose(); }
}
