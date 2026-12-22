// Síntesis de motor por explosiones: cada cilindro lanza un pulso que resuena en el escape.
class Motor extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'rpm', defaultValue: 1000, minValue: 100, maxValue: 14000, automationRate: 'k-rate' }, { name: 'carga', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor(o) {
    super(); const { cil = 4, tono = 0.6 } = o.processorOptions ?? {}; this.cil = cil; this.fase = Math.random(); this.k = 0; this.env = 0; this.lp = 0; this.lp2 = 0; this.dc = 0; this.r = 0; this.c = 0;
    this.amp = Array.from({ length: cil }, (_, i) => 0.78 + 0.22 * Math.sin(i * 2.4 + 1)); this.jit = 1;
    this.res = [[92 * (0.5 + tono), 5], [215 * (0.5 + tono), 6], [540 * (0.45 + tono), 5], [1350 * (0.5 + tono * 0.7), 3.5]].map(([f, q]) => { const w = (2 * Math.PI * f) / sampleRate, a = Math.sin(w) / (2 * q); return { b: a / (1 + a), a1: (-2 * Math.cos(w)) / (1 + a), a2: (1 - a) / (1 + a), x1: 0, x2: 0, y1: 0, y2: 0 }; });
    this.g = [1.1, 1, 0.75, 0.42]; this.vivo = true; this.port.onmessage = () => { this.vivo = false; };
  }
  process(_, sal, p) {
    const o = sal[0][0]; this.r += (p.rpm[0] - this.r) * 0.35; this.c += (p.carga[0] - this.c) * 0.2; const f = ((this.r / 60) * this.cil) / 2 / sampleRate, c = this.c, cae = Math.exp(-(0.0016 + f * 2.6)), corte = 0.07 + 0.42 * c + this.r / 42000;
    for (let i = 0; i < o.length; i++) {
      this.fase += f * this.jit; if (this.fase >= 1) { this.fase -= 1; this.k = (this.k + 1) % this.cil; this.env = this.amp[this.k] * (0.86 + Math.random() * 0.28) * (0.5 + 0.75 * c); this.jit = 1 + (Math.random() - 0.5) * 0.035; if (c < 0.05 && this.r > 4000 && Math.random() < 0.03) this.env *= 2.6; }
      this.env *= cae; const x = this.env * (1 - this.fase * 1.7) + (Math.random() - 0.5) * this.env * (0.35 + 0.5 * c); let y = x * 0.35;
      for (let j = 0; j < 4; j++) { const q = this.res[j], v = q.b * (x - q.x2) - q.a1 * q.y1 - q.a2 * q.y2; q.x2 = q.x1; q.x1 = x; q.y2 = q.y1; q.y1 = v; y += v * this.g[j] * 2.1; }
      this.lp += (y - this.lp) * corte; this.lp2 += (this.lp - this.lp2) * Math.min(1, corte * 1.7); this.dc += (this.lp2 - this.dc) * 0.0008; o[i] = Math.tanh((this.lp2 - this.dc) * (1.5 + 1.5 * c)) * 0.8;
    }
    return this.vivo;
  }
}
registerProcessor('motor-lodo', Motor);
