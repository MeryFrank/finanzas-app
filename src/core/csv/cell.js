/** Texto de una celda sin espacios alrededor; '' si la columna no existe. */
export const cell = (row, i) => (i == null || i < 0 ? '' : String(row[i] ?? '').trim());
