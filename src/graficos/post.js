// Postproceso propio: desenfoque de movimiento, resplandor, rayos de sol, barro en la lente y revelado final.
import * as THREE from 'three';
import { Pasada, RUIDO } from './comun.js';

const hdr = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

export class Post {
  constructor(renderer, { muestras = 4, movimiento = true, rayos = true, contacto = true, atlas } = {}) {
    this.conContacto = contacto;
    this.r = renderer; this.muestras = muestras; this.conMovimiento = movimiento; this.conRayos = rayos;
    this.escala = 1; this.w = this.h = 0; this.anterior = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.vp = new THREE.Matrix4();
    const T = (n) => ({ [n]: { value: null } });
    this.pMov = new Pasada(`uniform sampler2D tC, tD; uniform mat4 uInv, uAnt; uniform float uF, uSem;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
      void main(){ vec4 c=texture(tC,vUv); float d=texture(tD,vUv).r; vec4 w=uInv*vec4(vec3(vUv,d)*2.0-1.0,1.0); vec4 q=uAnt*w; vec2 v=(vUv-(q.xy/q.w*0.5+0.5))*uF; v*=c.a; float l=length(v); if(l>0.016) v*=0.016/l;
        if(l<0.0008){ sal=c; return; } vec3 s=c.rgb; float n=1.0, j=ign(gl_FragCoord.xy+uSem); for(int i=0;i<8;i++){ vec4 k=texture(tC,vUv+v*((float(i)+j)/8.0-0.5)); float p=k.a; s+=min(k.rgb,vec3(30.0))*p; n+=p; } sal=vec4(s/n,c.a); }`, { ...T('tC'), ...T('tD'), uInv: { value: this.inv }, uAnt: { value: this.anterior }, uF: { value: 0.6 }, uSem: { value: 0 } });
    this.pBaja = new Pasada(`uniform sampler2D tC; uniform float uIni; void main(){ vec2 e=1.0/vec2(textureSize(tC,0)); vec3 s=vec3(0.0); float n=0.0;
      for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 c=texture(tC,vUv+vec2(i,j)*e*1.5).rgb; float w=(2.0-abs(float(i)))*(2.0-abs(float(j))); if(uIni>0.5){ c=min(c,vec3(40.0)); w/=1.0+max(c.r,max(c.g,c.b)); } s+=c*w; n+=w; } s/=n; if(uIni>0.5){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(0.85,2.4,l)*0.92+0.08; } sal=vec4(s,1.0); }`, { ...T('tC'), uIni: { value: 0 } });
    this.pSube = new Pasada(`uniform sampler2D tC, tG; void main(){ vec2 e=1.0/vec2(textureSize(tC,0)); vec3 s=vec3(0.0); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) s+=texture(tC,vUv+vec2(i,j)*e).rgb*(2.0-abs(float(i)))*(2.0-abs(float(j))); sal=vec4(s/16.0*0.72+texture(tG,vUv).rgb,1.0); }`, { ...T('tC'), ...T('tG') });
    this.pRayos = new Pasada(`uniform sampler2D tC, tD; uniform vec2 uS; void main(){ vec2 d=(uS-vUv)/44.0*0.85, u=vUv; vec3 s=vec3(0.0); float w=1.0; for(int i=0;i<44;i++){ float c=step(0.99999,texture(tD,u).r); s+=min(texture(tC,u).rgb,vec3(6.0))*c*w*smoothstep(0.75,0.0,length(u-uS)); w*=0.965; u+=d; } sal=vec4(s/44.0,1.0); }`, { ...T('tC'), ...T('tD'), uS: { value: new THREE.Vector2() } });
    // Sombra de contacto a media resolución, a partir de la profundidad: asienta coches, piedras y plantas en el suelo.
    this.pAO = new Pasada(`uniform sampler2D tD; uniform mat4 uInvP; uniform vec2 uP; uniform float uSem;
      vec3 pos(vec2 u){ vec4 p=uInvP*vec4(vec3(u,texture(tD,u).r)*2.0-1.0,1.0); return p.xyz/p.w; }
      void main(){ vec2 e=1.0/vec2(textureSize(tD,0)); vec3 p=pos(vUv); if(-p.z>90.0){ sal=vec4(1.0); return; }
        vec3 dx=pos(vUv+vec2(e.x*2.0,0.0))-p, dX=p-pos(vUv-vec2(e.x*2.0,0.0)), dy=pos(vUv+vec2(0.0,e.y*2.0))-p, dY=p-pos(vUv-vec2(0.0,e.y*2.0)); vec3 n=normalize(cross(abs(dx.z)<abs(dX.z)?dx:dX,abs(dy.z)<abs(dY.z)?dy:dY));
        float R=0.75, a0=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))), s=0.0; vec2 esc=min(vec2(R)*uP*0.5/-p.z,vec2(0.12));
        for(int i=0;i<10;i++){ float k=(float(i)+0.5)/10.0, a=a0+float(i)*2.39996; vec3 v=pos(vUv+vec2(cos(a),sin(a))*esc*sqrt(k))-p; float d2=dot(v,v); s+=max(0.0,dot(v,n)-0.03-0.0012*-p.z)/(d2+0.02)*max(0.0,1.0-d2/(R*R*1.6))*R; }
        float o=clamp(1.0-s*0.2,0.0,1.0); sal=vec4(mix(o,1.0,smoothstep(45.0,90.0,-p.z)),0.0,0.0,1.0); }`, { ...T('tD'), uInvP: { value: new THREE.Matrix4() }, uP: { value: new THREE.Vector2() }, uSem: { value: 0 } });
    this.pLima = new Pasada(`uniform sampler2D tC, tD; uniform vec2 uDir; float z(vec2 u){ return 1.0/(1.0001-texture(tD,u).r); }
      void main(){ vec2 e=uDir/vec2(textureSize(tC,0)); float c=z(vUv), s=0.0, w=0.0; for(int i=-3;i<=3;i++){ vec2 u=vUv+e*float(i); float k=exp(-float(i*i)*0.14)*max(0.0,1.0-abs(z(u)-c)/c*9.0); s+=texture(tC,u).r*k; w+=k; } sal=vec4(s/max(w,1e-3),0.0,0.0,1.0); }`, { ...T('tC'), ...T('tD'), uDir: { value: new THREE.Vector2() } });
    // Lente: acumula salpicaduras que resbalan y se secan. R cantidad, G agua.
    this.pLente = new Pasada(`uniform sampler2D tC; uniform float uDt, uLava, uT; ${RUIDO} void main(){ vec2 u=vUv; vec4 c0=texture(tC,u); float corre=uDt*(0.02+0.07*vr2(vec2(u.x*46.0,3.0)))*smoothstep(0.3,0.85,c0.r); vec4 c=texture(tC,u+vec2((vr2(vec2(u.x*20.0,u.y*9.0+uT*0.1))-0.5)*corre*0.7,corre)); c.r-=uDt*(0.15+uLava*1.6*(0.4+vr2(u*22.0+uT))); c.g-=uDt*0.45; sal=max(c,0.0); }`, { ...T('tC'), uDt: { value: 0 }, uLava: { value: 0 }, uT: { value: 0 } });
    this.lentes = [0, 1].map(() => new THREE.WebGLRenderTarget(640, 360, { depthBuffer: false })); this.manchas = [];
    const gm = (this.gMancha = new THREE.InstancedBufferGeometry()); gm.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); gm.setIndex([0, 1, 2, 2, 1, 3]);
    this.aM = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4); this.aN = new THREE.InstancedBufferAttribute(new Float32Array(48 * 2), 2); gm.setAttribute('aM', this.aM); gm.setAttribute('aN', this.aN);
    this.mMancha = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { tA: { value: atlas.terrones } },
      vertexShader: 'attribute vec4 aM; attribute vec2 aN; varying vec2 vUv; varying float vA,vK; void main(){ float c=cos(aN.x*37.0),s=sin(aN.x*37.0); vec2 p=mat2(c,s,-s,c)*position.xy*aM.z; p.x*=0.5625; gl_Position=vec4(aM.xy+p,0.0,1.0); float k=floor(aN.x); vUv=(vec2(mod(k,4.0),floor(k/4.0))+position.xy*0.49+0.5)/4.0; vA=aM.w; vK=aN.y; }',
      fragmentShader: 'uniform sampler2D tA; varying vec2 vUv; varying float vA,vK; void main(){ vec4 a=texture2D(tA,vUv); float m=a.b*(0.45+0.55*a.a)*vA; gl_FragColor=vec4(m*(1.0-vK),m*vK,0.0,1.0); }' });
    this.eMancha = new THREE.Scene(); const mm = new THREE.Mesh(gm, this.mMancha); mm.frustumCulled = false; this.eMancha.add(mm); this.cam = new THREE.Camera();
    this.pFin = new Pasada(`uniform sampler2D tC, tB, tR, tL, tO; uniform float uNit, uAO, uExp, uCon, uSat, uVel, uGolpe, uT, uVin, uFunde, uFrio, uRay; uniform vec3 uGrado, uBarroC, uSolC; uniform vec2 uRes;
      vec3 agx(vec3 v){ const mat3 m=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104); v=m*max(v,1e-6); v=clamp((log2(v)+12.47393)/16.5,0.0,1.0); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+0.4298*x2+0.1191*v-0.00232; return v; }
      vec3 agxInv(vec3 v){ const mat3 m=mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116); return m*v; }
      float az(vec2 p){ uvec2 q=uvec2(p); q=q*1664525u+1013904223u; q.x+=q.y*1664525u; q.y+=q.x*1664525u; q^=q>>16u; q.x+=q.y*1664525u; return float(q.x)*(1.0/4294967295.0); }
      void main(){ vec2 u=vUv, c=u-0.5; float r2=dot(c,c);
        vec2 e=vec2(1.0/640.0,1.0/360.0)*1.5; vec4 L=texture(tL,u); vec2 g=vec2(texture(tL,u+vec2(e.x,0)).r-texture(tL,u-vec2(e.x,0)).r,texture(tL,u+vec2(0,e.y)).r-texture(tL,u-vec2(0,e.y)).r); vec2 gw=vec2(texture(tL,u+vec2(e.x,0)).g-texture(tL,u-vec2(e.x,0)).g,texture(tL,u+vec2(0,e.y)).g-texture(tL,u-vec2(0,e.y)).g);
        u-=(g*0.012+gw*0.05)*(1.0-smoothstep(0.5,0.9,L.r));
        float ca=(0.0005+0.0016*uVel+uGolpe*0.006)*r2*4.0; vec3 col;
        if(uVel>0.02){ col=vec3(0.0); float j=az(gl_FragCoord.xy+floor(uT*60.0)*13.0), a=uVel*0.013*smoothstep(0.12,0.5,r2); for(int i=0;i<6;i++){ float k=(float(i)+j)/6.0; vec2 q=u-c*a*k; col+=vec3(texture(tC,q-c*ca).r,texture(tC,q).g,texture(tC,q+c*ca).b); } col/=6.0; }
        else col=vec3(texture(tC,u-c*ca).r,texture(tC,u).g,texture(tC,u+c*ca).b);
        // Nitidez: realza el detalle sin pasarse de lo que hay alrededor, para que no salgan halos.
        { vec2 px=1.0/uRes; vec3 n0=texture(tC,u+vec2(px.x,0.0)).rgb, n1=texture(tC,u-vec2(px.x,0.0)).rgb, n2=texture(tC,u+vec2(0.0,px.y)).rgb, n3=texture(tC,u-vec2(0.0,px.y)).rgb; vec3 lo=min(min(n0,n1),min(n2,n3)), hi=max(max(n0,n1),max(n2,n3)); col=clamp(col+(col-(n0+n1+n2+n3)*0.25)*uNit,min(lo,col)*0.8,max(hi,col)*1.12); }
        if(uAO>0.0) col*=mix(1.0,texture(tO,u).r,uAO);
        col+=texture(tB,u).rgb*0.16; col+=texture(tR,u).rgb*uRay;
        float Ls=0.0; for(int i=0;i<8;i++){ float an=float(i)*0.785; Ls+=texture(tL,vUv+vec2(cos(an)*0.5625,sin(an))*0.013).r; } Ls=mix(L.r,Ls/8.0,0.85); float m=smoothstep(0.06,0.55,Ls)*0.9; vec3 n=normalize(vec3(-g*2.0,1.0)); float lz=max(dot(n,normalize(vec3(0.25,0.7,0.55))),0.0); vec3 fondo=textureLod(tB,vUv,0.0).rgb; vec3 bc=uBarroC*(0.35+0.85*lz)*(0.5+0.4*uSolC)+fondo*0.09; col=mix(col,bc,m*(0.62+0.34*smoothstep(0.35,0.9,Ls))); col+=vec3(0.35)*max(0.0,dot(gw,vec2(0.6,0.8)))*(1.0-m);
        col*=1.0-uVin*smoothstep(0.12,0.62,r2)*0.62; col*=uExp;
        col=agx(col); float l=dot(col,vec3(0.2126,0.7152,0.0722)); col=pow(max(col*uGrado,0.0),vec3(1.16*uCon)); col=l+(col-l)*1.28*uSat; col=agxInv(col); 
        float gr=dot(clamp(col,0.0,1.0),vec3(0.3,0.6,0.1)); col=mix(col,vec3(gr)*vec3(0.92,0.98,1.06),uFrio);
        col+=(az(gl_FragCoord.xy+floor(uT*24.0)*7.0)-0.5)*0.022; sal=vec4(clamp(col,0.0,1.0)*uFunde,1.0); }`,
    { ...T('tC'), ...T('tB'), ...T('tR'), ...T('tL'), ...T('tO'), uNit: { value: 0.55 }, uAO: { value: 0 }, uExp: { value: 1 }, uCon: { value: 1 }, uSat: { value: 1 }, uVel: { value: 0 }, uGolpe: { value: 0 }, uT: { value: 0 }, uVin: { value: 1 }, uFunde: { value: 1 }, uFrio: { value: 0 }, uRay: { value: 0.35 }, uGrado: { value: new THREE.Vector3(1, 1, 1) }, uBarroC: { value: new THREE.Vector3(0.1, 0.05, 0.03) }, uSolC: { value: new THREE.Vector3(1, 1, 1) }, uRes: { value: new THREE.Vector2() } });
    this.limpiarLente();
  }

  tema(t) { const u = this.pFin.u; u.uExp.value = t.exposicion; u.uCon.value = t.contraste; u.uSat.value = t.saturacion; u.uGrado.value.set(...t.grado); u.uBarroC.value.set(...t.barro); u.uSolC.value.set(...t.sol).multiplyScalar(Math.min(1.4, t.solFuerza / 4)); }

  tamano(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.#soltar();
    this.escena = hdr(w, h, { samples: this.muestras, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.mov = hdr(w, h); this.cadena = []; let a = w, b = h;
    for (let i = 0; i < 6 && b > 12; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.cadena.push([hdr(a, b), hdr(a, b)]); }
    const mitad = () => new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { depthBuffer: false, format: THREE.RedFormat }); this.ao = [mitad(), mitad()];
    this.rayosRT = hdr(Math.max(2, w >> 2), Math.max(2, h >> 2)); this.pFin.u.uRes.value.set(w, h);
  }
  #soltar() { if (!this.escena) return; this.escena.depthTexture.dispose(); this.escena.dispose(); this.mov.dispose(); this.rayosRT.dispose(); this.ao.forEach((t) => t.dispose()); this.cadena.flat().forEach((t) => t.dispose()); }

  liberar() { this.#soltar(); this.lentes.forEach((t) => t.dispose()); this.gMancha.dispose(); this.mMancha.dispose(); for (const p of [this.pMov, this.pBaja, this.pSube, this.pRayos, this.pLente, this.pFin, this.pAO, this.pLima]) p.liberar(); }

  /** Mancha en la lente: posición en pantalla (-1..1), tamaño y si es agua. */
  mancha(x, y, t, a = 1, agua = 0) { if (this.manchas.length < 48) this.manchas.push([x, y, t, a, agua ? Math.random() * 4 : 4 + Math.random() * 12, agua]); }
  limpiarLente() { for (const t of this.lentes) { this.r.setRenderTarget(t); this.r.clear(); } this.r.setRenderTarget(null); }

  dibujar(escena, camara, dt, { velocidad = 0, golpe = 0, tiempo = 0, sol, lavar = 0 } = {}) {
    const r = this.r, f = this.pFin.u;
    r.setRenderTarget(this.escena); r.clear(); r.render(escena, camara);
    this.vp.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse);
    let img = this.escena.texture; f.uAO.value = 0;
    if (this.conContacto) {
      const D = this.escena.depthTexture, u = this.pAO.u, [A, B] = this.ao; u.tD.value = this.pLima.u.tD.value = D; u.uInvP.value.copy(camara.projectionMatrixInverse); u.uP.value.set(camara.projectionMatrix.elements[0], camara.projectionMatrix.elements[5]); this.pAO.dibujar(r, A);
      const l = this.pLima.u; l.tC.value = A.texture; l.uDir.value.set(1, 0); this.pLima.dibujar(r, B); l.tC.value = B.texture; l.uDir.value.set(0, 1); this.pLima.dibujar(r, A); f.tO.value = A.texture; f.uAO.value = 0.85;
    }
    if (this.conMovimiento && dt > 0) { this.inv.copy(this.vp).invert(); const u = this.pMov.u; u.tC.value = img; u.tD.value = this.escena.depthTexture; u.uF.value = Math.min(1, 0.0042 / dt); u.uSem.value = (tiempo * 60) % 64; this.pMov.dibujar(r, this.mov); img = this.mov.texture; }
    this.anterior.copy(this.vp);
    let src = img; this.cadena.forEach(([a], i) => { this.pBaja.u.tC.value = src; this.pBaja.u.uIni.value = i ? 0 : 1; this.pBaja.dibujar(r, a); src = a.texture; });
    for (let i = this.cadena.length - 2; i >= 0; i--) { this.pSube.u.tC.value = src; this.pSube.u.tG.value = this.cadena[i][0].texture; this.pSube.dibujar(r, this.cadena[i][1]); src = this.cadena[i][1].texture; }
    f.tB.value = src; let ray = 0;
    if (this.conRayos && sol) { const p = this.tmp ??= new THREE.Vector3(); p.copy(camara.position).addScaledVector(sol, 1000).project(camara); const de = camara.getWorldDirection(this.tmp2 ??= new THREE.Vector3()).dot(sol); if (de > 0.15) { this.pRayos.u.tC.value = img; this.pRayos.u.tD.value = this.escena.depthTexture; this.pRayos.u.uS.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); this.pRayos.dibujar(r, this.rayosRT); ray = 0.5 * Math.min(1, (de - 0.15) * 2); } }
    f.tR.value = this.rayosRT.texture; f.uRay.value = ray;
    const [A, B] = this.lentes; this.pLente.u.tC.value = A.texture; this.pLente.u.uDt.value = dt; this.pLente.u.uLava.value = lavar; this.pLente.u.uT.value = tiempo; this.pLente.dibujar(r, B);
    if (this.manchas.length) { this.manchas.forEach((m, i) => { this.aM.setXYZW(i, m[0], m[1], m[2], m[3]); this.aN.setXY(i, m[4], m[5]); }); this.aM.needsUpdate = this.aN.needsUpdate = true; this.gMancha.instanceCount = this.manchas.length; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(B); r.render(this.eMancha, this.cam); r.autoClear = ac; this.manchas.length = 0; }
    this.lentes.reverse(); f.tL.value = B.texture; f.tC.value = img; f.uVel.value = velocidad; f.uGolpe.value = golpe; f.uT.value = tiempo; this.pFin.dibujar(r, null);
  }
}
