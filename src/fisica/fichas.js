// Fichas técnicas de los vehículos. Unidades del SI.
// Ejes locales: +z delante, +x izquierda, +y arriba. El origen está en el suelo, bajo el centro.
const eje = (z, x, radio, ancho, extra) => [1, -1].map((s) => ({ x: x * s, z, radio, ancho, ...extra }));

// Base física de cada clase. Los modelos concretos están más abajo, en MODELOS.
const BASES = [
  {
    id: 'moto', nombre: 'Avispa', clase: 'Moto de cross', masa: 205, cdg: [0, 0.62, -0.02], inercia: [46, 38, 20],
    descripcion: 'La más ágil. Cualquier golpe te tira.',
    ruedas: [
      { x: 0, z: 0.74, radio: 0.35, ancho: 0.1, dirige: 1, tira: 0 },
      { x: 0, z: -0.72, radio: 0.33, ancho: 0.13, dirige: 0, tira: 1, mano: 1 },
    ],
    dosRuedas: true, recorrido: 0.32, hundida: 0.33, compresion: 0.42, extension: 0.6, barra: 0,
    par: 76, rpm: [1900, 11500], marchas: [22, 15.5, 11.6, 9.2, 7.6], freno: 520, giro: 0.62,
    agarre: 1.05, barro: 0.82, crr: 0.7, cda: 0.62, turbo: 4.6, cajas: [[0, 0.72, 0, 0.16, 0.3, 0.72], [0, 1.2, -0.1, 0.2, 0.3, 0.25]],
    camara: [4.6, 1.75], vmax: 41, aguante: 9.8, motor: { cil: 1, tono: 1 },
    datos: { velocidad: 0.78, aceleracion: 0.95, barro: 0.35, resistencia: 0.12 },
  },
  {
    id: 'quad', nombre: 'Garrapata', clase: 'Quad', masa: 370, cdg: [0, 0.48, -0.02], inercia: [95, 110, 52],
    descripcion: 'Nervioso y ligero. Salta más de lo que debería.',
    ruedas: [...eje(0.66, 0.47, 0.29, 0.2, { dirige: 1, tira: 0 }), ...eje(-0.62, 0.45, 0.28, 0.27, { dirige: 0, tira: 1, mano: 1 })],
    recorrido: 0.3, hundida: 0.35, compresion: 0.42, extension: 0.62, barra: 0.25,
    par: 98, rpm: [1800, 10500], marchas: [21, 14.6, 10.8, 8.5, 7], freno: 760, giro: 0.6,
    agarre: 1.02, barro: 0.9, crr: 0.75, cda: 0.75, turbo: 4.4, cajas: [[0, 0.56, 0, 0.42, 0.17, 0.78], [0, 1.0, -0.12, 0.24, 0.32, 0.28]],
    camara: [4.8, 1.8], vmax: 39, aguante: 10.2, motor: { cil: 1, tono: 0.85 },
    datos: { velocidad: 0.72, aceleracion: 0.88, barro: 0.48, resistencia: 0.2 },
  },
  {
    id: 'buggy', nombre: 'Coyote', clase: 'Buggy', masa: 820, cdg: [0, 0.5, -0.16], inercia: [760, 900, 270],
    descripcion: 'Motor detrás, morro ligero y suspensión larguísima.',
    ruedas: [...eje(1.32, 0.86, 0.38, 0.24, { dirige: 1, tira: 0 }), ...eje(-1.12, 0.86, 0.43, 0.34, { dirige: 0, tira: 1, mano: 1 })],
    recorrido: 0.46, hundida: 0.36, compresion: 0.4, extension: 0.6, barra: 0.3,
    par: 330, rpm: [1300, 8000], marchas: [15.5, 10.4, 7.6, 5.9, 4.8], freno: 1900, giro: 0.56,
    agarre: 1.0, barro: 0.98, crr: 0.95, cda: 1.05, turbo: 4, cajas: [[0, 0.62, 0, 0.58, 0.24, 1.5], [0, 1.18, -0.2, 0.5, 0.34, 0.6]],
    camara: [6.4, 2.25], vmax: 45, aguante: 10.2, motor: { cil: 4, tono: 0.8 },
    datos: { velocidad: 0.86, aceleracion: 0.82, barro: 0.58, resistencia: 0.4 },
  },
  {
    id: 'rally', nombre: 'Lince', clase: 'Coche de rally', masa: 1280, cdg: [0, 0.46, 0.04], inercia: [1750, 1950, 430],
    descripcion: 'El más rápido en seco. El barro hondo lo ahoga.',
    ruedas: [...eje(1.28, 0.78, 0.34, 0.24, { dirige: 1, tira: 0.45 }), ...eje(-1.26, 0.78, 0.34, 0.24, { dirige: 0, tira: 0.55, mano: 1 })],
    recorrido: 0.32, hundida: 0.34, compresion: 0.45, extension: 0.65, barra: 0.45,
    par: 560, rpm: [1100, 7600], marchas: [13.8, 9.4, 6.9, 5.4, 4.3], freno: 2900, giro: 0.56,
    agarre: 1.1, barro: 0.84, crr: 1.05, cda: 0.95, turbo: 3.6, cajas: [[0, 0.62, 0, 0.82, 0.26, 1.95], [0, 1.12, -0.25, 0.62, 0.28, 0.95]],
    camara: [6.5, 2.2], vmax: 49, aguante: 10.2, motor: { cil: 4, tono: 0.62 },
    datos: { velocidad: 1, aceleracion: 0.85, barro: 0.36, resistencia: 0.45 },
  },
  {
    id: 'trofeo', nombre: 'Coloso', clase: 'Trophy truck', masa: 2150, cdg: [0, 0.68, -0.05], inercia: [4300, 4700, 1250],
    descripcion: 'Ochocientos caballos y medio metro de suspensión.',
    ruedas: [...eje(1.6, 0.97, 0.48, 0.34, { dirige: 1, tira: 0 }), ...eje(-1.52, 0.97, 0.5, 0.36, { dirige: 0, tira: 1, mano: 1 })],
    recorrido: 0.6, hundida: 0.36, compresion: 0.42, extension: 0.62, barra: 0.32,
    par: 1050, rpm: [900, 7000], marchas: [14, 9.6, 7.1, 5.6, 4.6], freno: 6200, giro: 0.55,
    agarre: 1.02, barro: 1.03, crr: 1, cda: 1.7, turbo: 3.6, cajas: [[0, 0.92, 0, 0.88, 0.3, 2.35], [0, 1.52, 0.15, 0.7, 0.32, 0.85]],
    camara: [7.8, 2.9], vmax: 46, aguante: 11.5, motor: { cil: 8, tono: 0.5 },
    datos: { velocidad: 0.88, aceleracion: 0.74, barro: 0.68, resistencia: 0.68 },
  },
  {
    id: 'bestia', nombre: 'Mamut', clase: 'Todoterreno', masa: 2700, cdg: [0, 0.82, 0], inercia: [5200, 5600, 2100],
    descripcion: 'Ruedas enormes y tracción total. El barro es su casa.',
    ruedas: [...eje(1.5, 1.06, 0.68, 0.55, { dirige: 1, tira: 0.5 }), ...eje(-1.45, 1.06, 0.68, 0.55, { dirige: 0.3, tira: 0.5, mano: 1 })],
    recorrido: 0.62, hundida: 0.38, compresion: 0.42, extension: 0.6, barra: 0.35,
    par: 1450, rpm: [800, 6000], marchas: [18, 12.4, 9.2, 7.2, 6], freno: 8200, giro: 0.5,
    agarre: 0.98, barro: 1.28, crr: 1.05, cda: 2.5, turbo: 3.4, cajas: [[0, 1.2, 0, 0.92, 0.32, 2.05], [0, 1.85, -0.1, 0.76, 0.36, 0.85]],
    camara: [8.2, 3.3], vmax: 41, aguante: 12.5, motor: { cil: 8, tono: 0.42 },
    datos: { velocidad: 0.7, aceleracion: 0.68, barro: 1, resistencia: 0.82 },
  },
  {
    id: 'camion', nombre: 'Titán', clase: 'Camión', masa: 6800, cdg: [0, 1.0, 0.1], inercia: [23000, 24500, 5400],
    descripcion: 'Casi siete toneladas. Los demás se apartan o se aplastan.',
    ruedas: [...eje(2.15, 1.05, 0.56, 0.36, { dirige: 1, tira: 0 }), ...eje(-1.35, 1.03, 0.56, 0.52, { dirige: 0, tira: 0.5, mano: 1 }), ...eje(-2.55, 1.03, 0.56, 0.52, { dirige: 0, tira: 0.5, mano: 1 })],
    recorrido: 0.46, hundida: 0.42, compresion: 0.5, extension: 0.68, barra: 0.55,
    par: 4300, rpm: [650, 3600], marchas: [15.5, 11, 8, 6, 4.7, 3.8], freno: 15500, giro: 0.52,
    agarre: 0.96, barro: 1.14, crr: 1, cda: 4.4, turbo: 3.2, cajas: [[0, 1.05, 0, 1.05, 0.32, 3.1], [0, 2.1, 1.35, 1.1, 0.85, 1.05]],
    camara: [10.8, 4.4], vmax: 40, aguante: 13, motor: { cil: 6, tono: 0.3 },
    datos: { velocidad: 0.66, aceleracion: 0.5, barro: 0.8, resistencia: 1 },
  },
];


