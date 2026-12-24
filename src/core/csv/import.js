import { parseCsv } from './parse.js';
import { findHeader, columnIndex, pick } from './detect.js';
import { redact } from '../redact.js';
import { parseRevolutCard, parseRevolutAccount } from './revolut.js';
import { parseRevolutFund } from './revolutFund.js';
import { parseDegiroPortfolio, parseDegiroTransactions, parseDegiroStatement } from './degiro.js';

const PARSERS = { 'revolut-card': parseRevolutCard, 'revolut-account': parseRevolutAccount };

/** Estos formatos no producen movimientos de caja: posiciones, compras o rendimiento de la inversión. */
const DEGIRO = {
  'revolut-fund': (rows) => parseRevolutFund(rows),
  'degiro-portfolio': parseDegiroPortfolio,
  'degiro-transactions': parseDegiroTransactions,
  'degiro-statement': parseDegiroStatement
};

/** Separador de la cabecera: coma, punto y coma o tabulador (según cómo se exporte o abra el archivo). */
export function detectSeparator(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/, 5);
  const hint = (lines[0] || '').match(/^"?sep=(.)/i);
  if (hint) return hint[1];
  const first = lines.find((l) => l.trim() !== '') || '';
  const count = (c) => first.split(c).length - 1;
  return [',', ';', '\t'].reduce((best, c) => (count(c) > count(best) ? c : best), ',');
}

/** Quita IBAN y números de tarjeta de la descripción antes de que se use para nada (ni para guardar ni para la clave). */
function withoutAccounts(rows) {
  const at = pick(columnIndex(rows[0]), 'descripcion', 'description');
  if (at === undefined) return rows;
  return rows.map((row, i) => (i === 0 || row[at] === undefined ? row : row.map((c, j) => (j === at ? redact(c) : c))));
}

/**
 * Lee un CSV, detecta el formato por la cabecera y devuelve los movimientos.
 * @param {string} text contenido del archivo
 * @returns {{ok:true, format:{id:string,label:string}, movements?:import('../model.js').Movement[], positions?:import('./degiro.js').Position[], cashCents?:number|null, trades?:import('./degiro.js').Trade[], events?:(import('./degiro.js').InvestmentEvent|import('./revolutFund.js').FundEvent)[], skipped:Object} | {ok:false, error:string}}
 */
export function importCsv(text) {
  let all;
  try { all = parseCsv(text, detectSeparator(text)); } catch (e) { return { ok: false, error: e.message }; }
  if (all.length === 0) return { ok: false, error: 'El archivo está vacío.' };
  const found = findHeader(all);
  if (!found) {
    // Solo los nombres de las columnas de la primera fila (nunca datos), para saber qué formato es.
    const cols = all[0].map((c) => c.trim()).filter(Boolean).slice(0, 12).join(', ');
    return { ok: false, error: `No reconozco este formato de CSV. Columnas: ${cols.slice(0, 200)}` };
  }
  const { format } = found;
  const rows = withoutAccounts(all.slice(found.at));
  if (format.id in DEGIRO) return { ok: true, format, ...DEGIRO[format.id](rows) };
  const { movements, skipped } = PARSERS[format.id](rows);
  return { ok: true, format, movements, skipped };
}
