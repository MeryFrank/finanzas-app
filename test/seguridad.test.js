// Guardado sin pérdidas, contraseña, bloqueo y filtro de números de cuenta. Datos INVENTADOS (los IBAN y tarjetas son los de ejemplo públicos).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Session } from '../src/core/session.js';
import { memoryStorage } from '../src/storage.js';
import { createVault, openVault } from '../src/core/crypto.js';
import { exportBackup } from '../src/core/backup.js';
import { emptyData } from '../src/core/store.js';
import { redact } from '../src/core/redact.js';
import { importCsv } from '../src/core/csv/import.js';
import { parseCsv } from '../src/core/csv/parse.js';
import { ACCOUNT_CSV } from './fixtures/revolut.js';

const PASS = 'contraseña-larga';
const IBAN = 'ES91 2100 0418 4502 0005 1332';
const open = async (storage = memoryStorage()) => {
  const s = new Session({ storage, iterations: 1000 });
  await s.start();
  if (s.status === 'new') await s.create(PASS, PASS); else await s.unlock(PASS);
  return s;
};
const onDisk = async (storage, pass = PASS) => (await openVault(pass, await storage.load())).data;
const cuenta = (desc) => [ACCOUNT_CSV.split('\n')[0], `Transferir,Actual,2026-10-04 10:00:00,2026-10-04 10:00:01,${desc},-20.00,0.00,EUR,COMPLETADO,476.50`].join('\n');

test('dos pestañas: se conservan los cambios de las dos', async () => {
  const st = memoryStorage();
  const a = await open(st); const b = await open(st);
  await a.setSavingsTarget(300);
  await b.setBudget({ otros: 5 });
  await a.importFiles([{ name: 'c.csv', text: ACCOUNT_CSV }]);
  const d = await onDisk(st);
  assert.equal(d.savingsTarget, 300); assert.equal(d.budget.otros, 5); assert.equal(d.movements.length, 8);
  await Promise.all([a.setSavingsTarget(1), b.setIncomeTarget({ nomina: 2 }), a.setBudget({ otros: 3 }), b.setLockMinutes(15)]);
  const e = await onDisk(st);
  assert.deepEqual([e.savingsTarget, e.incomeTarget.nomina, e.budget.otros, e.settings.lockMinutes], [1, 2, 3, 15]);
});

test('dos guardados seguidos en un disco lento quedan en orden', async () => {
  const st = memoryStorage(); const s = await open(st);
  const save = st.save; let n = 0;
  st.save = async (...x) => { if (n++ === 0) await new Promise((r) => setTimeout(r, 30)); return save(...x); };
  await Promise.all([s.setSavingsTarget(100), s.setSavingsTarget(200)]);
  assert.equal(s.data.savingsTarget, 200); assert.equal((await onDisk(st)).savingsTarget, 200);
});

test('si el disco falla, avisa, la memoria no miente y se puede seguir guardando', async () => {
  const st = memoryStorage(); const s = await open(st);
  const save = st.save; st.save = async () => { throw new Error('lleno'); };
  await assert.rejects(() => s.setSavingsTarget(77), /lleno/);
  assert.equal(s.data.savingsTarget, 0);
  st.save = save; await s.setSavingsTarget(88);
  assert.equal((await onDisk(st)).savingsTarget, 88);
});

test('bloquear mientras se guarda: el cambio llega al disco y los datos no vuelven a memoria', async () => {
  const st = memoryStorage(); const s = await open(st);
  const save = st.save; st.save = async (...x) => { s.lock(); return save(...x); };
  await s.setSavingsTarget(50);
  assert.equal(s.status, 'locked'); assert.equal(s.data, null); assert.equal(s.vault, null);
  st.save = save; await s.unlock(PASS);
  assert.equal(s.data.savingsTarget, 50);
});

test('bloquear mientras se restaura una copia: no queda nada en memoria ni cambia el disco', async () => {
  const st = memoryStorage(); const s = await open(st); await s.setSavingsTarget(10);
  const text = await exportBackup('otra-clave-larga', { ...emptyData(), savingsTarget: 999 }, { iterations: 1000 });
  const p = s.restore('otra-clave-larga', text); s.lock();
  await assert.rejects(p, /bloqueado/);
  assert.equal(s.data, null); assert.equal((await onDisk(st)).savingsTarget, 10);
});

test('cambiar la contraseña: valida, conserva los datos y la vieja deja de abrir', async () => {
  const st = memoryStorage(); const s = await open(st); await s.setSavingsTarget(10);
  await assert.rejects(() => s.changePassword('no-es-esta-clave', 'nueva-clave-larga', 'nueva-clave-larga'), /actual no es correcta/);
  await assert.rejects(() => s.changePassword(PASS, 'corta', 'corta'), /al menos 12/);
  await assert.rejects(() => s.changePassword(PASS, 'nueva-clave-larga', 'otra-clave-larga'), /no coinciden/);
  await s.changePassword(PASS, 'nueva-clave-larga', 'nueva-clave-larga');
  await s.setBudget({ otros: 4 }); s.lock();
  await assert.rejects(() => s.unlock(PASS), /incorrecta/);
  await s.unlock('nueva-clave-larga');
  assert.equal(s.data.savingsTarget, 10); assert.equal(s.data.budget.otros, 4);
});

