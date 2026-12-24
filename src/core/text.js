/** Texto para comparar: sin tildes, sin espacios alrededor y en minúsculas. */
export const normText = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
