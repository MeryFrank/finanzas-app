import { parseCsv } from './parse.js';
import { findHeader } from './detect.js';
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

/**
 * Lee un CSV, detecta el formato por la cabecera y devuelve los movimientos.
 * @param {string} text contenido del archivo
 * @returns {{ok:true, format:{id:string,label:string}, movements?:import('../model.js').Movement[], positions?:import('./degiro.js').Position[], cashCents?:number|null, trades?:import('./degiro.js').Trade[], events?:(import('./degiro.js').InvestmentEvent|import('./revolutFund.js').FundEvent)[], skipped:Object} | {ok:false, error:string}}
 */
export function importCsv(text) {
  const all = parseCsv(text, detectSeparator(text));
  if (all.length === 0) return { ok: false, error: 'El archivo está vacío.' };
  const found = findHeader(all);
  if (!found) {
    // Solo los nombres de las columnas de la primera fila (nunca datos), para saber qué formato es.
    const cols = all[0].map((c) => c.trim()).filter(Boolean).slice(0, 12).join(', ');
    return { ok: false, error: `No reconozco este formato de CSV. Columnas: ${cols.slice(0, 200)}` };
  }
  const { format } = found;
  const rows = all.slice(found.at);
  if (format.id in DEGIRO) return { ok: true, format, ...DEGIRO[format.id](rows) };
  const { movements, skipped } = PARSERS[format.id](rows);
  return { ok: true, format, movements, skipped };
}

/**
 * Separa los movimientos nuevos de los que ya estaban (al reimportar un periodo solapado).
 * @param {Iterable<string>} existingKeys
 * @param {import('../model.js').Movement[]} movements
 */
export function dedupe(existingKeys, movements) {
  const known = new Set(existingKeys);
  const nuevos = [];
  const duplicados = [];
  for (const m of movements) (known.has(m.key) ? duplicados : nuevos).push(m);
  return { nuevos, duplicados };
}

/**
 * Entrada del registro de actividad: solo el nombre del archivo y cuántas filas son nuevas, nunca el contenido.
 * @param {string} fileName
 * @param {number} newRows
 */
export const activityEntry = (fileName, newRows) => ({ file: String(fileName), newRows });

/**
 * Comprueba la continuidad de saldos: saldo anterior + importe = saldo siguiente.
 * Acepta extractos en orden cronológico ascendente o descendente.
 * @param {import('../model.js').Movement[]} movements en el orden del archivo
 * @returns {{ok:boolean, breaks:number, checked:number}}
 */
export function checkBalances(movements) {
  const run = (list) => {
    let breaks = 0;
    let checked = 0;
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      if (a.balanceCents == null || b.balanceCents == null) continue;
      checked++;
      if (a.balanceCents + b.amountCents !== b.balanceCents) breaks++;
    }
    return { breaks, checked };
  };
  const asc = run(movements);
  const desc = run([...movements].reverse());
  const best = asc.breaks <= desc.breaks ? asc : desc;
  return { ok: best.breaks === 0, breaks: best.breaks, checked: best.checked };
}
