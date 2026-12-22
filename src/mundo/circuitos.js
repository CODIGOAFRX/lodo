// Definición de los circuitos. Cada punto es [x, z, altura, semiancho].
// Los elementos se colocan por índice de punto: `en: 3.5` es a mitad de camino entre los puntos 3 y 4.
//
// salto      rampa de tierra: sube `alto` en `largo` m; tras `hueco` m recibe una bajada de `llegada` m.
//            Con `vacio: true` el hueco es un tajo de verdad: si no llegas, te caes.
// rampa      rampa construida (metal o madera) de `ancho` m, a `d` (-1..1) del centro. `recepcion` = [distancia, largo, alto].
// puente     tablero recto entre `en` y `a`, de semiancho `ancho`. El terreno de debajo no se toca.
// precipicio cae `fondo` m por el lado indicado (1 izquierda, -1 derecha, 0 los dos).
// pared      el monte sube `alto` m por ese lado.
// barro, vado, baches, lomas: firme.
//
// `cruza: n` centra el puente o el salto en el punto donde el camino corta el tajo n.
//
// tajos: gargantas que cortan el terreno. pozo: cráter.

const salto = (en, largo, alto, hueco, llegada, altoLlegada, mas = {}) => ({ tipo: 'salto', en, largo, alto, hueco, llegada, altoLlegada, foso: 0, ...mas });
const rampa = (en, d, ancho, largo, alto, recepcion, mas = {}) => ({ tipo: 'rampa', en, d, ancho, largo, alto, recepcion, material: 'metal', ...mas });
const tramo = (tipo, en, a, mas = {}) => ({ tipo, en, a, ...mas });

