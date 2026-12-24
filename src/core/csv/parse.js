/**
 * Lector de CSV (RFC 4180): comillas dobles, comas dentro de comillas, comillas escapadas ("") y saltos de línea \n o \r\n.
 * Quita la marca BOM y las líneas vacías. Devuelve filas de celdas sin interpretar.
 * Si una comilla queda sin cerrar o mal cerrada lanza un error: seguir leyendo se tragaría filas enteras sin avisar.
 * @param {string} text
 * @param {string} [sep=',']
 * @returns {string[][]}
 */
export function parseCsv(text, sep = ',') {
  const src = String(text ?? '').replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let closed = false; // la celda iba entre comillas y ya se han cerrado
  let line = 1;
  let openedAt = 1;
  const broken = () => new Error(`El archivo está dañado: hay una comilla mal cerrada en la línea ${openedAt}. No se ha importado nada de él; descárgalo otra vez.`);
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\r' || (c === '\n' && src[i - 1] !== '\r')) line++;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else { quoted = false; closed = true; }
      } else { cell += c; }
    } else if (c === '"' && !closed && cell.trim() === '') {
      quoted = true; openedAt = line; cell = '';
    } else if (c === sep) {
      row.push(cell); cell = ''; closed = false;
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = ''; closed = false;
      rows.push(row); row = [];
    } else if (closed) {
      if (c.trim() !== '') throw broken();
    } else {
      cell += c;
    }
  }
  if (quoted) throw broken();
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}