test('contraseña cambiada en otra pestaña: esta se bloquea sin pisar nada', async () => {
  const st = memoryStorage(); const a = await open(st); const b = await open(st);
  await a.changePassword(PASS, 'nueva-clave-larga', 'nueva-clave-larga');
  await assert.rejects(() => b.setSavingsTarget(5), /otra pestaña/);
  assert.equal(b.status, 'locked'); assert.equal(b.data, null);
  await b.unlock('nueva-clave-larga'); assert.equal(b.status, 'open');
});

test('una contraseña antigua de 8 caracteres sigue abriendo; una copia nueva exige 12', async () => {
  const st = memoryStorage();
  await st.save((await createVault('12345678', emptyData(), { iterations: 1000 })).envelope, null);
  const s = new Session({ storage: st, iterations: 1000 }); await s.start(); await s.unlock('12345678');
  assert.equal(s.status, 'open');
  await assert.rejects(() => s.makeBackup('12345678'), /al menos 12/);
});

test('CSV con una comilla rota: se rechaza entero y se dice la línea', async () => {
  const head = 'Type,Started Date,Completed Date,Description,Amount,Fee,Balance';
  const row = (d) => `CARD_PAYMENT,2026-10-03,2026-10-04,${d},-1.00,0.00,0.00`;
  for (const lines of [[head, row('A'), row('"Sin cerrar'), row('B')], [head, row('A'), row('"Sin cerrar'), row('"Bien, cerrada"')], [head, row('A'), row('"Mal"cerrada'), row('B')]]) {
    const r = importCsv(lines.join('\r\n'));
    assert.equal(r.ok, false); assert.match(r.error, /comilla mal cerrada en la línea 3/);
  }
  const s = await open();
  const r = await s.importFiles([{ name: 'roto.csv', text: [head, row('"X')].join('\n') }, { name: 'bien.csv', text: ACCOUNT_CSV }]);
  assert.deepEqual(r.map((x) => x.ok), [false, true]); assert.equal(s.data.movements.length, 8);
});

test('comillas válidas: dentro de una celda sin comillas, saltos de línea y espacios', () => {
  assert.deepEqual(parseCsv('a,Tele 5" barata,b\n"dos\nlíneas" , "x",""'), [['a', 'Tele 5" barata', 'b'], ['dos\nlíneas', 'x', '']]);
});

test('IBAN y tarjetas: se quitan los reales y se respetan otras referencias', () => {
  assert.equal(redact(`Transferencia a ${IBAN} alquiler`), 'Transferencia a [cuenta terminada en 1332] alquiler');
  assert.equal(redact('de DE89370400440532013000, IE29AIBK93115212345678'), 'de [cuenta terminada en 3000], [cuenta terminada en 5678]');
  assert.equal(redact('Pago 4111 1111 1111 1111'), 'Pago [tarjeta terminada en 1111]');
  for (const t of ['BUY EUR Class R IE000AAAA0000', 'Pedido 1234567890123456', 'ES9121000418450200051333', 'Cafeteria Imaginaria', '2026-10-01 10:15:00', 'ES12 bar']) assert.equal(redact(t), t);
  assert.equal(redact(redact(IBAN)), redact(IBAN));
});

test('datos antiguos con IBAN: se limpian al entrar, también en el disco, y reimportar no duplica', async () => {
  const st = memoryStorage(); const s = await open(st);
  await s.importFiles([{ name: 'c.csv', text: cuenta(`Transferencia a ${IBAN}`) }]);
  assert.equal(JSON.stringify(s.data).includes('0418'), false);
  const key = `revolut-account|2026-10-04 10:00:00|Transferencia a ${IBAN}|-20.00|476.50`;
  const old = structuredClone(s.data);
  Object.assign(old.movements[0], { key, description: `Transferencia a ${IBAN}` });
  old.names = { [key]: 'Alquiler' }; old.rules = [{ pattern: `transferencia a ${IBAN}`.toLowerCase(), categoryId: null, kind: 'traspaso' }];
  const v = await createVault(PASS, old, { iterations: 1000 });
  const st2 = memoryStorage(); await st2.save(v.envelope, null);
  const s2 = await open(st2);
  assert.equal(JSON.stringify(await onDisk(st2)).includes('0418'), false);
  assert.equal(s2.data.names[s2.data.movements[0].key], 'Alquiler');
  const [r] = await s2.importFiles([{ name: 'c.csv', text: cuenta(`Transferencia a ${IBAN}`) }]);
  assert.deepEqual([r.added, r.already], [0, 1]);
  assert.ok(s2.data.movements[0].description.toLowerCase().includes(s2.data.rules[0].pattern));
});

test('index.html lleva la política de seguridad y no tiene scripts en línea', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; script-src 'self';/);
  assert.equal(/<script(?![^>]*\ssrc=)|\son\w+=/i.test(html), false);
});
