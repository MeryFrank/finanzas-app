// Archivos que llegan "tocados": abiertos y guardados en Excel o Numbers, en otra codificación o con la app en inglés.
// Datos INVENTADOS. No copiar nunca extractos reales aquí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { importCsv, detectSeparator } from '../src/core/csv/import.js';
import { parseDateTime } from '../src/core/csv/dates.js';
import { decodeCsv } from '../src/core/csv/decode.js';
import { parseCents } from '../src/core/money.js';
import { importMessage } from '../src/core/format.js';
import { reviewIncoming } from '../src/core/classify.js';
import { ACCOUNT_CSV, CARD_CSV } from './fixtures/revolut.js';
import { TRANSACTIONS_CSV } from './fixtures/degiro.js';

test('fechas: ISO, día/mes/año con barras, guiones o puntos, y fechas imposibles', () => {
  assert.deepEqual(parseDateTime('2026-10-01 10:15:00'), { date: '2026-10-01', time: '10:15:00' });
  assert.deepEqual(parseDateTime('01/10/2026 9:05'), { date: '2026-10-01', time: '09:05:00' });
  assert.deepEqual(parseDateTime('1.10.26'), { date: '2026-10-01', time: '' });
  assert.equal(parseDateTime('30/02/2026'), null);
  assert.equal(parseDateTime('13/13/2026'), null);
  assert.equal(parseDateTime(''), null);
});

test('importes con símbolo de euro, espacios duros, menos tipográfico y paréntesis', () => {
  assert.equal(parseCents('-12,34 €'), -1234);
  assert.equal(parseCents('1 234,56'), 123456);
  assert.equal(parseCents('−5,00'), -500);
  assert.equal(parseCents('(3,50)'), -350);
  assert.equal(parseCents('€'), null);
});

test('CSV guardado desde Excel en español: punto y coma, coma decimal y fechas dd/mm/aaaa', () => {
  const csv = [
    'Tipo;Producto;Fecha de inicio;Fecha de finalización;Descripción;Importe;Comisión;Divisa;State;Saldo',
    'Pago con tarjeta;Actual;02/10/2026 12:00;03/10/2026 8:00;Cafeteria Imaginaria;-3,50;0;EUR;COMPLETADO;496,50',
    'Recargas;Actual;01/10/2026 8:00;01/10/2026 8:00;Pago de Titular Ficticio;500;0;EUR;COMPLETADO;500'
  ].join('\r\n');
  const r = importCsv(csv);
  assert.equal(r.ok, true);
  assert.equal(r.skipped.invalid, 0);
  assert.deepEqual(r.movements.map((m) => [m.date, m.amountCents, m.kind]), [['2026-10-02', -350, 'gasto'], ['2026-10-01', 50000, 'por-revisar']]);
});

test('línea "sep=;" de Excel antes de la cabecera', () => {
  const csv = 'sep=;\n' + CARD_CSV.replace(/,/g, ';');
  assert.equal(detectSeparator(csv), ';');
  const r = importCsv(csv);
  assert.equal(r.ok, true);
  assert.equal(r.format.id, 'revolut-card');
  assert.equal(r.movements.length, 4);
});

test('codificación Windows-1252 (tildes de la cabecera) y UTF-8 con BOM', () => {
  const latin = Uint8Array.from([...'Descripci', 0xf3, ...'n'].map((c) => (typeof c === 'number' ? c : c.charCodeAt(0))));
  assert.equal(decodeCsv(latin), 'Descripción');
  const utf8 = new TextEncoder().encode('﻿' + ACCOUNT_CSV);
  const r = importCsv(decodeCsv(utf8));
  assert.equal(r.ok, true);
  assert.equal(r.format.id, 'revolut-account');
});

test('cuenta de Revolut con la columna "Estado" en vez de "State"', () => {
  const r = importCsv(ACCOUNT_CSV.replace(',State,', ',Estado,'));
  assert.equal(r.ok, true);
  assert.equal(r.movements.length, 8);
});

