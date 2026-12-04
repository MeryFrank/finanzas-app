// Versión del código. Al cambiar archivos: subir VERSION aquí y en sw.js (una prueba comprueba que coinciden) y poner la fecha.
export const VERSION = 'v20';
export const UPDATED = '2026-12-04';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "Versión 19 · actualizada el 4 de diciembre de 2026" */
export function versionText(version = VERSION, updated = UPDATED) {
  const [y, m, d] = updated.split('-').map(Number);
  return `Versión ${version.replace(/^v/, '')} · actualizada el ${d} de ${MESES[m - 1]} de ${y}`;
}
