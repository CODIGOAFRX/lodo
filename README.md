# LODO

**Carreras todoterreno en 3D, en el navegador.**

En vivo: **[pedrogomez.dev/proyecto/lodo](https://www.pedrogomez.dev/proyecto/lodo/)**

![Una camioneta de raid salta junto a la pared de un cañón](public/img/og.jpg)

24 vehículos en siete clases, cinco circuitos con cuatro rutas cada uno (desierto, bosque, volcán, atolón y selva), precipicios, puentes, rampas, carriles de aceleración y mucho barro contra rivales con IA. Con sol o bajo la tormenta, y con pantallas de LED castigadas que avisan de lo que viene.

## Jugar en local

```powershell
npm.cmd install
npm.cmd run dev
```

Abre http://127.0.0.1:5190.

| Acción | Teclado | Mando |
|---|---|---|
| Acelerar / frenar | W S o ↑ ↓ | RT / LT |
| Girar | A D o ← → | Palanca izquierda |
| Nitro | Mayús | A |
| Freno de mano (derrape) | Espacio | X |
| Cámara, mirar atrás | C, Q | Y, LB |
| Volver a la pista, pausa | R, Esc | B, Menú |

En móvil aparecen controles táctiles. `?q=baja|media|alta` fuerza la calidad y `?vueltas=1` acorta la carrera.

## Cómo está hecho

- **Three.js (WebGL 2)** para los gráficos y **Rapier (WASM)** para los choques. La suspensión, el neumático, la transmisión y el barro son propios.
- El terreno, el sonido y la música se generan al cargar. Los vehículos salen de guiones de Blender.
- Las fotos y modelos originales no están en el repositorio por su tamaño. `herramientas/` tiene los guiones que los descargan, los fabrican y los preparan.
- `npm.cmd test` simula carreras completas sin navegador.

## Créditos

Texturas, cielos, rocas y plantas: [Poly Haven](https://polyhaven.com), dominio público (CC0).