test('cuenta de Revolut con la app en inglés', () => {
  const csv = [
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance',
    'TOPUP,Current,2026-10-01 08:00:00,2026-10-01 08:00:01,Payment from Titular Ficticio,500.00,0.00,EUR,COMPLETED,500.00',
    'CARD_PAYMENT,Current,2026-10-02 12:00:00,2026-10-03 08:00:00,Cafeteria Imaginaria,-3.50,0.00,EUR,COMPLETED,496.50',
    'TRANSFER,Current,2026-10-04 10:00:00,2026-10-04 10:00:01,To EUR,-100.00,0.00,EUR,COMPLETED,396.50',
    'TRANSFER,Current,2026-10-05 10:00:00,2026-10-05 10:00:01,To EUR Flexible Cash Funds,-50.00,0.00,EUR,COMPLETED,346.50',
    'CARD_REFUND,Current,2026-10-06 10:00:00,2026-10-06 10:00:01,Tienda Imaginaria,5.00,0.00,EUR,COMPLETED,351.50',
    'FEE,Current,2026-10-07 10:00:00,2026-10-07 10:00:01,Plan fee,-1.00,0.00,EUR,COMPLETED,350.50',
    'CARD_PAYMENT,Current,2026-10-08 10:00:00,,Compra pendiente,-9.00,0.00,EUR,PENDING,350.50'
  ].join('\n');
  const r = importCsv(csv);
  assert.equal(r.ok, true);
  assert.equal(r.format.id, 'revolut-account');
  assert.equal(r.skipped.pending, 1);
  assert.deepEqual(r.movements.map((m) => m.kind), ['por-revisar', 'gasto', 'traspaso', 'ahorro-inversion', 'devolucion', 'gasto']);
  assert.equal(r.movements[5].categoryId, 'comisiones');
});

test('DEGIRO con fechas dd/mm/aaaa (tras pasar por Excel)', () => {
  const r = importCsv(TRANSACTIONS_CSV.replace(/(\d{2})-(\d{2})-(\d{4})/g, '$1/$2/$3'));
  assert.equal(r.ok, true);
  assert.equal(r.skipped.invalid, 0);
  assert.equal(r.trades[0].date, '2026-10-05');
});

test('formato desconocido: el error dice qué columnas trae', () => {
  const r = importCsv('Fecha,Concepto,Importe\n01/10/2026,Algo,1');
  assert.equal(r.ok, false);
  assert.match(r.error, /Columnas: Fecha, Concepto, Importe/);
});

test('el mensaje de importación avisa de filas que no se pudieron leer', () => {
  const msg = importMessage({ ok: true, file: 'a.csv', format: 'revolut-card', label: 'Revolut - Tarjeta de crédito', added: 2, already: 0, skipped: { invalid: 3, pending: 1 } });
  assert.match(msg, /3 filas no se pudieron leer/);
  assert.match(msg, /1 sin completar/);
});

test('el dinero que entra (nómina, transferencias recibidas) queda sin clasificar; una recarga con tarjeta es traspaso', () => {
  const csv = [
    'Tipo,Producto,Fecha de inicio,Fecha de finalización,Descripción,Importe,Comisión,Divisa,State,Saldo',
    'Recargas,Actual,2026-10-01 08:00:00,2026-10-01 08:00:01,Pago de Empresa Ficticia SL,1500.00,0.00,EUR,COMPLETADO,1500.00',
    'Transferir,Actual,2026-10-02 08:00:00,2026-10-02 08:00:01,Transferencia de Empresa Inventada,900.00,0.00,EUR,COMPLETADO,2400.00',
    'Transferir,Actual,2026-10-03 08:00:00,2026-10-03 08:00:01,Transferencia a Persona Inventada,-20.00,0.00,EUR,COMPLETADO,2380.00',
    'Recargas,Actual,2026-10-04 08:00:00,2026-10-04 08:00:01,Recarga con Apple Pay,50.00,0.00,EUR,COMPLETADO,2430.00'
  ].join('\n');
  assert.deepEqual(importCsv(csv).movements.map((m) => m.kind), ['por-revisar', 'por-revisar', 'reembolso-compartido', 'traspaso']);
});

test('datos antiguos: las entradas que se dieron por traspaso o reembolso vuelven a sin clasificar, una sola vez', () => {
  const base = { source: 'revolut-account', date: '2026-10-01', balanceCents: null, currency: 'EUR', categoryId: null };
  const d = { movements: [
    { ...base, key: 'a', description: 'Pago de Empresa Ficticia SL', amountCents: 150000, kind: 'traspaso', rawType: 'Recargas' },
    { ...base, key: 'b', description: 'Transferencia de Persona Inventada', amountCents: 2000, kind: 'reembolso-compartido', rawType: 'Transferir' },
    { ...base, key: 'c', description: 'To EUR', amountCents: 10000, kind: 'traspaso', rawType: 'Transferir' },
    { ...base, key: 'd', description: 'Pago de Empresa Ficticia SL', amountCents: 150000, kind: 'ingreso', categoryId: 'nomina', rawType: 'Recargas' }
  ] };
  const r = reviewIncoming(d);
  assert.deepEqual(r.movements.map((m) => m.kind), ['por-revisar', 'por-revisar', 'traspaso', 'ingreso']);
  assert.equal(r.fixes.incomingReview, true);
  const again = reviewIncoming({ ...r, movements: r.movements.map((m) => (m.key === 'a' ? { ...m, kind: 'traspaso' } : m)) });
  assert.equal(again.movements[0].kind, 'traspaso'); // ya se aplicó: no vuelve a tocar lo que decida la usuaria
});
