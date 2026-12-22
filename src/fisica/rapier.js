// Rapier pesa más que el resto del código junto: se pide aparte para que el menú salga sin esperarlo.
export let RAPIER = null;
let listo;
export const iniciarFisica = () => (listo ??= import('@dimforge/rapier3d-compat').then(async ({ default: r }) => { await r.init(); RAPIER = r; }));
