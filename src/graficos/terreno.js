// Terreno: malla de anillos concéntricos alrededor de la cámara desplazada en la GPU, con roderas reales.
import * as THREE from 'three';
import { adaptar, Pasada, RUIDO, U } from './comun.js';
import { MEDIO_HUELLA } from './huellas.js';
import { N, CELDA, MITAD } from '../mundo/generador.js';

function anillo(n, ox, oz, hueco) {
  const m = n / 2, pos = [], idx = [], w = n + 1;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i - m, 0, j - m);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = i - m, b = j - m;
    if (hueco && a >= -n / 4 + ox && a < n / 4 + ox && b >= -n / 4 + oz && b < n / 4 + oz) continue;
    const q = j * w + i;
    if ((i + j) & 1) idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); else idx.push(q, q + w, q + w + 1, q, q + w + 1, q + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

export const ALTURA_GLSL = /* glsl */ `
uniform highp sampler2D tAltura;
float alturaT(vec2 xz){ vec2 u=clamp((xz+${MITAD.toFixed(1)})/${CELDA.toFixed(3)}, 0.0, ${(N - 1.001).toFixed(3)}); ivec2 a=ivec2(u); vec2 f=u-vec2(a);
  float h0=mix(texelFetch(tAltura,a,0).r, texelFetch(tAltura,a+ivec2(1,0),0).r, f.x), h1=mix(texelFetch(tAltura,a+ivec2(0,1),0).r, texelFetch(tAltura,a+ivec2(1,1),0).r, f.x); return mix(h0,h1,f.y); }
`;

export class Terreno {
  constructor(renderer, datos, tema, idTema, texturas, huellas, { n = 128 } = {}) {
    const altura = new THREE.DataTexture(datos.H, N, N, THREE.RedFormat, THREE.FloatType); altura.needsUpdate = true;
    const control = new THREE.DataTexture(datos.control, N, N, THREE.RGBAFormat); control.minFilter = control.magFilter = THREE.LinearFilter; control.needsUpdate = true;
    const { S } = datos, luz = new Uint16Array(S * S * 4), hf = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < S * S; i++) { luz[i * 4] = hf(datos.sombra[i]); luz[i * 4 + 1] = hf(datos.H[((i / S) | 0) * 2 * N + (i % S) * 2]); luz[i * 4 + 2] = hf(datos.ao[i] / 255); luz[i * 4 + 3] = hf(datos.brillo ? datos.brillo[i] : 0); }
    const tl = new THREE.DataTexture(luz, S, S, THREE.RGBAFormat, THREE.HalfFloatType); tl.minFilter = tl.magFilter = THREE.LinearFilter; tl.needsUpdate = true;
    U.tLuz.value = tl; U.tAltura.value = altura; this.control = control;

    const normales = new THREE.WebGLRenderTarget(N, N, { format: THREE.RGFormat, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, anisotropy: 4 });
    const p = new Pasada(`uniform highp sampler2D tA; float h(ivec2 a){ return texelFetch(tA,clamp(a,ivec2(0),ivec2(${N - 1})),0).r; }
      void main(){ ivec2 a=ivec2(gl_FragCoord.xy); sal=vec4((h(a+ivec2(1,0))-h(a-ivec2(1,0)))/${(2 * CELDA).toFixed(2)},(h(a+ivec2(0,1))-h(a-ivec2(0,1)))/${(2 * CELDA).toFixed(2)},0,1); }`, { tA: { value: altura } });
    p.dibujar(renderer, normales); renderer.setRenderTarget(null); p.liberar();
    this.normales = normales;

    const v = (c) => ({ value: new THREE.Vector3(...c) });
    const uni = { tControl: { value: control }, tNormal: { value: normales.texture }, tColorA: { value: texturas.color }, tNormA: { value: texturas.normal }, tHuella: { value: huellas.textura }, uLejos: v(tema.lejos), uRoca: v(tema.roca), uRoca2: v(tema.roca2), uBarroC: v(tema.barro) };
    this.mat = adaptar(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
      clave: `suelo-${idTema}`, uniformes: uni,
      vertice: (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ALTURA_GLSL}\nuniform sampler2D tHuella; uniform sampler2D tControl;`)
          .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          float pasoR = modelMatrix[0][0], bordeR = max(abs(position.x), abs(position.z))/${(n / 2).toFixed(1)};
          float mo = smoothstep(0.72, 0.94, bordeR);
          transformed.xz -= fract(transformed.xz*0.5)*2.0*mo;
          vec2 xzR = modelMatrix[3].xz + transformed.xz*pasoR;
          float hR = alturaT(xzR);
          if(pasoR < 1.1){ vec2 uh=(xzR+${MEDIO_HUELLA.toFixed(1)})/${(2 * MEDIO_HUELLA).toFixed(1)}; float r=textureLod(tHuella,uh,0.0).r-0.502; float ba=textureLod(tControl,(xzR+${MITAD.toFixed(1)})/${(2 * MITAD).toFixed(1)},0.0).r; hR += r*(0.1+0.3*ba)*(1.0-smoothstep(0.55,1.0,pasoR)*mo); }
          vec2 fueraR = max(abs(xzR)-${(MITAD - 1).toFixed(1)}, 0.0); hR -= (fueraR.x+fueraR.y)*0.35;
          transformed.y = hR;`);
      },
      fragmento: (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          uniform sampler2D tControl, tNormal, tHuella; uniform highp sampler2DArray tColorA, tNormA; uniform vec3 uLejos, uRoca, uRoca2, uBarroC;
          ${RUIDO}
          struct Capa { vec4 c; vec4 n; };
          Capa leer(vec2 uv, vec2 dx, vec2 dy, float k){ dx*=0.66; dy*=0.66; /* el antialias temporal admite más detalle */ Capa r; r.c=textureGrad(tColorA,vec3(uv,k),dx,dy); r.c.rgb*=r.c.rgb; r.n=textureGrad(tNormA,vec3(uv,k),dx,dy); r.n.xy=r.n.xy*2.0-1.0; return r; }
          Capa mezclaCapa(Capa a, Capa b, float m){ m=clamp(m+(b.c.a-a.c.a)*0.9*(1.0-abs(m*2.0-1.0)),0.0,1.0); Capa r; r.c=mix(a.c,b.c,m); r.n=mix(a.n,b.n,m); return r; }`)
          .replace('#include <map_fragment>', /* glsl */ `
          vec2 xz=vMundo.xz; float dist=length(cameraPosition-vMundo);
          vec4 ctl=texture2D(tControl,(xz+MITAD)/(2.0*MITAD)*${((N - 1) / N).toFixed(6)}+${(0.5 / N).toFixed(6)});
          vec2 gr=texture2D(tNormal,(xz+MITAD)/(2.0*MITAD)*${((N - 1) / N).toFixed(6)}+${(0.5 / N).toFixed(6)}).rg;
          float macro=fbm2(xz*0.045), macro2=vr2(xz*0.21+9.0);
          float ny=1.0/sqrt(1.0+dot(gr,gr));
          float barro=ctl.r, pista=ctl.g;
          // Roderas: hundido < 0, reborde > 0.
          vec2 uh=(xz+${MEDIO_HUELLA.toFixed(1)})/${(2 * MEDIO_HUELLA).toFixed(1)}; float cerca=1.0-smoothstep(45.0,110.0,dist); float rod=0.0; vec2 grH=vec2(0.0);
          float th=${(2 * MEDIO_HUELLA).toFixed(1)}/float(textureSize(tHuella,0).x);
          { float px=max(length(fwidth(uh))*${(2 * MEDIO_HUELLA).toFixed(1)},th), k=px/${(2 * MEDIO_HUELLA).toFixed(1)}; float a0=texture2D(tHuella,uh).r, ax=texture2D(tHuella,uh+vec2(k,0.0)).r, ay=texture2D(tHuella,uh+vec2(0.0,k)).r;
            rod=(a0-0.502)*2.0*cerca; grH=vec2(ax-a0,ay-a0)/px*(0.16+0.42*barro)*cerca; }
          vec2 grS=texture2D(tNormal,(xz+MITAD)/(2.0*MITAD),1.8).rg; float nyS=1.0/sqrt(1.0+dot(grS,grS)); float wRoca=smoothstep(${tema.verdeAlto ? '0.70,0.50' : '0.82,0.66'},mix(nyS,ny,0.25)+(macro2-0.5)*0.12);
          vec2 p0=xz*${tema.escalas[0].toFixed(3)}, p1=xz*${tema.escalas[1].toFixed(3)}, p3=xz*${tema.escalas[3].toFixed(3)}; const mat2 GI=mat2(0.829,0.559,-0.559,0.829);
          vec2 dx0=dFdx(p0), dy0=dFdy(p0), dx1=dFdx(p1), dy1=dFdy(p1), dx3=dFdx(p3), dy3=dFdy(p3);
          vec2 pra=vMundo.zy*${tema.escalas[2].toFixed(3)}+0.3, prb=vMundo.xy*${tema.escalas[2].toFixed(3)}; vec2 dxa=dFdx(pra), dya=dFdy(pra), dxb=dFdx(prb), dyb=dFdy(prb);
          float wTierra=pista*(1.0-wRoca), wSeco=(1.0-pista)*(1.0-wRoca), wBarro=clamp(barro*1.25,0.0,1.0)*(1.0-wRoca);
          vec3 col=vec3(0.0); vec2 nd=vec2(0.0); float rug=0.0, oc=0.0, alt=0.0; vec3 nRoca=vec3(0.0);
          Capa ct, cs, cb;
          float tieneT=step(0.01,wTierra*(1.0-wBarro)), tieneS=step(0.01,wSeco), tieneB=step(0.01,wBarro);
          ct.c=vec4(0.0); ct.n=vec4(0.0,0.0,1.0,1.0); cs=ct; cb=ct;
          if(tieneT>0.5||tieneB>0.5) { ct=mezclaCapa(leer(p1,dx1,dy1,1.0), leer(GI*p1*0.83+vec2(3.7,1.3),GI*dx1*0.83,GI*dy1*0.83,1.0), smoothstep(0.36,0.64,vr2(xz*0.17)*0.7+vr2(xz*0.61)*0.3)); ct.c.rgb*=0.72+0.56*vr2(xz*0.071+4.0); }
          if(tieneS>0.5) { cs=mezclaCapa(leer(p3,dx3,dy3,3.0), leer(GI*p3*0.79+vec2(1.9,5.1),GI*dx3*0.79,GI*dy3*0.79,3.0), smoothstep(0.36,0.64,vr2(xz*0.13+20.0)*0.7+vr2(xz*0.5)*0.3)); }
          if(tieneB>0.5) cb=leer(p0+0.37,dx0,dy0,0.0);
          { float mz=smoothstep(-0.18,0.18,(wTierra-wSeco)+(ct.c.a-cs.c.a)*0.55); mz=wTierra<0.01?0.0:wSeco<0.01?1.0:mz;
            col=mix(cs.c.rgb,ct.c.rgb,mz); nd=mix(cs.n.xy,ct.n.xy,mz); rug=mix(cs.n.z,ct.n.z,mz); oc=mix(cs.n.w,ct.n.w,mz); alt=mix(cs.c.a,ct.c.a,mz);
            col*=mix(0.72,1.28,macro); col=mix(col,uLejos*(0.7+0.6*macro),(1.0-mz)*smoothstep(60.0,260.0,dist)*0.55);
            // Firme pisado: más claro y liso donde rueda la gente.
            col=mix(col,col*1.12+0.012,max(0.0,-rod)*(1.0-barro)*0.8); nd*=1.0+rod*0.4*(1.0-barro); }
          float mojado=0.0;
          { float mb=smoothstep(0.32,0.68,wBarro+(cb.c.a-alt)*0.35+max(0.0,-rod)*0.25*wBarro); if(tieneB<0.5) mb=0.0;
            vec3 cbk=cb.c.rgb*mix(0.8,1.2,macro2); col=mix(col,cbk,mb); nd=mix(nd,cb.n.xy*1.15,mb); rug=mix(rug,cb.n.z,mb); oc=mix(oc,cb.n.w,mb); alt=mix(alt,cb.c.a,mb);
            // Barro removido: fresco y brillante en la rodera, más seco en el reborde.
            float fresco=clamp(-rod*1.3,0.0,1.0)*mb; rug=mix(rug,0.3,fresco*0.7); col*=1.0-0.32*fresco; col*=1.0+0.3*max(0.0,rod)*mb; mojado=mb; }
          // Charcos: agua marrón en lo más bajo, que se corta con el relieve fino.
          float charco=0.0;
          #ifndef LAVA
          { float encharca=uLluvia*(1.0-wRoca)*smoothstep(0.56,0.72,vr2(xz*0.16+40.0)*0.65+vr2(xz*0.47)*0.35)*smoothstep(0.93,0.99,ny)*(0.35+0.65*pista); float nivel=max(ctl.a*1.35-0.3,encharca*1.1-0.42)-alt*0.42+max(0.0,-rod)*0.5*smoothstep(0.55,0.9,barro)-max(0.0,rod)*0.5; charco=smoothstep(0.12,0.2,nivel)*step(0.5,ny); 
            float orilla=smoothstep(-0.12,0.14,nivel)*(1.0-wRoca); rug=mix(rug,0.24,orilla*0.7); col*=1.0-0.42*orilla; mojado=max(mojado,orilla); }
          #endif
          if(wRoca>0.01){
            vec3 nW0=normalize(vec3(-gr.x,1.0,-gr.y)); float ax=abs(nW0.x), az=abs(nW0.z); float wx=smoothstep(0.35,0.65,ax/(ax+az+1e-4));
            Capa ra, rb; ra.c=vec4(0.0); ra.n=vec4(0.0,0.0,1.0,1.0); rb=ra; if(wx>0.02) { ra=leer(pra,dxa,dya,2.0); vec4 q=textureGrad(tColorA,vec3(pra*0.27+0.4,2.0),dxa*0.27,dya*0.27); ra.c.rgb*=0.45+1.5*dot(q.rgb,vec3(0.333)); ra.c.a=mix(ra.c.a,q.a,0.4); } if(wx<0.98) { rb=leer(prb,dxb,dyb,2.0); vec4 q=textureGrad(tColorA,vec3(prb*0.27+0.4,2.0),dxb*0.27,dyb*0.27); rb.c.rgb*=0.45+1.5*dot(q.rgb,vec3(0.333)); rb.c.a=mix(rb.c.a,q.a,0.4); }
            vec4 rc=mix(rb.c,ra.c,wx), rn=mix(rb.n,ra.n,wx);
            vec3 rcol=rc.rgb;
            #ifdef ESTRATOS
              float e=vMundo.y*0.17+fbm2(xz*0.018)*1.7+vr2(vec2(vMundo.y*1.7,macro*4.0))*0.35; float b1=vr2(vec2(e*2.3,3.0)), b2=smoothstep(0.35,0.65,vr2(vec2(e*5.3,17.0)));
              vec3 banda=mix(vec3(0.82,0.74,0.72),vec3(1.2,1.14,1.05),b1); banda=mix(banda,vec3(1.35,1.32,1.26),b2*0.25); rcol*=banda; 
              float chorreo=vr2(vec2((xz.x+xz.y)*0.55,vMundo.y*0.035)); rcol*=mix(0.8,1.08,smoothstep(0.25,0.6,chorreo));
            #else
              rcol*=mix(0.75,1.25,macro); rcol=mix(rcol,cs.c.rgb,smoothstep(0.55,0.75,ny+macro*0.2)*0.4);
            #endif
            float mr=smoothstep(0.3,0.7,wRoca+(rc.a-alt)*0.3);
            col=mix(col,rcol,mr); rug=mix(rug,rn.z,mr); oc=mix(oc,rn.w,mr); nd*=1.0-mr; charco*=1.0-mr;
            nRoca=(vec3(0.0,rn.y,rn.x)*wx+vec3(rn.x,rn.y,0.0)*(1.0-wx))*mr*0.95;
          }
          float det=mix(1.15,0.6,smoothstep(30.0,220.0,dist));
          vec3 nW=vec3(-gr.x-grH.x,1.0,-gr.y-grH.y); nW.xz+=nd*det*1.05; nW+=nRoca*det*1.6; nW=normalize(nW);
          if(charco>0.001){ float t=uTiempo; vec2 on=vec2(vr2(xz*3.1+t*0.7)-vr2(xz*3.1+vec2(0.35,0.0)+t*0.7),vr2(xz*3.1+t*0.7)-vr2(xz*3.1+vec2(0.0,0.35)+t*0.7)); vec3 nA=normalize(vec3(on.x*0.05,1.0,on.y*0.05));
            if(uLluvia>0.0&&dist<45.0){ vec2 gt=vec2(0.0); for(int k=0;k<2;k++){ vec2 q=xz*(2.6+float(k)*1.3)+float(k)*7.3, ce=floor(q); float fa=vr2(ce*1.7+3.0+float(k)*9.0), tt=uTiempo*1.7+fa*9.0, nn=floor(tt), f2=tt-nn; vec3 hz=azar3(ivec3(ivec2(ce),int(nn)+k*50)); vec2 r2=q-ce-0.25-hz.xy*0.5; float rr=length(r2), on2=sin((rr-f2*0.42)*46.0)*smoothstep(0.09,0.0,abs(rr-f2*0.42))*(1.0-f2); gt+=r2/max(rr,0.02)*on2; } nA=normalize(nA+vec3(gt.x,0.0,gt.y)*0.32*(1.0-smoothstep(20.0,45.0,dist))); }
            nW=normalize(mix(nW,nA,charco)); col=mix(col,uBarroC*0.42,charco); rug=mix(rug,0.045,charco); oc=mix(oc,1.0,charco); }
          #ifdef LAVA
          { float lv=ctl.a*smoothstep(0.75,0.93,ny), fl=uTiempo*0.045; vec2 q=xz*0.32; float a=fbm2(q+vec2(fl,-fl*0.6)), costra=smoothstep(0.42,0.62,fbm2(q*1.35+a*1.6+vec2(-fl,fl*0.7))+(1.0-lv)*0.55);
            vec3 brasa=mix(vec3(5.2,1.05,0.1),vec3(9.0,3.4,0.6),smoothstep(0.5,0.25,a)); col=mix(col,vec3(0.02),lv); totalEmissiveRadiance+=brasa*(1.0-costra)*smoothstep(0.45,0.7,lv)*(0.85+0.15*sin(uTiempo*1.3+xz.x*0.1));
}
          #endif
          // La normal variable en un píxel aumenta la rugosidad: evita destellos.
          vec3 dN=fwidth(nW); rug=clamp(sqrt(rug*rug+min(dot(dN,dN)*0.5,0.18)),0.04,1.0);
          diffuseColor.rgb=col; aoM=oc*mix(1.0,0.75,max(0.0,-rod)*0.8);`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rug;')
          .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize((viewMatrix*vec4(nW,0.0)).xyz); vec3 nonPerturbedNormal = normal;')
          .replace('#include <normal_fragment_maps>', '');
      },
    });
    this.mat.defines ??= {};
    if (tema.estratos) this.mat.defines.ESTRATOS = 1;
    if (idTema === 'caldera') this.mat.defines.LAVA = 1;

    this.grupo = new THREE.Group(); this.n = n;
    const lleno = anillo(n, 0, 0, false); this.huecos = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, z]) => anillo(n, x, z, true));
    this.niveles = [];
    for (let l = 0; l < (n >= 128 ? 7 : 8); l++) {
      const m = new THREE.Mesh(l ? this.huecos[0] : lleno, this.mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 1; // el suelo es lo más caro: se pinta al final, solo donde nada lo tapa
      m.userData.paso = 0.25 * 2 ** l; this.niveles.push(m); this.grupo.add(m);
    }
    this.lleno = lleno; this.altura = altura; this.luz = tl;
  }

  actualizar(x, z) {
    let ax = 0, az = 0, ap = 0;
    this.niveles.forEach((m, l) => {
      const p = m.userData.paso, cx = Math.floor(x / (2 * p)) * 2 * p, cz = Math.floor(z / (2 * p)) * 2 * p;
      if (l) m.geometry = this.huecos[(Math.round((ax - cx) / p) & 1) | ((Math.round((az - cz) / p) & 1) << 1)];
      m.matrix.makeScale(p, 1, p).setPosition(cx, 0, cz); m.matrixWorld.copy(m.matrix);
      ax = cx; az = cz; ap = p;
    });
    return ap;
  }

  liberar() { this.mat.dispose(); this.lleno.dispose(); this.huecos.forEach((g) => g.dispose()); this.altura.dispose(); this.luz.dispose(); this.control.dispose(); this.normales.dispose(); }
}