export const CLASES = [
  { id: 'moto', nombre: 'Motos', base: 'moto' }, { id: 'quad', nombre: 'Quads', base: 'quad' }, { id: 'buggy', nombre: 'Buggies', base: 'buggy' }, { id: 'rally', nombre: 'Rally', base: 'rally' },
  { id: 'trofeo', nombre: 'Trophy trucks', base: 'trofeo' }, { id: 'bestia', nombre: 'Todoterrenos', base: 'bestia' }, { id: 'camion', nombre: 'Camiones', base: 'camion' },
];

// Cada modelo cambia sobre la base de su clase: k multiplica (par, vmax, agarre, barro, masa, recorrido, aguante, turbo)
// y `cola` baja el agarre trasero: cuanto menor, más fácil es que derrape al dar gas.
const M = (clase, id, nivel, nombre, descripcion, k = {}, mas = {}) => ({ clase, id, nivel, nombre, descripcion, k, mas });
const ruedas4 = (xd, rd, zd, xt, rt, zt, ad, at, tira = [0, 1]) => [...eje(zd, xd, rd, ad, { dirige: 1, tira: tira[0] }), ...eje(zt, xt, rt, at, { dirige: 0, tira: tira[1], mano: 1 })];
export const MODELOS = [
  M('moto', 'moto125', 1, 'Mosquito 125', 'Dos tiempos. Pesa nada y perdona poco.', { par: 0.82, vmax: 0.92, masa: 0.93, agarre: 1.02 }, { motor: { cil: 1, tono: 1.35 }, rpm: [2200, 12600] }),
  M('moto', 'moto250', 3, 'Avispa 250', 'La equilibrada: entra en curva sola.', { agarre: 1.05 }),
  M('moto', 'moto450', 8, 'Avispón 450', 'Doble escape y par de sobra. Sujétala al salir de curva.', { par: 1.22, vmax: 1.07, cola: 0.93, aguante: 1.05 }, { motor: { cil: 1, tono: 0.8 } }),
  M('moto', 'motoraid', 12, 'Duna 700', 'De raid: pesada, estable y la más rápida en recta.', { par: 1.3, vmax: 1.15, masa: 1.22, agarre: 0.97, barro: 1.08, aguante: 1.25 }, { motor: { cil: 2, tono: 0.7 } }),
  M('quad', 'quad400', 1, 'Garrapata 400', 'Pequeño, saltarín y muy noble.', { par: 0.9, vmax: 0.95 }),
  M('quad', 'quad4x4', 5, 'Escorpión 4×4', 'Tracción total y portabultos. En barro no se para.', { par: 1.08, vmax: 0.92, masa: 1.25, barro: 1.22, aguante: 1.2 }, { cuatro: [0.45, 0.55] }),
  M('quad', 'quad700', 9, 'Alacrán 700', 'Más ancho y con mucho más motor.', { par: 1.3, vmax: 1.08, agarre: 1.05, cola: 0.94 }),
  M('buggy', 'coyote', 1, 'Coyote', 'Tubos, un V8 detrás y suspensión larguísima.', { cola: 0.95 }),
  M('buggy', 'escarabajo', 4, 'Escarabajo', 'Clásico de las bajas. Corto, juguetón y duro.', { par: 0.88, vmax: 0.94, masa: 0.95, aguante: 1.12, cola: 0.9 }, { ruedas: ruedas4(0.82, 0.38, 1.24, 0.84, 0.43, -1.06, 0.24, 0.34) }),
  M('buggy', 'chacal', 10, 'Chacal', 'Biplaza moderno de tracción total. Se agarra a todo.', { par: 1.16, vmax: 1.05, masa: 1.12, agarre: 1.06, barro: 1.12 }, { cuatro: [0.4, 0.6] }),
  M('rally', 'lince', 1, 'Lince', 'Compacto de tracción total. Fácil y rapidísimo en seco.', { par: 0.94, vmax: 0.97 }),
  M('rally', 'gato', 6, 'Gato Montés', 'Grupo B: ligero, turbo brutal y la trasera siempre viva.', { par: 1.16, masa: 0.86, cola: 0.86, aguante: 0.9 }, { ruedas: ruedas4(0.79, 0.34, 1.24, 0.79, 0.34, -1.18, 0.24, 0.26, [0.3, 0.7]), motor: { cil: 5, tono: 0.7 } }),
  M('rally', 'halcon', 9, 'Halcón', 'Berlina larga: estable a fondo y preciosa de lado.', { par: 1.1, vmax: 1.06, masa: 1.04, cola: 0.93 }, { ruedas: ruedas4(0.78, 0.34, 1.34, 0.78, 0.34, -1.32, 0.24, 0.24, [0.42, 0.58]) }),
  M('rally', 'nomada', 13, 'Nómada', 'Prototipo de raid. Velocidad de rally y ruedas de todoterreno.', { par: 1.5, vmax: 1.02, masa: 1.45, barro: 1.3, recorrido: 1.35, aguante: 1.2 }, { ruedas: ruedas4(0.84, 0.46, 1.4, 0.84, 0.46, -1.32, 0.3, 0.3, [0.45, 0.55]), cdg: [0, 0.62, 0.02], cajas: [[0, 0.88, 0, 0.88, 0.3, 2], [0, 1.48, -0.4, 0.66, 0.3, 1]], camara: [7.2, 2.7], motor: { cil: 6, tono: 0.55 } }),
  M('trofeo', 'centella', 1, 'Centella', 'Ligera y noble. La escuela de los trophy trucks.', { par: 0.82, vmax: 0.95, masa: 0.82, agarre: 1.03 }),
  M('trofeo', 'coloso', 5, 'Coloso', 'Ochocientos caballos y medio metro de suspensión.', { cola: 0.95 }),
  M('trofeo', 'ranchera', 11, 'Ranchera', 'Doble cabina con mil caballos. En los saltos no hay otra igual.', { par: 1.24, vmax: 1.07, masa: 1.12, recorrido: 1.08, aguante: 1.12, cola: 0.92 }),
  M('bestia', 'cabra', 1, 'Cabra', 'Descapotado, corto y trepador.', { par: 0.82, vmax: 0.98, masa: 0.78, agarre: 1.04, aguante: 0.92 }, { ruedas: ruedas4(0.98, 0.62, 1.32, 0.98, 0.62, -1.18, 0.46, 0.46, [0.5, 0.5]), cdg: [0, 0.76, 0], cajas: [[0, 1.12, 0, 0.8, 0.28, 1.7], [0, 1.7, -0.1, 0.62, 0.34, 0.6]] }),
  M('bestia', 'mamut', 4, 'Mamut', 'Ruedas enormes. El barro es su casa.', {}),
  M('bestia', 'acorazado', 10, 'Acorazado', 'Tres toneladas y media. Aparta a cualquiera.', { par: 1.36, vmax: 1.04, masa: 1.3, barro: 1.03, aguante: 1.25 }, { ruedas: ruedas4(1.08, 0.66, 1.52, 1.08, 0.66, -1.42, 0.52, 0.52, [0.5, 0.5]), cajas: [[0, 1.22, 0, 1.06, 0.33, 2.12], [0, 1.84, -0.6, 0.9, 0.32, 1.2]] }),
  M('camion', 'siroco', 2, 'Siroco', 'Camión de raid 4×4: corto, alto y ágil para lo que pesa.', { par: 0.98, vmax: 1.04, masa: 0.86, barro: 1.05 }, { ruedas: ruedas4(1.04, 0.6, 1.75, 1.04, 0.6, -1.75, 0.42, 0.42, [0.45, 0.55]), cdg: [0, 1.05, 0.05], cajas: [[0, 1.1, 0, 1.08, 0.32, 2.7], [0, 2.1, 0, 1.1, 0.72, 2.6]], recorrido: 0.52 }),
  M('camion', 'titan', 6, 'Titán', 'El clásico de morro largo. Casi siete toneladas.', {}),
  M('camion', 'rayo', 11, 'Rayo', 'Cabeza tractora de circuito: baja, rápida y ruidosa.', { par: 1.26, vmax: 1.13, masa: 0.88, agarre: 1.07, cola: 0.93 }, { cdg: [0, 0.88, 0.1] }),
  M('camion', 'cantera', 14, 'Cantera', 'Volquete de diez toneladas. No frena: aplasta.', { par: 1.5, vmax: 0.97, masa: 1.48, barro: 1.12, aguante: 1.4 }, { ruedas: [...eje(1.75, 1.04, 0.6, 0.42, { dirige: 1, tira: 0.2 }), ...eje(-1.2, 1.02, 0.6, 0.56, { dirige: 0, tira: 0.4, mano: 1 }), ...eje(-2.45, 1.02, 0.6, 0.56, { dirige: 0, tira: 0.4, mano: 1 })], cajas: [[0, 1.1, 0, 1.12, 0.32, 3], [0, 2.0, -0.2, 1.2, 0.62, 2.9]] }),
];

