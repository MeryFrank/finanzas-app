// Fechas tal como llegan en los extractos o tras abrir y guardar el CSV en Excel o Numbers.
const p2 = (n) => String(n).padStart(2, '0');

/**
 * Lee una fecha (y hora, si la trae) en los formatos habituales:
 * "2026-10-27 14:05:09", "2026-10-27T14:05", "27-10-2026", "27/10/2026 14:05", "27.10.26".
 * Con barras, guiones o puntos se entiende día/mes/año (formato español).
 * @param {string} text
 * @returns {{date:string, time:string}|null} date AAAA-MM-DD, time HH:MM:SS ('' si no trae hora)
 */
export function parseDateTime(text) {
  const s = String(text ?? '').trim();
  let y; let mo; let d; let rest;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/);
  if (m) { [, y, mo, d, rest] = m; } else {
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(.*)$/);
    if (!m) return null;
    [, d, mo, y, rest] = m;
    if (y.length === 2) y = `20${y}`;
  }
  const yi = Number(y); const mi = Number(mo); const di = Number(d);
  if (mi < 1 || mi > 12 || di < 1 || di > 31) return null;
  const real = new Date(Date.UTC(yi, mi - 1, di));
  if (real.getUTCMonth() !== mi - 1) return null; // 31 de abril, 30 de febrero...
  let time = '';
  const t = rest.match(/^[,T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (t) time = `${p2(t[1])}:${t[2]}:${t[3] || '00'}`;
  else if (rest.trim() && !/^[,T\s]*$/.test(rest)) return null;
  return { date: `${y}-${p2(mi)}-${p2(di)}`, time };
}

/** Solo la fecha AAAA-MM-DD, o null. */
export const parseDate = (text) => { const r = parseDateTime(text); return r ? r.date : null; };