export const CIRCUITOS = [
  {
    id: 'canon', nombre: 'Cañón Rojo', lugar: 'Desierto de mesetas, última hora de la tarde',
    resumen: 'Subes a la meseta por la cornisa, cruzas la garganta y te tiras abajo.',
    semilla: 4021, vueltas: 3, cuestas: { alto: 8, onda: 230, fase: 0.6 }, tema: 'canon', sol: { azimut: 232, altura: 19.6 },
    puntos: [
      [-60, -350, 6, 13], [100, -355, 6, 13], [250, -325, 9, 12], [345, -235, 17, 11], [342, -110, 28, 10], [255, -38, 39, 9.5],
      [160, -92, 48, 9], [55, -148, 57, 9], [-55, -110, 63, 9], [-92, 0, 65, 9], [-22, 88, 64, 9], [95, 146, 60, 10],
      [212, 186, 52, 10], [330, 240, 40, 10], [372, 340, 28, 10], [280, 412, 18, 11], [130, 392, 12, 11], [0, 322, 7, 12],
      [-130, 300, 5, 12], [-250, 350, 13, 11], [-372, 300, 24, 10], [-402, 172, 33, 9.5], [-330, 62, 38, 9.5], [-288, -60, 31, 10],
      [-370, -172, 18, 10], [-380, -290, 8, 11], [-230, -350, 6, 13],
    ],
    tajos: [{ puntos: [[-150, 230], [-20, 175], [45, 112], [120, 40], [215, 60], [330, 90]], ancho: 21, fondo: 46, agua: true }],
    elementos: [
      rampa(1.05, 0.35, 5.5, 9, 2.2, [15, 12, 1.7]),
      tramo('lomas', 1.75, 2.35, { alto: 1, onda: 27 }),
      tramo('precipicio', 3.6, 5.2, { lado: -1, fondo: 26 }), tramo('pared', 3.9, 5.3, { lado: 1, alto: 26 }),
      salto(4.08, 18, 2.2, 9, 24, 1.4),
      tramo('precipicio', 5.6, 6.9, { lado: 0, fondo: 38 }), tramo('precipicio', 7.75, 9.9, { lado: 0, fondo: 38 }),
      salto(6.12, 16, 1.9, 8, 22, 1.2),
      tramo('puente', 10.28, 10.82, { ancho: 5.6, material: 'madera', cruza: 0 }),
      tramo('precipicio', 11.3, 14.2, { lado: 1, fondo: 24 }),
      salto(12.05, 26, 4.2, 12, 44, 2.2, { foso: 2 }),
      salto(13.05, 20, 3, 11, 34, 1.6),
      tramo('barro', 15.3, 17.6, { cantidad: 1 }), tramo('vado', 16.35, 16.62, { fondo: 0.75 }),
      rampa(18.1, 0, 7, 10, 2.7, [18, 14, 2.1]),
      tramo('baches', 18.9, 19.3, { alto: 0.42, onda: 7.5, lado: [-1, 0.1] }),
      tramo('precipicio', 19.7, 23.4, { lado: 1, fondo: 34 }), tramo('pared', 20.2, 22.6, { lado: -1, alto: 30 }),
      salto(21.1, 17, 2.2, 9, 24, 1.4),
      salto(23.15, 24, 4, 12, 44, 2.2, { foso: 1.5 }),
      tramo('barro', 24.4, 25.4, { cantidad: 0.8, lado: [-1, 0.2] }),
      rampa(26.15, -0.35, 5.5, 9, 2.2, [15, 12, 1.7]),
    ],
    alternos: [
      {
        nombre: 'La trocha', riesgo: 0.35, desde: 2.75, hasta: 7.05, // directa y empinada por la ladera
        puntos: [[285, -205, 22, 7], [205, -190, 33, 7], [135, -196, 44, 7]],
        elementos: [salto(1.6, 13, 1.9, 7, 18, 1.1), rampa(2.45, 0, 6, 9, 2.4, [14, 12, 1.8], { material: 'madera' })],
      },
      {
        nombre: 'El vuelo', riesgo: 0.85, desde: 8.9, hasta: 11.98, // salta la garganta
        puntos: [[-55, 48, 65, 8], [22, 56, 65, 8], [92, 63, 65, 8], [160, 108, 59, 8.5]],
        elementos: [tramo('precipicio', 1.6, 5.5, { lado: 0, fondo: 30 }), salto(3.72, 22, 3.4, 20, 34, 0.4, { vacio: true, cruza: 0 })],
      },
      {
        nombre: 'El tobogán', riesgo: 0.7, desde: 11.4, hasta: 17.05, // tres cortados seguidos hasta el valle
        puntos: [[150, 210, 50, 7.5], [128, 278, 34, 8], [72, 322, 18, 8]],
        elementos: [salto(1.95, 14, 1.4, 6, 26, 0.8, { foso: 1 }), salto(3.05, 16, 1.8, 7, 30, 1, { foso: 1.2 })],
      },
    ],
  },
  {
    id: 'valle', nombre: 'Valle Hundido', lugar: 'Bosque de montaña, después de tres días de lluvia',
    resumen: 'Pista forestal colgada del monte, puentes de troncos y barro hasta los ejes.',
    semilla: 777, vueltas: 3, cuestas: { alto: 7.5, onda: 220, fase: 2.1 }, tema: 'valle', sol: { azimut: 140, altura: 46 },
    puntos: [
      [60, 372, 8, 13], [-90, 386, 8, 13], [-240, 350, 13, 11], [-350, 260, 23, 10], [-392, 130, 35, 9], [-330, 10, 47, 9],
      [-210, -30, 57, 9], [-108, 38, 63, 9], [0, 88, 62, 9], [132, 62, 57, 9], [202, -40, 48, 9.5], [150, -150, 37, 10],
      [30, -182, 27, 10], [-90, -232, 19, 11], [-230, -200, 14, 11], [-350, -250, 13, 11], [-340, -372, 18, 10], [-200, -420, 27, 10],
      [-50, -380, 36, 9.5], [92, -400, 42, 9.5], [240, -420, 37, 9.5], [380, -340, 26, 10], [402, -200, 17, 11], [340, -80, 11, 11],
      [380, 60, 13, 11], [402, 200, 17, 11], [330, 320, 12, 12], [200, 366, 8, 13],
    ],
    tajos: [{ puntos: [[170, 290], [100, 190], [66, 78], [78, -20], [58, -110], [-10, -120]], ancho: 24, fondo: 44, agua: true }],
    elementos: [
      tramo('barro', 0, 28, { cantidad: 0.45 }),
      rampa(0.8, 0.3, 6, 10, 2.4, [16, 13, 1.9], { material: 'madera' }),
      tramo('lomas', 1.8, 2.3, { alto: 1.1, onda: 28 }),
      tramo('precipicio', 3.1, 6.6, { lado: 1, fondo: 36 }), tramo('pared', 3.3, 6.4, { lado: -1, alto: 30 }),
      salto(4.1, 16, 1.9, 8, 22, 1.2), tramo('barro', 4.9, 5.7, { cantidad: 0.9 }),
      tramo('puente', 8.24, 8.78, { ancho: 5.6, material: 'madera', cruza: 0 }),
      tramo('precipicio', 9.2, 11.4, { lado: -1, fondo: 26 }),
      salto(10.08, 22, 3.4, 11, 38, 1.8, { foso: 1 }), salto(11.1, 22, 3.2, 11, 38, 1.8, { foso: 1 }),
      tramo('barro', 12.2, 15.6, { cantidad: 1 }), tramo('vado', 12.75, 13.05, { fondo: 0.9 }), tramo('vado', 14.3, 14.62, { fondo: 0.85 }),
      rampa(14.98, 0, 6.5, 10, 2.5, null, { material: 'madera' }),
      tramo('precipicio', 17.2, 21.2, { lado: 1, fondo: 26 }),
      salto(18.12, 17, 2.1, 9, 24, 1.4), salto(20.1, 24, 3.8, 12, 42, 2, { foso: 1.5 }),
      tramo('barro', 21.6, 24.2, { cantidad: 1 }), tramo('vado', 22.75, 23.05, { fondo: 0.7 }),
      rampa(24.3, 0, 7, 10, 2.8, [19, 14, 2.1]), tramo('baches', 25.4, 25.8, { alto: 0.4, onda: 7.5, lado: [-0.2, 1] }),
      rampa(27.1, -0.3, 6, 10, 2.4, [16, 13, 1.9], { material: 'madera' }),
    ],
    alternos: [
      {
        nombre: 'El barranco', riesgo: 0.15, desde: 2.7, hasta: 7.25, // por abajo: barro hondo, sin caídas
        puntos: [[-312, 222, 24, 8], [-258, 146, 38, 8], [-178, 84, 53, 8]],
        elementos: [tramo('barro', 1, 4.4, { cantidad: 1 }), tramo('vado', 1.9, 2.3, { fondo: 0.8 })],
      },
      {
        nombre: 'El hachazo', riesgo: 0.85, desde: 6.0, hasta: 10.6, // vuela sobre el río
        puntos: [[-125, -36, 62, 8], [-40, -32, 63, 8], [36, -31, 63, 8], [118, -46, 56, 8.5]],
        elementos: [tramo('precipicio', 1.8, 5.4, { lado: 0, fondo: 26 }), salto(3.78, 22, 3.6, 22, 34, 0.3, { vacio: true, cruza: 0 })],
      },
      {
        nombre: 'Los troncos', riesgo: 0.5, desde: 16.9, hasta: 21.05, // rampas de madera por el pinar
        puntos: [[-120, -318, 33, 7], [20, -300, 40, 7], [160, -330, 40, 7], [290, -345, 32, 7.5]],
        elementos: [rampa(2.2, 0, 6, 9, 2.3, [15, 12, 1.8], { material: 'madera' }), rampa(3.3, 0, 6, 10, 2.7, [18, 14, 2], { material: 'madera' }), salto(4.4, 18, 2.8, 10, 32, 1.4, { foso: 1 })],
      },
    ],
  },
  {
    id: 'caldera', nombre: 'Caldera', lugar: 'Isla volcánica, anochecer',
    resumen: 'La pista rodea el borde del cráter. A un lado, roca; al otro, lava.',
    semilla: 90210, vueltas: 3, cuestas: { alto: 8, onda: 240, fase: 3.4 }, tema: 'caldera', sol: { azimut: 285, altura: 14 },
    puntos: [
      [-400, 20, 8, 13], [-405, -120, 8, 13], [-360, -260, 15, 11], [-240, -350, 28, 10], [-90, -362, 42, 10], [45, -300, 55, 9],
      [122, -190, 64, 9], [156, -60, 68, 9], [112, 72, 67, 9], [0, 114, 63, 9], [-112, 78, 54, 9], [-206, 48, 42, 9.5],
      [-284, 112, 30, 10], [-240, 214, 19, 11], [-110, 268, 12, 11], [40, 262, 10, 11], [180, 232, 15, 11], [288, 130, 24, 10],
      [322, -30, 34, 10], [332, -205, 39, 10], [404, -282, 34, 10], [458, -185, 26, 10], [446, 0, 18, 10], [434, 170, 12, 11],
      [372, 318, 10, 11], [220, 400, 10, 11], [40, 392, 15, 11], [-130, 382, 17, 11], [-292, 330, 12, 12], [-382, 190, 8, 13],
    ],
    pozo: { x: -2, z: -62, r: 124, fondo: 46 },
    elementos: [
      rampa(0.75, 0.3, 6, 10, 2.5, [17, 13, 1.9]),
      tramo('lomas', 1.8, 2.2, { alto: 1.1, onda: 27 }),
      tramo('precipicio', 2.8, 5.2, { lado: -1, fondo: 30 }),
      salto(3.1, 16, 2, 8, 22, 1.2), salto(4.12, 18, 2.4, 9, 24, 1.5),
      tramo('precipicio', 5.7, 11.2, { lado: 0, fondo: 34 }),
      salto(7.02, 15, 1.7, 7, 20, 1),
      
      tramo('barro', 12.7, 15.7, { cantidad: 0.95 }), tramo('vado', 14.3, 14.6, { fondo: 0.75 }),
      rampa(15.1, 0, 7, 10, 2.7, [18, 14, 2]),
      tramo('precipicio', 17, 19.6, { lado: -1, fondo: 24 }), salto(18.1, 17, 2.1, 9, 24, 1.3),
      salto(21.15, 28, 4.8, 14, 54, 2.2, { foso: 3 }), salto(22.55, 22, 3.3, 12, 40, 1.8, { foso: 1 }),
      tramo('barro', 23.2, 25.2, { cantidad: 1 }), tramo('baches', 25.3, 25.7, { alto: 0.42, onda: 7.5, lado: [-1, 0.2] }),
      rampa(26.2, 0.3, 6, 10, 2.5, [17, 13, 1.9]), rampa(28.15, 0, 7, 11, 3, [20, 15, 2.2]),
    ],
    alternos: [
      {
        nombre: 'El puente roto', riesgo: 0.9, desde: 4.85, hasta: 10.5, // cruza el cráter por un puente sin tramo central
        puntos: [[60, -225, 61, 7], [29, -124, 62, 7], [-2, -23, 62, 7], [-34, 80, 61, 7]],
        elementos: [tramo('puente', 1.38, 2.5, { ancho: 5.2, material: 'metal', lanza: 1.4 }), tramo('puente', 2.635, 3.9, { ancho: 5.8, material: 'metal' })],
      },
      {
        nombre: 'La colada', riesgo: 0.3, desde: 11.7, hasta: 16.1, // junto a la lava
        puntos: [[-170, 128, 27, 7.5], [-50, 186, 17, 7.5], [80, 182, 14, 7.5]],
        elementos: [salto(2.1, 15, 2, 8, 22, 1.2), rampa(3.2, 0, 6, 9, 2.2, [14, 12, 1.7])],
      },
      {
        nombre: 'El cortado', riesgo: 0.65, desde: 18.45, hasta: 22.35, // baja de golpe a la costa
        puntos: [[346, -172, 38, 7.5], [396, -164, 32, 7.5], [434, -92, 24, 8]],
        elementos: [salto(2.15, 16, 1.8, 7, 34, 1, { foso: 1.4 })],
      },
    ],
  },
  {
    id: 'playa', nombre: 'Atolón Perla', lugar: 'Atolón del Pacífico, mediodía',
    resumen: 'Llano y rapidísimo: arena blanca, orilla y espigones de madera sobre la laguna.',
    semilla: 5150, vueltas: 3, tema: 'playa', sol: { azimut: 205, altura: 58 }, mar: 0, cuestas: { alto: 0.7, onda: 150, fase: 1 },
    puntos: [
      [-60, -400, 2.3, 14], [90, -410, 2.3, 14], [230, -370, 1.9, 13], [330, -270, 2.4, 12], [300, -150, 3.2, 12], [390, -50, 2.2, 12],
      [420, 80, 0.3, 13], [360, 200, 1.9, 12], [250, 250, 3, 11], [230, 370, 2.2, 12], [100, 420, 1.8, 13], [-30, 360, 2.6, 12],
      [-110, 250, 3.4, 11], [-230, 270, 2.4, 12], [-330, 360, 1.8, 12], [-420, 270, 0.3, 13], [-390, 140, 1.9, 12], [-290, 60, 3.2, 11],
      [-330, -60, 2.5, 12], [-420, -170, 1.8, 12], [-360, -300, 2.3, 12], [-220, -370, 2.3, 13],
    ],
    elementos: [
      rampa(1.0, 0.3, 6, 10, 2.4, [17, 13, 1.9], { material: 'madera' }),
      tramo('lomas', 1.65, 2.15, { alto: 1.1, onda: 28 }),
      salto(2.9, 18, 2.6, 10, 30, 1.4), tramo('puente', 4.3, 4.85, { ancho: 6, material: 'madera' }),
      salto(6.75, 18, 2.4, 9, 28, 1.3), tramo('puente', 8.2, 8.75, { ancho: 5.8, material: 'madera' }),
      rampa(9.55, 0, 7, 10, 2.7, [19, 14, 2], { material: 'madera' }), tramo('lomas', 10.35, 10.8, { alto: 1.1, onda: 27 }),
      salto(12.45, 17, 2.3, 9, 26, 1.3), rampa(13.55, 0.25, 6, 10, 2.5, [17, 13, 1.9], { material: 'madera' }),
      salto(15.85, 20, 3, 11, 34, 1.6), tramo('baches', 16.55, 16.85, { alto: 0.4, onda: 7.5, lado: [-1, 0.1] }),
      tramo('puente', 17.35, 17.85, { ancho: 5.8, material: 'madera' }), salto(18.75, 18, 2.5, 10, 28, 1.4),
      salto(19.7, 22, 3.4, 12, 40, 1.8), rampa(20.8, -0.3, 6, 10, 2.4, [17, 13, 1.9], { material: 'madera' }),
    ],
    alternos: [
      {
        nombre: 'El espigón', riesgo: 0.75, desde: 3.85, hasta: 8.05, // muelle roto sobre la laguna
        puntos: [[222, -70, 3, 7.5], [196, 45, 3, 7.5], [212, 158, 3, 7.5]],
        elementos: [tramo('puente', 0.95, 1.95, { ancho: 5.4, material: 'madera', lanza: 1.3 }), tramo('puente', 2.07, 3.1, { ancho: 6, material: 'madera' })],
      },
      {
        nombre: 'La laguna', riesgo: 0.15, desde: 10.95, hasta: 14.05, // recta por el agua: corta, pero frena
        puntos: [[-125, 372, 0.1, 9], [-230, 382, 0.05, 9]],
        elementos: [],
      },
      {
        nombre: 'El palmeral', riesgo: 0.45, desde: 15.9, hasta: 19.1, // rampas entre las palmeras
        puntos: [[-436, 45, 2.6, 8], [-446, -60, 2.6, 8]],
        elementos: [rampa(0.95, 0, 6, 10, 2.6, [18, 14, 2], { material: 'madera' }), salto(1.75, 18, 2.7, 10, 30, 1.4)],
      },
    ],
  },
  {
    id: 'jungla', nombre: 'Selva Honda', lugar: 'Selva tropical, primera hora',
    resumen: 'Barro rojo bajo las copas, toboganes, arroyos y un barranco que se salta o se rodea.',
    semilla: 3131, vueltas: 3, tema: 'jungla', sol: { azimut: 128, altura: 37 }, cuestas: { alto: 8.5, onda: 200, fase: 1.4 },
    puntos: [
      [-40, -380, 10, 12], [110, -390, 12, 12], [250, -350, 20, 11], [360, -250, 32, 10], [400, -110, 42, 9.5], [320, 0, 50, 9.5],
      [190, -30, 44, 9.5], [80, -110, 33, 9.5], [-40, -160, 23, 10], [-160, -110, 16, 10], [-150, 20, 14, 10], [-30, 90, 19, 10],
      [110, 100, 28, 9.5], [230, 150, 38, 9.5], [360, 170, 46, 9.5], [420, 290, 40, 9.5], [320, 400, 28, 10], [170, 360, 18, 10],
      [40, 270, 13, 10.5], [-90, 260, 9, 11], [-200, 350, 15, 10], [-340, 380, 25, 10], [-430, 270, 31, 10], [-380, 130, 23, 10],
      [-300, 0, 15, 10.5], [-380, -130, 11, 11], [-360, -280, 9, 11], [-210, -370, 9, 12],
    ],
    tajos: [{ puntos: [[-240, -75], [-155, -45], [-60, -38], [40, -8], [150, 38], [290, 74]], ancho: 21, fondo: 30, agua: true }],
    elementos: [
      tramo('barro', 0, 28, { cantidad: 0.3 }),
      rampa(1.05, 0.3, 5.5, 9, 2.2, [15, 12, 1.7], { material: 'madera' }), tramo('lomas', 1.75, 2.2, { alto: 1.1, onda: 27 }),
      tramo('precipicio', 3.1, 5.3, { lado: 1, fondo: 30 }), tramo('pared', 3.3, 5, { lado: -1, alto: 20 }), salto(4.15, 17, 2.2, 9, 24, 1.4),
      tramo('precipicio', 5.7, 7.6, { lado: 1, fondo: 24 }), salto(6.35, 20, 3, 11, 34, 1.6, { foso: 1 }),
      tramo('barro', 7.9, 11.4, { cantidad: 0.9 }), tramo('puente', 9.3, 9.8, { ancho: 5.6, material: 'madera', cruza: 0 }), tramo('vado', 10.55, 10.85, { fondo: 0.7 }),
      rampa(11.45, 0, 6.5, 10, 2.5, [17, 13, 1.9], { material: 'madera' }),
      tramo('precipicio', 12.9, 15.6, { lado: -1, fondo: 26 }), salto(13.4, 17, 2.2, 9, 24, 1.4), salto(15.9, 24, 3.8, 12, 42, 2, { foso: 1.5 }),
      tramo('barro', 16.9, 20, { cantidad: 1 }), tramo('vado', 18.4, 18.7, { fondo: 0.75 }), rampa(19.25, 0, 7, 10, 2.6, [18, 14, 2], { material: 'madera' }),
      tramo('precipicio', 20.8, 23.4, { lado: 1, fondo: 26 }), salto(21.35, 17, 2.2, 9, 24, 1.4), salto(23.15, 22, 3.4, 11, 38, 1.8, { foso: 1 }),
      tramo('barro', 24.2, 26.4, { cantidad: 1 }), tramo('vado', 25.45, 25.75, { fondo: 0.8 }), rampa(26.75, 0.3, 6, 10, 2.4, [16, 13, 1.9], { material: 'madera' }),
    ],
    alternos: [
      {
        nombre: 'Las raíces', riesgo: 0.45, desde: 2.15, hasta: 5.35, // repecho corto y empinado
        puntos: [[302, -278, 29, 7.5], [306, -190, 38, 7.5], [306, -95, 46, 7.5]],
        elementos: [rampa(1.25, 0, 6, 9, 2.3, [15, 12, 1.8], { material: 'madera' }), salto(2.35, 16, 2.2, 9, 24, 1.3)],
      },
      {
        nombre: 'El salto del mono', riesgo: 0.88, desde: 7.15, hasta: 11.5, // vuela sobre el barranco
        puntos: [[6, -116, 28, 8], [-22, -72, 26, 8.5], [-10, 6, 25, 8.5]],
        elementos: [salto(1.6, 22, 3.6, 22, 34, 0.3, { vacio: true, cruza: 0 })],
      },
      {
        nombre: 'El arroyo', riesgo: 0.12, desde: 18.85, hasta: 23.4, // por el cauce, con el agua por las puertas
        puntos: [[-190, 214, 9, 8.5], [-290, 176, 14, 8.5]],
        elementos: [tramo('barro', 0.6, 2.8, { cantidad: 1 }), tramo('vado', 0.95, 1.25, { fondo: 0.8 }), tramo('vado', 1.6, 1.9, { fondo: 0.8 })],
      },
    ],
  },
];

export const circuitoPorId = (id) => CIRCUITOS.find((c) => c.id === id) ?? CIRCUITOS[0];
