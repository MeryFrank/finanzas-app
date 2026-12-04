import { columnIndex, norm, pick } from './detect.js';
import { parseCents } from '../money.js';
import { parseDate } from './dates.js';
const cell = (row, i) => (i == null ? '' : String(row[i] ?? '').trim());

/** Añade sufijo #n a claves repetidas dentro del mismo archivo. */
function uniqueKeys(movements) {
  const seen = new Map();
  for (const m of movements) {
    const n = (seen.get(m.key) || 0) + 1;
    seen.set(m.key, n);
    if (n > 1) m.key = `${m.key}#${n}`;
  }
}

/**
 * Revolut - Tarjeta de crédito: Type, Started Date, Completed Date, Description, Amount, Fee, Balance.
 * @param {string[][]} rows con la cabecera en la primera fila
 * @returns {{movements: import('../model.js').Movement[], skipped: {pending:number, invalid:number}}}
 */
export function parseRevolutCard(rows) {
  const ix = columnIndex(rows[0]);
  const skipped = { pending: 0, invalid: 0 };
  const movements = [];
  for (const row of rows.slice(1)) {
    const start = cell(row, ix['started date']);
    const end = cell(row, ix['completed date']);
    const amount = parseCents(cell(row, ix['amount']));
    const fee = parseCents(cell(row, ix['fee'])) ?? 0;
    const date = parseDate(start);
    if (!date || amount === null) { skipped.invalid++; continue; }
    if (!end) { skipped.pending++; continue; }
    const type = cell(row, ix.type);
    const description = cell(row, ix.description);
    const net = amount - fee;
    let kind = 'por-revisar';
    if (net === 0) kind = 'ignorar';
    else if (/^card_payment$/i.test(type)) kind = net < 0 ? 'gasto' : 'devolucion';
    else if (/^transfer$/i.test(type) && /^to [a-z]{3}$/i.test(description)) kind = 'traspaso'; // pago de la tarjeta desde la cuenta
    movements.push({
      key: ['revolut-card', start, end, description, cell(row, ix.amount), cell(row, ix.balance)].join('|'),
      source: 'revolut-card',
      date,
      description,
      amountCents: net,
      balanceCents: parseCents(cell(row, ix.balance)),
      currency: 'EUR',
      kind,
      categoryId: null,
      rawType: type
    });
  }
  uniqueKeys(movements);
  return { movements, skipped };
}

/** Tipos de la app en inglés -> su nombre en la app en español. */
const TYPE_ES = {
  card_payment: 'pago con tarjeta', transfer: 'transferir', topup: 'recargas', card_refund: 'reembolso de tarjeta', fee: 'cobro'
};

/**
 * Revolut - Cuenta bancaria. Cabecera en español:
 * Tipo, Producto, Fecha de inicio, Fecha de finalización, Descripción, Importe, Comisión, Divisa, State (o Estado), Saldo.
 * O en inglés: Type, Product, Started Date, Completed Date, Description, Amount, Fee, Currency, State, Balance.
 * @param {string[][]} rows
 */
export function parseRevolutAccount(rows) {
  const ix = columnIndex(rows[0]);
  const col = {
    tipo: pick(ix, 'tipo', 'type'),
    start: pick(ix, 'fecha de inicio', 'started date'),
    desc: pick(ix, 'descripcion', 'description'),
    importe: pick(ix, 'importe', 'amount'),
    comision: pick(ix, 'comision', 'fee'),
    divisa: pick(ix, 'divisa', 'currency'),
    state: pick(ix, 'state', 'estado'),
    saldo: pick(ix, 'saldo', 'balance')
  };
  const skipped = { pending: 0, invalid: 0 };
  const movements = [];
  for (const row of rows.slice(1)) {
    const start = cell(row, col.start);
    const amount = parseCents(cell(row, col.importe));
    const fee = parseCents(cell(row, col.comision)) ?? 0;
    const date = parseDate(start);
    if (!date || amount === null) { skipped.invalid++; continue; }
    if (!/^(completado|completed)$/i.test(cell(row, col.state))) { skipped.pending++; continue; }
    const type = cell(row, col.tipo);
    const description = cell(row, col.desc);
    const currency = (cell(row, col.divisa) || 'EUR').toUpperCase();
    const net = amount - fee;
    const t = TYPE_ES[norm(type)] || norm(type);
    const d = norm(description);
    let kind = 'por-revisar';
    let categoryId = null;
    if (net === 0) kind = 'ignorar';
    else if (currency !== 'EUR') kind = 'por-revisar'; // no se puede sumar con euros
    // Recarga con tarjeta propia = traspaso. Un "Pago de ..." es dinero que entra de otra persona o empresa (la nómina, por ejemplo)
    // o de una cuenta propia: lo decide la usuaria y la app recuerda la elección para los siguientes extractos.
    else if (t === 'recargas') kind = /apple pay|google pay|recarga|top.?up/.test(d) && !/^pago de |^payment from /.test(d) ? 'traspaso' : 'por-revisar';
    else if (t === 'transferir') {
      if (/^to [a-z]{3}$/.test(d)) kind = 'traspaso'; // pago de la tarjeta de crédito
      else if (/fondos? monetarios?|flexible cash funds?|money market/.test(d)) kind = 'ahorro-inversion';
      else if (net < 0 && /^transferencia a |^transfer to /.test(d)) kind = 'reembolso-compartido';
      // una transferencia recibida (nómina, bizum, devolución de un amigo...) queda sin clasificar
    } else if (t === 'pago con tarjeta' || t === 'pago de revolut') kind = net < 0 ? 'gasto' : 'por-revisar';
    else if (t === 'reembolso de tarjeta') kind = 'devolucion';
    else if (t === 'cobro') { kind = 'gasto'; categoryId = 'comisiones'; }
    movements.push({
      key: ['revolut-account', start, description, cell(row, col.importe), cell(row, col.saldo)].join('|'),
      source: 'revolut-account',
      date,
      description,
      amountCents: net,
      balanceCents: parseCents(cell(row, col.saldo)),
      currency,
      kind,
      categoryId,
      rawType: type
    });
  }
  uniqueKeys(movements);
  return { movements, skipped };
}
