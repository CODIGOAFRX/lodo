// Posproceso propio: velocidad por píxel, oclusión y sombra de contacto, antialias temporal, desenfoque de movimiento,
// resplandor, exposición automática, rayos de sol, barro en la lente y revelado final.
import * as THREE from 'three';
import { Pasada, RUIDO, U } from './comun.js';

const hdr = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
const IGN = 'float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const BAILE = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
const PLAZAS = 12; // vehículos con velocidad propia

export class Post {
  constructor(renderer, { movimiento = true, rayos = true, contacto = true, reflejos = 0, atlas } = {}) {
    this.r = renderer; this.conMovimiento = movimiento; this.conRayos = this.hayRayos = rayos; this.conContacto = contacto; this.reflejos = reflejos;
    this.w = this.h = 0; this.n = 0; this.corte = true; this.anterior = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.proy = new THREE.Matrix4(); this.posA = new THREE.Vector3(); this.dirA = new THREE.Vector3(); this.dir = new THREE.Vector3();
    this.movs = Array.from({ length: PLAZAS }, () => new THREE.Matrix4()); this.centros = Array.from({ length: PLAZAS }, () => new THREE.Vector4());
    const T = (n) => ({ [n]: { value: null } }), V2 = () => ({ value: new THREE.Vector2() });
    // Velocidad: RG desplazamiento en pantalla, B distancia a la cámara, A parte del color que no es luz ambiente.
    this.pVel = new Pasada(`uniform sampler2D tC, tD; uniform mat4 uInv, uVP, uAnt, uMov[${PLAZAS}]; uniform vec4 uCen[${PLAZAS}];
      void main(){ ivec2 px=ivec2(gl_FragCoord.xy); float d=texelFetch(tD,px,0).r, a=texelFetch(tC,px,0).a; vec4 w=uInv*vec4(vec3(vUv,d)*2.0-1.0,1.0); vec3 P=w.xyz/w.w, Q=P; int id=int(a*0.5+0.001); float fr=clamp(a-2.0*float(id),0.0,1.0);
        if(id>0&&id<=${PLAZAS}){ vec4 c=uCen[id-1]; if(distance(P,c.xyz)<c.w) Q=(uMov[id-1]*vec4(P,1.0)).xyz; }
        vec4 a0=uVP*vec4(P,1.0), a1=uAnt*vec4(Q,1.0); vec2 v=a1.w>0.05?(a0.xy/a0.w-a1.xy/a1.w)*0.5:vec2(0.0); /* lo que estaba detrás de la cámara no tiene velocidad */ sal=vec4(clamp(v,-0.5,0.5),d>=1.0?1e4:a0.w,fr); }`, { ...T('tC'), ...T('tD'), uInv: { value: this.inv }, uVP: { value: this.vp }, uAnt: { value: this.anterior }, uMov: { value: this.movs }, uCen: { value: this.centros } });
    // A media resolución. R: oclusión por horizontes (GTAO). G: sombra de contacto, un rayo corto hacia el sol.
    this.pAO = new Pasada(`uniform sampler2D tV; uniform vec4 uP; uniform vec3 uSolV; uniform float uSem; ${IGN}
      vec3 pos(vec2 u){ float z=textureLod(tV,u,0.0).b; return vec3((u*2.0-1.0+uP.zw)*z/uP.xy,-z); }
      void main(){ vec2 e=1.0/vec2(textureSize(tV,0)); vec3 p=pos(vUv); float z=-p.z; if(z>140.0){ sal=vec4(1.0); return; }
        vec3 dx=pos(vUv+vec2(e.x,0.0))-p, dX=p-pos(vUv-vec2(e.x,0.0)), dy=pos(vUv+vec2(0.0,e.y))-p, dY=p-pos(vUv-vec2(0.0,e.y)); vec3 n=normalize(cross(abs(dx.z)<abs(dX.z)?dx:dX,abs(dy.z)<abs(dY.z)?dy:dY));
        float r1=ign(gl_FragCoord.xy+uSem*5.588238), r2=ign(gl_FragCoord.yx+uSem*3.17+19.0), oc=1.0;
        if(z<90.0){ const float R=1.7; vec3 V=normalize(-p); vec2 esc=min(vec2(R)*uP.xy*0.5/z,vec2(0.16)); float vis=0.0;
          for(int s=0;s<2;s++){ float f=(float(s)+r1)*1.5708; vec2 w=vec2(cos(f),sin(f)); vec3 D=vec3(w,0.0), O=D-dot(D,V)*V, ax=normalize(cross(O,V)), pn=n-ax*dot(n,ax); float l=length(pn), cn=clamp(dot(pn,V)/max(l,1e-4),-1.0,1.0), N=sign(dot(O,pn))*acos(cn), h[2]; h[0]=h[1]=-1.0;
            for(int k=0;k<2;k++) for(int j=0;j<4;j++){ float q=(float(j)+0.25+r2*0.75)/4.0; vec3 v=pos(vUv+w*esc*q*q*(k==0?1.0:-1.0))-p; float d2=dot(v,v), c=dot(v,V)*inversesqrt(max(d2,1e-5)); h[k]=max(h[k],mix(-1.0,c,clamp(1.0-d2/(R*R),0.0,1.0))); }
            float h0=N+max(-acos(h[1])-N,-1.5708), h1=N+min(acos(h[0])-N,1.5708), sn=sin(N); vis+=l*0.25*((cn+2.0*h0*sn-cos(2.0*h0-N))+(cn+2.0*h1*sn-cos(2.0*h1-N))); }
          oc=mix(clamp(vis*0.5,0.0,1.0),1.0,smoothstep(50.0,90.0,z)); }
        float so=1.0, nl=dot(n,uSolV); if(nl>0.02){ float L=0.55+z*0.032, ap=0.012+z*0.0016; vec3 o=p+n*ap*1.5;
          for(int i=0;i<10;i++){ float t=L*(float(i)+0.2+r1*0.8)/10.0; vec3 q=o+uSolV*t; if(q.z>-0.1) break; vec2 u=(q.xy*uP.xy/-q.z-uP.zw)*0.5+0.5; if(u.x<0.0||u.y<0.0||u.x>1.0||u.y>1.0) break; float dz=-q.z-textureLod(tV,u,0.0).b; if(dz>ap&&dz<0.28+z*0.02){ so=smoothstep(0.55,1.0,t/L); break; } }
          so=mix(so,1.0,smoothstep(100.0,140.0,z)); }
        sal=vec4(oc,so,0.0,1.0); }`, { ...T('tV'), uP: { value: new THREE.Vector4() }, uSolV: { value: new THREE.Vector3() }, uSem: { value: 0 } });
    this.pLima = new Pasada(`uniform sampler2D tC, tV; uniform vec2 uDir;
      void main(){ vec2 e=uDir/vec2(textureSize(tC,0)), s=vec2(0.0); float c=textureLod(tV,vUv,0.0).b, w=0.0; for(int i=-3;i<=3;i++){ vec2 u=vUv+e*float(i); float k=exp(-float(i*i)*0.16)*max(0.0,1.0-abs(textureLod(tV,u,0.0).b-c)/c*14.0); s+=textureLod(tC,u,0.0).rg*k; w+=k; } sal=vec4(s/max(w,1e-3),0.0,1.0); }`, { ...T('tC'), ...T('tV'), uDir: V2() });
    // Antialias temporal con reconstrucción: la escena se dibuja más pequeña y cada fotograma aporta muestras nuevas a una
    // historia a tamaño completo, que se recorta a lo que hay alrededor del píxel para que nada deje estela.
    this.pTaa = new Pasada(`uniform sampler2D tC, tV, tH, tO; uniform float uIni, uAO; uniform vec2 uBaile;
      vec3 ida(vec3 c){ c=max(c,0.0); c/=1.0+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(0.25,0.5,0.25)),c.r*0.5-c.b*0.5,dot(c,vec3(-0.25,0.5,-0.25))); }
      vec3 vuelta(vec3 y){ vec3 c=max(vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z),0.0); return c/max(1.0-max(c.r,max(c.g,c.b)),1e-3); }
      vec3 previa(vec2 u){ vec2 T=vec2(textureSize(tH,0)), p=u*T, c=floor(p-0.5)+0.5, f=p-c, w0=f*(-0.5+f*(1.0-0.5*f)), w1=1.0+f*f*(-2.5+1.5*f), w2=f*(0.5+f*(2.0-1.5*f)), w3=f*f*(-0.5+0.5*f), w=w1+w2, a=(c-1.0)/T, b=(c+w2/w)/T, d=(c+2.0)/T;
        vec4 s=vec4(textureLod(tH,vec2(b.x,a.y),0.0).rgb,1.0)*w.x*w0.y+vec4(textureLod(tH,vec2(a.x,b.y),0.0).rgb,1.0)*w0.x*w.y+vec4(textureLod(tH,b,0.0).rgb,1.0)*w.x*w.y+vec4(textureLod(tH,vec2(d.x,b.y),0.0).rgb,1.0)*w3.x*w.y+vec4(textureLod(tH,vec2(b.x,d.y),0.0).rgb,1.0)*w.x*w3.y; return max(s.rgb/s.a,0.0); }
      void main(){ ivec2 mx=textureSize(tC,0)-1; vec2 pi=vUv*vec2(mx+1); ivec2 px=ivec2(pi); vec4 V=texelFetch(tV,px,0); vec2 v=V.xy; float zm=V.z;
        for(int i=0;i<4;i++){ ivec2 o=ivec2((i&1)*2-1,(i>>1)*2-1)*2; vec4 k=texelFetch(tV,clamp(px+o,ivec2(0),mx),0); if(k.z<zm){ zm=k.z; v=k.xy; } }
        vec2 o=texture(tO,vUv).rg; float f=uAO>0.0?(1.0-(1.0-o.r)*(1.0-V.w)*uAO)*(1.0-(1.0-o.g)*V.w*0.88):1.0;
        vec3 m=vec3(0.0), q=vec3(0.0), lo=vec3(1e3), hi=vec3(-1e3), c=vec3(0.0); float pw=0.0, cerca=0.0, rap=length(v*vec2(mx)), filtro=mix(2.6,1.0,smoothstep(6.0,26.0,rap)); vec2 q0=pi-vec2(px)-0.5;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 y=ida(texelFetch(tC,clamp(px+ivec2(i,j),ivec2(0),mx),0).rgb*f); m+=y; q+=y*y; lo=min(lo,y); hi=max(hi,y); vec2 d=vec2(i,j)-uBaile-q0; float w=exp(-filtro*dot(d,d)); c+=y*w; pw+=w; cerca=max(cerca,w); }
        c/=pw; vec2 u=vUv-v; if(uIni>0.5||u.x<0.0||u.y<0.0||u.x>1.0||u.y>1.0){ sal=vec4(vuelta(c),1.0); return; }
        m/=9.0; vec3 sg=sqrt(max(q/9.0-m*m,0.0)); vec3 a=max(lo,m-sg*1.25), b=min(hi,m+sg*1.25), h=ida(previa(u)), ce=(a+b)*0.5, ex=(b-a)*0.5+1e-4, dd=h-ce; float t=max(abs(dd.x)/ex.x,max(abs(dd.y)/ex.y,abs(dd.z)/ex.z)); if(t>1.0) h=ce+dd/t;
        float al=mix(0.09,0.5,smoothstep(2.0,26.0,rap))*mix(mix(0.35,1.0,cerca),1.0,smoothstep(4.0,20.0,rap)); al=mix(al,al*0.55,clamp(abs(h.x-c.x)*3.0,0.0,1.0)); if(V.w>0.99&&V.z<9000.0) al=max(al,0.38); sal=vec4(vuelta(mix(h,c,al)),1.0); }`, { ...T('tC'), ...T('tV'), ...T('tH'), ...T('tO'), uIni: { value: 1 }, uAO: { value: 0 }, uBaile: V2() });
    // Copia pequeña con distancia: es lo que ven los reflejos del fotograma siguiente.
    this.pPrevio = new Pasada('uniform sampler2D tC, tV; void main(){ sal=vec4(min(texture(tC,vUv).rgb,vec3(40.0)),texelFetch(tV,ivec2(gl_FragCoord.xy)*2,0).b); }', { ...T('tC'), ...T('tV') });
    // Desenfoque según la velocidad de cada cosa: lo que va contigo queda nítido y lo que pasa a tu lado se estira.
    this.pMax = new Pasada(`uniform sampler2D tC; void main(){ ivec2 p=ivec2(gl_FragCoord.xy)*4, mx=textureSize(tC,0)-1; vec2 m=vec2(0.0); float l=-1.0; for(int j=0;j<4;j++) for(int i=0;i<4;i++){ vec2 v=texelFetch(tC,min(p+ivec2(i,j),mx),0).xy; float k=dot(v,v); if(k>l){ l=k; m=v; } } sal=vec4(m,0.0,1.0); }`, { ...T('tC') });
    this.pVec = new Pasada(`uniform sampler2D tC; void main(){ ivec2 p=ivec2(gl_FragCoord.xy), mx=textureSize(tC,0)-1; vec2 m=vec2(0.0); float l=-1.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 v=texelFetch(tC,clamp(p+ivec2(i,j),ivec2(0),mx),0).xy; float k=dot(v,v); if(k>l){ l=k; m=v; } } sal=vec4(m,0.0,1.0); }`, { ...T('tC') });
    this.pMov = new Pasada(`uniform sampler2D tC, tV, tT; uniform float uF, uSem; ${IGN} vec2 tope(vec2 v){ v*=uF; float l=length(v); return l>0.016?v*0.016/l:v; }
      void main(){ vec4 c=textureLod(tC,vUv,0.0); vec2 T=vec2(textureSize(tC,0)); float j=ign(gl_FragCoord.xy+uSem*5.588238); vec2 vn=tope(texture(tT,vUv+(vec2(j,fract(j*7.31))-0.5)*12.0/T).xy); float ln=length(vn*T); if(ln<1.0){ sal=c; return; }
        vec4 V=textureLod(tV,vUv,0.0); float l0=length(tope(V.xy)*T)+0.5, bl=0.25+V.z*0.02, w=1.0/max(l0,1.0)*1.5; vec3 s=min(c.rgb,vec3(30.0))*w;
        for(int i=0;i<8;i++){ float t=(float(i)+j)/8.0-0.5; vec2 u=vUv+vn*t; vec4 K=textureLod(tV,u,0.0); float d=abs(t)*ln, lk=length(tope(K.xy)*T)+0.5, de=clamp(1.0-(K.z-V.z)/bl,0.0,1.0), at=clamp(1.0-(V.z-K.z)/bl,0.0,1.0); float k=de*clamp(1.0-d/lk,0.0,1.0)+at*clamp(1.0-d/l0,0.0,1.0)+2.0*(1.0-smoothstep(0.95*lk,1.05*lk,d))*(1.0-smoothstep(0.95*l0,1.05*l0,d)); k*=0.25; s+=min(textureLod(tC,u,0.0).rgb,vec3(30.0))*k; w+=k; }
        sal=vec4(s/w,1.0); }`, { ...T('tC'), ...T('tV'), ...T('tT'), uF: { value: 0.6 }, uSem: { value: 0 } });
    this.pBaja = new Pasada(`uniform sampler2D tC; uniform float uIni; void main(){ vec2 e=1.0/vec2(textureSize(tC,0)); vec3 s=vec3(0.0); float n=0.0;
      for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 c=texture(tC,vUv+vec2(i,j)*e*1.5).rgb; float w=(2.0-abs(float(i)))*(2.0-abs(float(j))); if(uIni>0.5){ c=min(c,vec3(40.0)); w/=1.0+max(c.r,max(c.g,c.b)); } s+=c*w; n+=w; } sal=vec4(s/n,1.0); }`, { ...T('tC'), uIni: { value: 0 } });
    this.pSube = new Pasada(`uniform sampler2D tC, tG; void main(){ vec2 e=1.0/vec2(textureSize(tC,0)); vec3 s=vec3(0.0); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) s+=texture(tC,vUv+vec2(i,j)*e).rgb*(2.0-abs(float(i)))*(2.0-abs(float(j))); sal=vec4(mix(texture(tG,vUv).rgb,s/16.0,0.62),1.0); }`, { ...T('tC'), ...T('tG') });
    // Exposición: el ojo se acostumbra poco a poco, sin salirse del aspecto pensado para cada circuito.
    this.pExp = new Pasada(`uniform sampler2D tC, tA; uniform float uDt, uRef, uIni; void main(){ float s=0.0, n=0.0; for(int j=0;j<5;j++) for(int i=0;i<7;i++){ vec2 u=(vec2(i,j)+0.5)/vec2(7.0,5.0), c=(u-vec2(0.5,0.42))*vec2(1.0,1.3); float w=exp(-dot(c,c)*4.0); s+=log2(dot(textureLod(tC,u,0.0).rgb,vec3(0.2126,0.7152,0.0722))+0.002)*w; n+=w; } float m=exp2(s/n), o=clamp(pow(uRef/m,0.34),0.8,1.3), a=texelFetch(tA,ivec2(0),0).r; sal=vec4(uIni>0.5?o:mix(a,o,1.0-exp(-uDt*(o<a?2.6:1.3))),m,0.0,1.0); }`, { ...T('tC'), ...T('tA'), uDt: { value: 0 }, uRef: { value: 0.2 }, uIni: { value: 1 } });
    this.expos = [0, 1].map(() => hdr(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.pRayos = new Pasada(`uniform sampler2D tC, tV; uniform vec2 uS; uniform float uSem; ${IGN} void main(){ vec2 d=(uS-vUv)/32.0*0.85, u=vUv+d*ign(gl_FragCoord.xy+uSem*5.588238); vec3 s=vec3(0.0); float w=1.0; for(int i=0;i<32;i++){ float c=step(5000.0,textureLod(tV,u,0.0).b); s+=min(textureLod(tC,u,0.0).rgb,vec3(6.0))*c*w*smoothstep(0.75,0.0,length(u-uS)); w*=0.952; u+=d; } sal=vec4(s/32.0,1.0); }`, { ...T('tC'), ...T('tV'), uS: V2(), uSem: { value: 0 } });
    // Lente: acumula salpicaduras que resbalan y se secan. R cantidad, G agua.
    this.pLente = new Pasada(`uniform sampler2D tC; uniform float uDt, uLava, uT; ${RUIDO} void main(){ vec2 u=vUv; vec4 c0=texture(tC,u); float corre=uDt*(0.02+0.07*vr2(vec2(u.x*46.0,3.0)))*smoothstep(0.3,0.85,c0.r); vec4 c=texture(tC,u+vec2((vr2(vec2(u.x*20.0,u.y*9.0+uT*0.1))-0.5)*corre*0.7,corre)); c.r-=uDt*(0.15+uLava*1.6*(0.4+vr2(u*22.0+uT))); c.g-=uDt*0.45; sal=max(c,0.0); }`, { ...T('tC'), uDt: { value: 0 }, uLava: { value: 0 }, uT: { value: 0 } });
    this.lentes = [0, 1].map(() => new THREE.WebGLRenderTarget(640, 360, { depthBuffer: false })); this.manchas = [];
    const gm = (this.gMancha = new THREE.InstancedBufferGeometry()); gm.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); gm.setIndex([0, 1, 2, 2, 1, 3]);
    this.aM = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4); this.aN = new THREE.InstancedBufferAttribute(new Float32Array(48 * 2), 2); gm.setAttribute('aM', this.aM); gm.setAttribute('aN', this.aN);
    this.mMancha = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { tA: { value: atlas.terrones } },
      vertexShader: 'attribute vec4 aM; attribute vec2 aN; varying vec2 vUv; varying float vA,vK; void main(){ float c=cos(aN.x*37.0),s=sin(aN.x*37.0); vec2 p=mat2(c,s,-s,c)*position.xy*aM.z; p.x*=0.5625; gl_Position=vec4(aM.xy+p,0.0,1.0); float k=floor(aN.x); vUv=(vec2(mod(k,4.0),floor(k/4.0))+position.xy*0.49+0.5)/4.0; vA=aM.w; vK=aN.y; }',
      fragmentShader: 'uniform sampler2D tA; varying vec2 vUv; varying float vA,vK; void main(){ vec4 a=texture2D(tA,vUv); float m=a.b*(0.45+0.55*a.a)*vA; gl_FragColor=vec4(m*(1.0-vK),m*vK,0.0,1.0); }' });
    this.eMancha = new THREE.Scene(); const mm = new THREE.Mesh(gm, this.mMancha); mm.frustumCulled = false; this.eMancha.add(mm); this.cam = new THREE.Camera();
    this.pFin = new Pasada(`uniform sampler2D tC, tB, tR, tL, tE; uniform float uNit, uExp, uCon, uSat, uVel, uGolpe, uT, uVin, uFunde, uFrio, uRay; uniform vec3 uGrado, uBarroC, uSolC; uniform vec2 uRes;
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
        col=mix(col,texture(tB,u).rgb,0.05); col+=texture(tR,u).rgb*uRay;
        float Ls=0.0; for(int i=0;i<8;i++){ float an=float(i)*0.785; Ls+=texture(tL,vUv+vec2(cos(an)*0.5625,sin(an))*0.013).r; } Ls=mix(L.r,Ls/8.0,0.85); float m=smoothstep(0.06,0.55,Ls)*0.9; vec3 n=normalize(vec3(-g*2.0,1.0)); float lz=max(dot(n,normalize(vec3(0.25,0.7,0.55))),0.0); vec3 fondo=textureLod(tB,vUv,0.0).rgb; vec3 bc=uBarroC*(0.35+0.85*lz)*(0.5+0.4*uSolC)+fondo*0.09; col=mix(col,bc,m*(0.62+0.34*smoothstep(0.35,0.9,Ls))); col+=vec3(0.35)*max(0.0,dot(gw,vec2(0.6,0.8)))*(1.0-m);
        col*=1.0-uVin*smoothstep(0.14,0.62,r2)*0.5; col*=uExp*texelFetch(tE,ivec2(0),0).r;
        col=agx(col); float l=dot(col,vec3(0.2126,0.7152,0.0722)); col=pow(max(col*uGrado,0.0),vec3(1.27*uCon)); col=l+(col-l)*1.3*uSat; col=agxInv(col); 
        float gr=dot(clamp(col,0.0,1.0),vec3(0.3,0.6,0.1)); col=mix(col,vec3(gr)*vec3(0.92,0.98,1.06),uFrio);
        col+=(az(gl_FragCoord.xy+floor(uT*24.0)*7.0)-0.5)*0.022; sal=vec4(clamp(col,0.0,1.0)*uFunde,1.0); }`,
    { ...T('tC'), ...T('tB'), ...T('tR'), ...T('tL'), ...T('tE'), uNit: { value: 0.95 }, uExp: { value: 1 }, uCon: { value: 1 }, uSat: { value: 1 }, uVel: { value: 0 }, uGolpe: { value: 0 }, uT: { value: 0 }, uVin: { value: 1 }, uFunde: { value: 1 }, uFrio: { value: 0 }, uRay: { value: 0.35 }, uGrado: { value: new THREE.Vector3(1, 1, 1) }, uBarroC: { value: new THREE.Vector3(0.1, 0.05, 0.03) }, uSolC: { value: new THREE.Vector3(1, 1, 1) }, uRes: { value: new THREE.Vector2() } });
    this.limpiarLente();
  }

  tema(t) { const u = this.pFin.u; u.uExp.value = t.exposicion; u.uCon.value = t.contraste; u.uSat.value = t.saturacion; u.uGrado.value.set(...t.grado); u.uBarroC.value.set(...t.barro); u.uSolC.value.set(...t.sol).multiplyScalar(Math.min(1.4, t.solFuerza / 4)); this.corte = true; }
  /** Luminancia para la que no hace falta corregir la exposición. */
  luzMedia(l) { this.pExp.u.uRef.value = l; }

  /** w × h: tamaño al que se dibuja la escena. W × H: tamaño al que se reconstruye. */
  tamano(w, h, W = w, H = h) {
    [w, h, W, H] = [w, h, W, H].map((x) => Math.max(2, Math.round(x)));
    if (W !== this.W || H !== this.H) { // tamaño de salida: historia, desenfoque, resplandor y rayos
      this.#soltar('salidas'); Object.assign(this, { W, H }); this.corte = true; this.hist = [hdr(W, H), hdr(W, H)]; this.cadena = []; this.salidas = [...this.hist]; let a = W, b = H;
      for (let i = 0; i < 6 && b > 12; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.cadena.push([hdr(a, b), hdr(a, b)]); } this.salidas.push(...this.cadena.flat());
      if (this.conMovimiento) this.salidas.push((this.mov = hdr(W, H))); if (this.hayRayos) this.salidas.push((this.rayosRT = hdr(W >> 2, H >> 2)));
      this.pFin.u.uRes.value.set(W, H); U.uPantalla.value.set(W, H);
    }
    if (w === this.w && h === this.h) return; // tamaño de dibujo: cambia con la resolución dinámica sin tocar lo demás
    this.#soltar('entradas'); Object.assign(this, { w, h }); const m = (k, o) => hdr(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k)), o), cerca = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.escena = hdr(w, h, { depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.vel = hdr(w, h, cerca); this.entradas = [this.escena, this.vel];
    if (this.conMovimiento) this.entradas.push(...(this.losas = [m(4, cerca), m(16, cerca), m(16)]));
    if (this.conContacto) this.entradas.push(...(this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { depthBuffer: false, format: THREE.RGFormat }))));
    if (this.reflejos) this.entradas.push((this.previo = hdr(Math.max(2, w >> 1), Math.max(2, h >> 1))));
    U.tPrevio.value = null; this.sinPrevio = true;
  }
  #soltar(k) { for (const t of this[k] ?? []) { t.depthTexture?.dispose(); t.dispose(); } this[k] = null; if (k === 'entradas') { U.tPrevio.value = null; U.uReflejo.value.x = 0; } }

  liberar() { this.#soltar('entradas'); this.#soltar('salidas'); this.lentes.forEach((t) => t.dispose()); this.expos.forEach((t) => t.dispose()); this.gMancha.dispose(); this.mMancha.dispose(); for (const p of [this.pVel, this.pAO, this.pLima, this.pTaa, this.pPrevio, this.pMax, this.pVec, this.pMov, this.pBaja, this.pSube, this.pExp, this.pRayos, this.pLente, this.pFin]) p.liberar(); }

  /** Mancha en la lente: posición en pantalla (-1..1), tamaño y si es agua. */
  mancha(x, y, t, a = 1, agua = 0) { if (this.manchas.length < 48) this.manchas.push([x, y, t, a, agua ? Math.random() * 4 : 4 + Math.random() * 12, agua]); }
  limpiarLente() { for (const t of this.lentes) { this.r.setRenderTarget(t); this.r.clear(); } this.r.setRenderTarget(null); }

  dibujar(escena, camara, dt, { velocidad = 0, golpe = 0, tiempo = 0, sol, lavar = 0, encima } = {}) {
    const r = this.r, f = this.pFin.u, P = camara.projectionMatrix, sem = this.n % 64, [jx, jy] = BAILE[this.n % BAILE.length]; this.n++;
    // Un corte de cámara (reaparecer, cambiar de coche) empieza la historia de cero.
    camara.getWorldDirection(this.dir); if (this.posA.distanceToSquared(camara.position) > 64 || this.dir.dot(this.dirA) < 0.8) this.corte = true; this.posA.copy(camara.position); this.dirA.copy(this.dir); const ini = this.corte ? 1 : 0; this.corte = false;
    this.vp.multiplyMatrices(P, camara.matrixWorldInverse); if (ini) this.anterior.copy(this.vp);
    if (this.reflejos) U.uReflejo.value.set(ini || this.sinPrevio ? 0 : 1, this.reflejos, sem, 55);
    // La imagen se desplaza menos de un píxel en cada fotograma; el antialias temporal junta las muestras.
    this.proy.copy(P); P.elements[8] += (2 * jx) / this.w; P.elements[9] += (2 * jy) / this.h; camara.projectionMatrixInverse.copy(P).invert();
    r.setRenderTarget(this.escena); r.clear(); r.render(escena, camara); this.inv.multiplyMatrices(P, camara.matrixWorldInverse).invert();
    P.copy(this.proy); camara.projectionMatrixInverse.copy(P).invert();
    const v = this.pVel.u; v.tC.value = this.escena.texture; v.tD.value = this.escena.depthTexture; this.pVel.dibujar(r, this.vel); const V = this.vel.texture, t = this.pTaa.u; t.uAO.value = 0;
    if (this.conContacto) {
      const u = this.pAO.u, l = this.pLima.u, [A, B] = this.ao; u.tV.value = l.tV.value = V; u.uP.value.set(P.elements[0], P.elements[5], P.elements[8], P.elements[9]); u.uSem.value = sem; if (sol) u.uSolV.value.copy(sol).transformDirection(camara.matrixWorldInverse); this.pAO.dibujar(r, A);
      l.tC.value = A.texture; l.uDir.value.set(1, 0); this.pLima.dibujar(r, B); l.tC.value = B.texture; l.uDir.value.set(0, 1); this.pLima.dibujar(r, A); t.tO.value = A.texture; t.uAO.value = 1;
    }
    this.hist.reverse(); t.tC.value = this.escena.texture; t.tV.value = V; t.tH.value = this.hist[1].texture; t.uIni.value = ini; t.uBaile.value.set(-jx, -jy); this.pTaa.dibujar(r, this.hist[0]); let img = this.hist[0].texture;
    if (this.reflejos) { this.pPrevio.u.tC.value = img; this.pPrevio.u.tV.value = V; this.pPrevio.dibujar(r, this.previo); U.tPrevio.value = this.previo.texture; this.sinPrevio = false; U.uPrevVP.value.copy(this.vp); }
    if (this.conMovimiento && dt > 0 && !ini) {
      const [a, b, c] = this.losas, u = this.pMov.u; this.pMax.u.tC.value = V; this.pMax.dibujar(r, a); this.pMax.u.tC.value = a.texture; this.pMax.dibujar(r, b); this.pVec.u.tC.value = b.texture; this.pVec.dibujar(r, c);
      u.tC.value = img; u.tV.value = V; u.tT.value = c.texture; u.uF.value = Math.min(1, 0.0032 / dt); u.uSem.value = sem; this.pMov.dibujar(r, this.mov); img = this.mov.texture;
    }
    // La lluvia se pinta después del antialias temporal, que si no se come las gotas.
    if (encima) { U.tDistancia.value = V; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(img === this.hist[0].texture ? this.hist[0] : this.mov); r.render(encima, camara); r.autoClear = ac; }
    this.anterior.copy(this.vp);
    let src = img; this.cadena.forEach(([a], i) => { this.pBaja.u.tC.value = src; this.pBaja.u.uIni.value = i ? 0 : 1; this.pBaja.dibujar(r, a); src = a.texture; });
    this.expos.reverse(); const x = this.pExp.u; x.tC.value = src; x.tA.value = this.expos[1].texture; x.uDt.value = dt; x.uIni.value = ini; this.pExp.dibujar(r, this.expos[0]); f.tE.value = this.expos[0].texture;
    for (let i = this.cadena.length - 2; i >= 0; i--) { this.pSube.u.tC.value = src; this.pSube.u.tG.value = this.cadena[i][0].texture; this.pSube.dibujar(r, this.cadena[i][1]); src = this.cadena[i][1].texture; }
    f.tB.value = src; let ray = 0;
    if (this.conRayos && sol) { const p = this.tmp ??= new THREE.Vector3(); p.copy(camara.position).addScaledVector(sol, 1000).project(camara); const de = this.dir.dot(sol); if (de > 0.15) { const u = this.pRayos.u; u.tC.value = img; u.tV.value = V; u.uSem.value = sem; u.uS.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); this.pRayos.dibujar(r, this.rayosRT); ray = 0.5 * Math.min(1, (de - 0.15) * 2); } f.tR.value = this.rayosRT.texture; }
    f.uRay.value = ray;
    const [A, B] = this.lentes; this.pLente.u.tC.value = A.texture; this.pLente.u.uDt.value = dt; this.pLente.u.uLava.value = lavar; this.pLente.u.uT.value = tiempo; this.pLente.dibujar(r, B);
    if (this.manchas.length) { this.manchas.forEach((m, i) => { this.aM.setXYZW(i, m[0], m[1], m[2], m[3]); this.aN.setXY(i, m[4], m[5]); }); this.aM.needsUpdate = this.aN.needsUpdate = true; this.gMancha.instanceCount = this.manchas.length; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(B); r.render(this.eMancha, this.cam); r.autoClear = ac; this.manchas.length = 0; }
    this.lentes.reverse(); f.tL.value = B.texture; f.tC.value = img; f.uVel.value = velocidad; f.uGolpe.value = golpe; f.uT.value = tiempo; this.pFin.dibujar(r, null);
  }
}
