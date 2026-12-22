// Mapa persistente de roderas de todo el circuito. Cada rueda dibuja su paso y se queda marcado toda la carrera.
import * as THREE from 'three';

export const MEDIO_HUELLA = 460;
const MAX = 512;

export class Huellas {
  constructor(renderer, tam = 8192) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(tam, tam, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.textura = this.rt.texture;
    const g = (this.geo = new THREE.BufferGeometry());
    this.pos = new Float32Array(MAX * 4 * 3); this.dat = new Float32Array(MAX * 4 * 4);
    const idx = []; for (let i = 0; i < MAX; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('dat', new THREE.BufferAttribute(this.dat, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 dat; varying vec4 vD; void main(){ vD=dat; gl_Position=vec4(position.xy/${MEDIO_HUELLA.toFixed(1)},0.0,1.0); }`,
      // dat: x lateral (-1..1), y recorrido en metros, z fuerza, w tipo (0 rodera, 1 salpicadura)
      fragmentShader: `varying vec4 vD; void main(){ float a=abs(vD.x), v, k;
        if(vD.w<0.5){ float dib=0.5+0.5*sin(vD.y*22.0+a*3.0); float dentro=smoothstep(0.72,0.6,a); v=mix(0.78,0.1+0.13*dib,dentro); k=smoothstep(1.0,0.86,a)*vD.z; }
        else { float r=length(vec2(vD.x,vD.y)); v=mix(0.86,0.3,smoothstep(0.55,0.1,r)); k=smoothstep(1.0,0.6,r)*vD.z; }
        gl_FragColor=vec4(vec3(v),k); }`,
    });
    this.malla = new THREE.Mesh(g, this.mat); this.malla.frustumCulled = false;
    this.escena = new THREE.Scene(); this.escena.add(this.malla); this.cam = new THREE.Camera(); this.n = 0;
    this.limpiar();
  }

  limpiar() {
    const c = new THREE.Color(), a = this.r.getClearAlpha(); this.r.getClearColor(c);
    this.r.setRenderTarget(this.rt); this.r.setClearColor(new THREE.Color().setRGB(0.502, 0.502, 0.502, THREE.LinearSRGBColorSpace), 1); this.r.clear(true, false, false);
    this.r.setRenderTarget(null); this.r.setClearColor(c, a);
  }

  #cuad(p, u0, u1, v0, v1, f, t) {
    if (this.n >= MAX) return;
    const o = this.n * 12, d = this.n * 16;
    for (let i = 0; i < 4; i++) { this.pos[o + i * 3] = p[i * 2]; this.pos[o + i * 3 + 1] = p[i * 2 + 1]; this.dat[d + i * 4] = i & 1 ? u1 : u0; this.dat[d + i * 4 + 1] = i & 2 ? v1 : v0; this.dat[d + i * 4 + 2] = f; this.dat[d + i * 4 + 3] = t; }
    this.n++;
  }

  /** Tramo de rodera entre dos posiciones de la misma rueda. */
  tramo(r, x, z, medio, fuerza, dt) {
    const h = r.huella;
    if (!h || Math.hypot(x - h.x, z - h.z) > 3) { r.huella = { x, z, lx: 0, lz: 0, s: 0, ok: false }; return; }
    const dx = x - h.x, dz = z - h.z, l = Math.hypot(dx, dz);
    if (l < 0.12) return;
    const w = medio * 1.45, lx = (dz / l) * w, lz = (-dx / l) * w;
    if (!h.ok) { h.lx = lx; h.lz = lz; h.ok = true; }
    const s = h.s + l;
    this.#cuad([h.x - h.lx, h.z - h.lz, h.x + h.lx, h.z + h.lz, x - lx, z - lz, x + lx, z + lz], -1, 1, h.s, s, fuerza, 0);
    h.x = x; h.z = z; h.lx = lx; h.lz = lz; h.s = s % 1000;
  }

  salpicadura(x, z, r, fuerza = 0.7) { this.#cuad([x - r, z - r, x + r, z - r, x - r, z + r, x + r, z + r], -1, 1, -1, 1, fuerza, 1); }

  dibujar() {
    if (!this.n) return;
    const g = this.geo; g.setDrawRange(0, this.n * 6); g.attributes.position.needsUpdate = true; g.attributes.dat.needsUpdate = true;
    const a = this.r.autoClear; this.r.autoClear = false; this.r.setRenderTarget(this.rt); this.r.render(this.escena, this.cam); this.r.setRenderTarget(null); this.r.autoClear = a; this.n = 0;
  }

  liberar() { this.rt.dispose(); this.geo.dispose(); this.mat.dispose(); }
}
