// Todo el sonido se sintetiza: motores, firme, golpes, agua, explosiones y una base musical.
import { limitar } from '../util.js';

export class Sonido {
  constructor() { this.vol = { efectos: 0.8, musica: 0.45 }; this.voces = []; }

  /** El navegador exige un gesto del usuario para arrancar el audio. */
  async iniciar() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const C = window.AudioContext ?? window.webkitAudioContext; if (!C) return; const x = (this.ctx = new C({ latencyHint: 'interactive' }));
    const com = x.createDynamicsCompressor(); com.threshold.value = -14; com.ratio.value = 5; com.connect(x.destination); this.fx = x.createGain(); this.mu = x.createGain(); this.fx.connect(com); this.mu.connect(com); this.volumen();
    const n = x.sampleRate * 2, b = (this.ruidoB = x.createBuffer(1, n, x.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.capas = { viento: this.#capa('bandpass', 500, 0.5), firme: this.#capa('lowpass', 420, 0.7), lodo: this.#capa('bandpass', 260, 0.9), grava: this.#capa('highpass', 2200, 0.6), agua: this.#capa('bandpass', 1400, 0.5), turbo: this.#capa('bandpass', 700, 0.8), lluvia: this.#capa('highpass', 1500, 0.4), goteo: this.#capa('bandpass', 380, 0.5) };
    this.llover(this.llueve);
    try { await x.audioWorklet.addModule(new URL('./motor.worklet.js', import.meta.url)); this.conMotor = true; } catch (e) { console.warn('Sin sonido de motor', e); }
    if (this.pend) this.motores(this.pend);
  }
  volumen(v) { Object.assign(this.vol, v); if (!this.ctx) return; const t = this.ctx.currentTime; this.fx.gain.setTargetAtTime(this.callado ? 0 : this.vol.efectos, t, 0.05); this.mu.gain.setTargetAtTime(this.vol.musica * (this.callado ? 0.35 : 0.6), t, 0.1); }
  callar(si) { this.callado = si; this.volumen(); }

  #ruido() { const s = this.ctx.createBufferSource(); s.buffer = this.ruidoB; s.loop = true; s.loopStart = Math.random(); return s; }
  #capa(tipo, f, q) { const x = this.ctx, s = this.#ruido(), fl = x.createBiquadFilter(), g = x.createGain(); fl.type = tipo; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.fx); s.start(0, Math.random()); return { fl, g }; }

  /** Una voz para el jugador y tres que se reparten los rivales más cercanos. */
  motores(vehs) {
    this.pend = vehs; if (!this.conMotor) return; this.pararMotores(); const x = this.ctx;
    const voz = (v) => { const n = new AudioWorkletNode(x, 'motor-lodo', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: v.f.motor }), g = x.createGain(), p = x.createStereoPanner(), l = x.createBiquadFilter(); l.type = 'lowpass'; g.gain.value = 0; n.connect(l).connect(g).connect(p).connect(this.fx); return { v, n, g, p, l }; };
    this.voces = vehs.map(voz);
  }
  pararMotores() { for (const o of this.voces) { o.n.port.postMessage(0); o.p.disconnect(); } this.voces = []; }
  parar() { this.pend = null; if (!this.ctx) return; this.pararMotores(); for (const c of Object.values(this.capas)) c.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08); }

