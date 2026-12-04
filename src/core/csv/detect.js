// Detecta el formato por la cabecera, nunca por el nombre del archivo.
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

const FORMATS = [
  {
    id: 'revolut-card',
    label: 'Revolut - Tarjeta de crédito',
    required: ['type', 'started date', 'completed date', 'description', 'amount', 'fee', 'balance'],
    forbidden: ['product']
  },
  {
    id: 'revolut-account',
    label: 'Revolut - Cuenta bancaria',
    required: ['tipo', 'producto', 'fecha de inicio', 'descripcion', 'importe', 'comision', 'divisa', ['state', 'estado'], 'saldo'],
    forbidden: []
  },
  {
    // Misma cuenta con la app en inglés (sin muestra real: probado con datos inventados).
    id: 'revolut-account',
    label: 'Revolut - Cuenta bancaria',
    required: ['type', 'product', 'started date', 'description', 'amount', 'fee', 'currency', 'state', 'balance'],
    forbidden: []
  },
  {
    id: 'revolut-fund',
    label: 'Revolut - Fondo monetario',
    required: ['date', 'description', 'value, eur', 'price per share', 'quantity of shares'],
    forbidden: []
  },
  {
    id: 'degiro-portfolio',
    label: 'DEGIRO - Cartera de inversión (posiciones)',
    required: ['product', 'symbol/isin', 'amount', 'closing', 'local value', 'value in eur'],
    forbidden: []
  },
  {
    id: 'degiro-transactions',
    label: 'DEGIRO - Cartera de inversión (compras)',
    required: ['date', 'time', 'product', 'isin', 'quantity', 'price', 'total eur', 'order id'],
    forbidden: []
  },
  {
    id: 'degiro-statement',
    label: 'DEGIRO - Cartera de inversión (estado de cuenta)',
    required: ['date', 'time', 'value date', 'product', 'isin', 'description', 'change', 'balance'],
    forbidden: []
  }
];

/**
 * @param {string[]} headerRow
 * @returns {{id:string,label:string}|null}
 */
export function detectFormat(headerRow) {
  const h = headerRow.map(norm);
  for (const f of FORMATS) {
    const has = (c) => (Array.isArray(c) ? c.some((x) => h.includes(x)) : h.includes(c));
    if (f.required.every(has) && f.forbidden.every((c) => !h.includes(c))) return { id: f.id, label: f.label };
  }
  return null;
}

/**
 * Busca la cabecera en las primeras filas: a veces el archivo empieza con una línea extra
 * (por ejemplo "sep=;" de Excel, o un título). Devuelve la posición de la cabecera y su formato.
 * @param {string[][]} rows
 * @returns {{at:number, format:{id:string,label:string}}|null}
 */
export function findHeader(rows, maxLook = 10) {
  for (let i = 0; i < Math.min(rows.length, maxLook); i++) {
    const format = detectFormat(rows[i]);
    if (format) return { at: i, format };
  }
  return null;
}

/** Posiciones de las columnas por nombre (sin acentos ni mayúsculas). */
export function columnIndex(headerRow) {
  const idx = {};
  headerRow.forEach((c, i) => { if (!(norm(c) in idx)) idx[norm(c)] = i; });
  return idx;
}

/** Posición de la primera columna que exista entre varios nombres posibles (idiomas de la app). */
export const pick = (ix, ...names) => { for (const n of names) if (n in ix) return ix[n]; return undefined; };
export { norm };