const topes = { vmax: 49 * 1.02, ace: 0, barro: 1.4, aguante: 18, agarre: 1.14 };
export const VEHICULOS = MODELOS.map(({ clase, id, nivel, nombre, descripcion, k, mas }) => {
  const b = BASES.find((x) => x.id === clase), f = structuredClone(b), pr = (q) => k[q] ?? 1;
  Object.assign(f, { id, clase, nivel, nombre, descripcion, claseNombre: b.clase, inercia: b.inercia.map((x) => x * pr('masa')) });
  for (const q of ['par', 'vmax', 'agarre', 'barro', 'masa', 'recorrido', 'aguante', 'turbo']) f[q] = b[q] * pr(q);
  f.par *= mas.ruedas ? mas.ruedas.at(-1).radio / b.ruedas.at(-1).radio : 1; f.freno *= pr('masa'); f.cola = k.cola ?? 1; Object.assign(f, mas);
  if (mas.cuatro) f.ruedas = f.ruedas.map((r) => ({ ...r, tira: r.z > 0 ? mas.cuatro[0] : mas.cuatro[1] }));
  f.datos = { velocidad: f.vmax / topes.vmax, aceleracion: Math.min(1, (f.par * f.marchas[0]) / f.ruedas.at(-1).radio / f.masa / 34), agarre: (f.agarre - 0.8) / 0.4, barro: f.barro / topes.barro, resistencia: f.aguante / topes.aguante };
  return f;
});

export const ficha = (id) => VEHICULOS.find((v) => v.id === id) ?? VEHICULOS.find((v) => v.clase === id) ?? VEHICULOS[0];