  actualizar(yo, camara) {
    if (!this.ctx) return; const t = this.ctx.currentTime, S = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k), e = camara.matrixWorld.elements, vel = yo.rapidez;
    const orden = this.voces.map((o) => { const c = o.v.com, dx = c[0] - e[12], dy = c[1] - e[13], dz = c[2] - e[14]; o.d = Math.hypot(dx, dy, dz); o.x = (dx * e[0] + dy * e[1] + dz * e[2]) / (o.d + 0.1); o.dop = 1 - limitar((dx * (o.v.v[0] - yo.v[0]) + dy * (o.v.v[1] - yo.v[1]) + dz * (o.v.v[2] - yo.v[2])) / (o.d + 1) / 340, -0.15, 0.15); return o; }).sort((a, b) => a.d - b.d); let n = 0;
    for (const o of orden) { const mio = o.v === yo; let g = mio ? 0.34 : n++ < 4 ? 0.62 / (1 + o.d * 0.13) : 0; if (o.v.roto) g = 0; S(o.g.gain, g); S(o.n.parameters.get('rpm'), o.v.rpm * (mio ? 1 : o.dop)); S(o.n.parameters.get('carga'), limitar(o.v.carga * (o.v.lanzado ? 1.2 : 0.9), 0, 1)); S(o.p.pan, mio ? 0 : limitar(o.x, -0.9, 0.9)); S(o.l.frequency, mio ? 9000 : 9000 / (1 + o.d * 0.045)); }
    let ba = 0, de = 0, ag = 0, to = 0; for (const r of yo.ruedas) if (r.toca) { to++; ba += r.barro; de += Math.min(12, r.desliza); ag = Math.max(ag, r.agua, r.charco * 0.6); } const k = 1 / yo.ruedas.length; ba *= k; de *= k; to *= k; const c = this.capas, u = limitar(vel / 40, 0, 1.2);
    S(c.viento.g.gain, u * u * 0.16 + (yo.enAire ? 0.05 : 0)); S(c.viento.fl.frequency, 350 + u * 700); S(c.firme.g.gain, to * u * 0.42 * (1 - ba * 0.4)); S(c.firme.fl.frequency, 160 + u * 420); S(c.lodo.g.gain, to * ba * (u * 0.55 + de * 0.06)); S(c.lodo.fl.frequency, 200 + de * 45 + u * 260); S(c.grava.g.gain, to * (1 - ba) * (u * 0.03 + de * 0.014)); S(c.agua.g.gain, ag * u * 0.75); S(c.turbo.g.gain, yo.lanzado ? 0.3 : 0, 0.07); S(c.turbo.fl.frequency, yo.lanzado ? 1150 : 450, 0.2);
  }

  #golpe({ f = 100, f1 = 40, dur = 0.3, v = 0.6, ruido = 0.4, corte = 900, tipo = 'sine', pan = 0, t = 0, sal = this.fx }) {
    if (!this.ctx) return; const x = this.ctx, a = x.currentTime + t, p = x.createStereoPanner(); p.pan.value = pan; p.connect(sal);
    if (v) { const o = x.createOscillator(), g = x.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, a); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), a + dur); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(0.001, a + dur); o.connect(g).connect(p); o.start(a); o.stop(a + dur); }
    if (ruido) { const s = this.#ruido(), l = x.createBiquadFilter(), g = x.createGain(); l.type = 'lowpass'; l.frequency.setValueAtTime(corte, a); l.frequency.exponentialRampToValueAtTime(Math.max(60, corte * 0.2), a + dur); g.gain.setValueAtTime(ruido, a); g.gain.exponentialRampToValueAtTime(0.001, a + dur); s.connect(l).connect(g).connect(p); s.start(a, Math.random()); s.stop(a + dur); }
  }
  llover(si) { this.llueve = si; if (!this.ctx) return; const t = this.ctx.currentTime; this.capas.lluvia.g.gain.setTargetAtTime(si ? 0.075 : 0, t, 0.6); this.capas.goteo.g.gain.setTargetAtTime(si ? 0.06 : 0, t, 0.6); }
  trueno(t = 0) { this.#golpe({ f: 70, f1: 26, dur: 2.6, v: 0.32, ruido: 0.5, corte: 420, t }); this.#golpe({ f: 0.1, dur: 1.4, v: 0, ruido: 0.28, corte: 900, t: t + 0.25 }); }
  carril() { this.#golpe({ f: 180, f1: 920, dur: 0.42, v: 0.16, ruido: 0.3, corte: 5200, tipo: 'sawtooth' }); }
  aterriza(g) { this.#golpe({ f: 95, f1: 32, dur: 0.26 + g * 0.1, v: 0.45 * g, ruido: 0.4 * g, corte: 700 }); this.#golpe({ f: 210, f1: 120, dur: 0.09, v: 0.14 * g, ruido: 0.12 * g, corte: 3000, t: 0.02 }); }
  choque(g, pan = 0) { this.#golpe({ f: 170, f1: 55, dur: 0.22, v: 0.4 * g, ruido: 0.6 * g, corte: 3600, pan, tipo: 'triangle' }); }
  explota(d) { const g = limitar(1.3 / (1 + d * 0.05), 0, 1); this.#golpe({ f: 85, f1: 24, dur: 1.5, v: 0.9 * g, ruido: 0.95 * g, corte: 1900 }); this.#golpe({ f: 0.1, dur: 0.5, v: 0, ruido: 0.6 * g, corte: 6000 }); }
  cuenta(n) { this.#golpe({ f: n ? 392 : 784, f1: n ? 390 : 780, dur: n ? 0.28 : 0.8, v: 0.3, ruido: 0, tipo: 'square' }); }
  toque() { this.#golpe({ f: 240, f1: 170, dur: 0.05, v: 0.12, ruido: 0.05, corte: 2400, tipo: 'triangle' }); }

  /** Secuenciador: batería, bajo distorsionado y acordes de quinta. */
  musica(si) {
    clearInterval(this.reloj); this.reloj = null; if (!si || !this.ctx) return; const x = this.ctx, paso = 60 / 148 / 4; let i = 0, t = x.currentTime + 0.1;
    if (!this.dist) { this.dist = x.createWaveShaper(); const c = new Float32Array(1024); for (let k = 0; k < 1024; k++) c[k] = Math.tanh((k / 512 - 1) * 5); this.dist.curve = c; this.dist.oversample = '2x'; this.fil = x.createBiquadFilter(); this.fil.type = 'lowpass'; this.fil.frequency.value = 1500; this.gd = x.createGain(); this.gd.gain.value = 0.2; this.dist.connect(this.fil).connect(this.gd).connect(this.mu); }
    const nota = (f, a, d, v, det = 0) => { const o = x.createOscillator(), g = x.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; g.gain.setValueAtTime(v, a); g.gain.setTargetAtTime(0, a + d * 0.75, 0.02); o.connect(g).connect(this.dist); o.start(a); o.stop(a + d + 0.1); };
    const RAIZ = [41.2, 41.2, 49, 36.7, 41.2, 41.2, 55, 49], B = 'x..x..x.x..x.xx.', K = 'x..x..x...x..x..', K2 = 'x.x...x..x.x..x.', S = '....x.......x..x', S2 = '....x..x.x..x...';
    const da = (fn) => { const r = t - x.currentTime; fn(Math.max(0, r)); };
    this.reloj = setInterval(() => {
      while (t < x.currentTime + 0.25) {
        const s = i % 16, c = Math.floor(i / 16), fr = c % 16, r = RAIZ[c % 8], limpio = fr >= 12 && fr < 14;
        if (!limpio || s % 8 === 0) { if ((c % 2 ? K2 : K)[s] === 'x') da((q) => this.#golpe({ f: 150, f1: 42, dur: 0.17, v: 0.85, ruido: 0.12, corte: 2500, t: q, sal: this.mu })); }
        if ((c % 4 === 3 ? S2 : S)[s] === 'x' && !limpio) da((q) => this.#golpe({ f: 210, f1: 140, dur: 0.16, v: 0.3, ruido: 0.55, corte: 7000, t: q, sal: this.mu, tipo: 'triangle' }));
        if (s % 2 === 0) da((q) => this.#hh(q, s % 4 === 2 ? 0.13 : 0.07));
        if (B[s] === 'x') nota(r * (s === 13 ? 1.5 : 1), t, paso * 1.5, 0.5);
        if (fr >= 4 && !limpio && (s === 0 || s === 6 || s === 11)) for (const m of [2, 3, 4]) { nota(r * m, t, paso * (s === 0 ? 5 : 3), 0.13, 7); nota(r * m, t, paso * (s === 0 ? 5 : 3), 0.13, -8); }
        this.fil.frequency.setTargetAtTime(limpio ? 420 : 1300 + 900 * ((fr % 4) / 4), t, 0.1); t += paso; i++;
      }
    }, 60);
  }
  #hh(t, v) { const x = this.ctx, a = x.currentTime + t, s = this.#ruido(), f = x.createBiquadFilter(), g = x.createGain(); f.type = 'highpass'; f.frequency.value = 7500; g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(0.001, a + 0.05); s.connect(f).connect(g).connect(this.mu); s.start(a, Math.random()); s.stop(a + 0.06); }
}
