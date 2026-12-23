// Cielo fotográfico horneado en un cubo HDR, con el sol y el relieve lejano encima. También da la luz ambiente.
import * as THREE from 'three';
import { RUIDO } from './comun.js';
import { imagen } from './cargar.js';

const FRAG = /* glsl */ `
varying vec3 vDir; uniform vec3 uSolD, uSolC, uMedio, uHor, uSuelo; uniform float uDisco, uVolcan, uSolU, uSolA, uGan, uSolE, uSolF; uniform float uLlano, uCubre; uniform vec3 uGris; uniform vec3 uTin; uniform sampler2D tCielo;
${RUIDO}
vec3 foto(vec3 d){ float u=uSolU-(atan(d.x,d.z)-uSolA)/6.2831853, el=asin(clamp(d.y,-1.0,1.0))/3.1415927; el=el<uSolE?el*uSolF/uSolE:uSolF+(el-uSolE)*(0.5-uSolF)/(0.5-uSolE); float v=(0.5-el)/0.53; vec3 e=textureLod(tCielo,vec2(fract(u),1.0-clamp(v,0.001,0.985)),0.0).rgb; return (exp2(e*9.5868)-1.0)/24.0*uGan*uTin; }
void main(){
  vec3 d=normalize(vDir); float y=d.y, m=max(dot(d,uSolD),0.0);
  vec3 c=min(foto(d),vec3(14.0)); vec3 hor=foto(normalize(vec3(d.x,0.045,d.z)));
  // Tormenta: un techo de nubes bajas, más claro hacia el horizonte.
  if(uCubre>0.0){ vec2 n=d.xz/(0.16+max(y,0.0)); float a=fbm2(n*0.9+3.0), b=fbm2(n*2.3+a*1.6+11.0); vec3 g=uGris*mix(1.35,0.38,smoothstep(0.28,0.72,a*0.6+b*0.4))*mix(1.25,0.8,smoothstep(0.0,0.6,y)); c=mix(c,g,uCubre); hor=mix(hor,uGris*1.3,uCubre); }
  // Sierras lejanas en la bruma.
  float az=atan(d.x,d.z); vec2 q=vec2(cos(az),sin(az));
  float r1=0.022+0.055*fbm2(q*4.0+7.0)+0.012*fbm2(q*19.0), r2=0.008+0.035*fbm2(q*7.0+31.0)+0.008*fbm2(q*33.0);
  if(uLlano>0.5){ r1=-0.004+0.012*smoothstep(0.55,0.8,fbm2(q*3.0+7.0)); r2=-0.02; }
  hor=min(mix(hor,uHor,0.45*(1.0-uCubre)),vec3(3.0)); vec3 lej=mix(hor,uMedio*0.6,0.4);
  c=mix(c,mix(lej,hor,0.4)*0.86,smoothstep(0.0025,-0.0025,y-r1)); c=mix(c,mix(lej,hor,0.2)*0.62,smoothstep(0.0025,-0.0025,y-r2));
  if(uVolcan>0.5){ float da=abs(atan(sin(az-2.3),cos(az-2.3))), perf=0.27-da*0.62+0.012*fbm2(vec2(az*14.0,2.0)); perf=min(perf,0.215+0.012*vr2(vec2(az*60.0)));
    vec3 vc=hor*0.10+vec3(0.02,0.012,0.02); float col=smoothstep(0.03,0.0,abs(da-0.028*sin(y*40.0)-0.02)-0.004)*smoothstep(0.02,0.2,y); vc+=vec3(3.4,0.62,0.09)*col*0.8;
    c+=vec3(1.7,0.34,0.08)*exp(-length(vec2(da*1.1,y-0.25))*11.0); c=mix(c,vc,smoothstep(0.004,-0.004,y-perf)); }
  c=mix(c,uSuelo,smoothstep(0.004,-0.06,y));
  c+=uDisco*uSolC*(smoothstep(0.99985,0.99993,m)*26.0+pow(m,1400.0)*2.2)*smoothstep(-0.01,0.02,y);
  gl_FragColor=vec4(c,1.0);
}`;

export async function crearCielo(renderer, tema, sol, idTema, tam = 1024, lluvia = 0) {
  const cielo = await imagen(`cielo/${idTema}.webp`, { dato: true, aniso: 1 }); cielo.generateMipmaps = false; cielo.minFilter = THREE.LinearFilter; cielo.wrapS = THREE.RepeatWrapping;
  const v = (c) => ({ value: new THREE.Vector3(...c) });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fragmentShader: FRAG,
    vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    uniforms: { uSolD: { value: sol }, uSolC: v(tema.sol.map((c) => c * tema.solFuerza)), uMedio: v(tema.medio), uHor: v(tema.horizonte), uSuelo: v(tema.suelo), uCubre: { value: lluvia }, uGris: v(tema.gris ?? [0.4, 0.45, 0.5]), uDisco: { value: idTema === 'caldera' || lluvia ? 0 : 1 }, tCielo: { value: cielo }, uSolU: { value: tema.cieloSol }, uSolE: { value: Math.asin(sol.y) / Math.PI }, uSolF: { value: tema.cieloAltura ? tema.cieloAltura / 180 : Math.asin(sol.y) / Math.PI }, uLlano: { value: tema.horizonteLlano ? 1 : 0 }, uSolA: { value: Math.atan2(sol.x, sol.z) }, uGan: { value: tema.cieloGanancia }, uTin: v(tema.cieloTinte), uVolcan: { value: idTema === 'caldera' ? 1 : 0 } },
  });
  const caja = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat), escena = new THREE.Scene(); escena.add(caja);
  const fondo = new THREE.WebGLCubeRenderTarget(tam, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(0.1, 10, fondo).update(renderer, escena);
  mat.uniforms.uDisco.value = 0;
  const paraLuz = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(0.1, 10, paraLuz).update(renderer, escena);
  const pm = new THREE.PMREMGenerator(renderer), amb = pm.fromCubemap(paraLuz.texture);
  // Cielo muy borroso para teñir el aire: a lo lejos, las cosas toman el color de lo que tienen detrás.
  const bruma = new THREE.WebGLCubeRenderTarget(16, { type: THREE.HalfFloatType }); new THREE.CubeCamera(0.1, 10, bruma).update(renderer, escena);
  cielo.dispose(); paraLuz.dispose(); pm.dispose(); mat.dispose(); caja.geometry.dispose();
  return { fondo: fondo.texture, ambiente: amb.texture, bruma: bruma.texture, liberar() { bruma.dispose(); fondo.dispose(); amb.dispose(); } };
}
