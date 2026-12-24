// Router mínimo por hash: #/resumen, #/gastos...
export const DEFAULT_ROUTE = 'resumen';

/** '#/gastos/clasificar' -> { id: 'gastos', sub: 'clasificar' } (id desconocido -> Resumen) */
export function parseHash(hash, routes) {
  const [first, sub] = String(hash || '').replace(/^#\/?/, '').split('/');
  return { id: routes.includes(first) ? first : DEFAULT_ROUTE, sub: sub || null };
}
