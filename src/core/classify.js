/**
 * Reglas de clasificación por palabra clave en la descripción.
 * Las reglas las crea la usuaria (la app las recuerda en los datos cifrados); el código no trae ninguna.
 * @typedef {{pattern:string, categoryId:string|null, kind?:'gasto'|'ingreso'|'traspaso'|'reembolso-compartido'|'ahorro-inversion'}} Rule  (sin kind = gasto)
 */

/** Clasificaciones que no cuentan como gasto ni ingreso (también se recuerdan como regla). */
export const MOVE_KINDS = ['traspaso', 'reembolso-compartido', 'ahorro-inversion'];

/**
 * Aplica las reglas: categoría a los gastos sin categoría y clasificación a los pendientes ("sin clasificar").
 * Gana la regla de patrón más largo. No toca movimientos ya clasificados.
 * @param {import('./model.js').Movement[]} movements
 * @param {Rule[]} rules
 * @returns {import('./model.js').Movement[]} copias con la regla aplicada
 */
export function applyRules(movements, rules) {
  const sorted = [...rules].filter((r) => r.pattern.trim()).sort((a, b) => b.pattern.length - a.pattern.length);
  return movements.map((m) => {
    if (m.categoryId) return m;
    const gasto = m.kind === 'gasto' || m.kind === 'devolucion';
    const pendiente = m.kind === 'por-revisar';
    if (!gasto && !pendiente) return m;
    const fits = (r) => {
      const k = r.kind || 'gasto';
      if (gasto) return k === 'gasto';
      if (k === 'ingreso') return m.amountCents > 0;
      return MOVE_KINDS.includes(k);
    };
    const d = m.description.toLowerCase();
    const hit = sorted.find((r) => d.includes(r.pattern.toLowerCase()) && fits(r));
    if (!hit) return m;
    if (gasto) return { ...m, categoryId: hit.categoryId };
    return hit.kind === 'ingreso' ? { ...m, kind: 'ingreso', categoryId: hit.categoryId } : { ...m, kind: hit.kind, categoryId: null };
  });
}

/** Un movimiento necesita revisión si la app no sabe qué es o es un gasto sin categoría. */
export const needsReview = (m) => m.kind === 'por-revisar' || (m.kind === 'gasto' && !m.categoryId);

/**
 * Elecciones posibles al clasificar a mano.
 * @typedef {{kind:'gasto'|'ingreso', categoryId:string} | {kind:'traspaso'|'reembolso-compartido'|'ahorro-inversion', categoryId?:null}} Choice
 */

/**
 * Clasifica un movimiento y todos los que estén pendientes con la misma descripción y la misma fuente.
 * La app recuerda la descripción como regla para los próximos extractos (gasto, ingreso, traspaso, reembolso o ahorro).
 * No modifica `data`: devuelve una copia.
 * @param {import('./store.js').AppData} data
 * @param {string} key clave del movimiento
 * @param {Choice} choice
 * @returns {{data: import('./store.js').AppData, affected: number}}
 */
export function classifyMovement(data, key, choice) {
  const target = data.movements.find((m) => m.key === key);
  if (!target) throw new Error('No encuentro ese movimiento');
  const same = (m) => needsReview(m) && m.source === target.source && m.description === target.description;
  let affected = 0;
  const movements = data.movements.map((m) => {
    if (m.key !== key && !same(m)) return m;
    affected++;
    return { ...m, kind: choice.kind, categoryId: choice.categoryId ?? null };
  });
  let rules = data.rules;
  const pattern = target.description.trim().toLowerCase();
  const learn = choice.kind === 'gasto' || choice.kind === 'ingreso' || MOVE_KINDS.includes(choice.kind);
  if (learn && pattern && !rules.some((r) => r.pattern === pattern && (r.kind || 'gasto') === choice.kind)) rules = [...rules, { pattern, categoryId: choice.categoryId ?? null, kind: choice.kind }];
  return { data: { ...data, movements, rules }, affected };
}

/** Cuántos movimientos pendientes comparten descripción y fuente con este (incluido él). */
export const sameCount = (data, key) => {
  const t = data.movements.find((m) => m.key === key);
  return t ? data.movements.filter((m) => m.key === key || (needsReview(m) && m.source === t.source && m.description === t.description)).length : 0;
};

/**
 * Cambia la clasificación de UN movimiento (aunque ya estuviera clasificado). No toca los demás ni crea reglas.
 * @param {import('./store.js').AppData} data
 * @param {string} key
 * @param {Choice} choice
 */
export function reclassifyMovement(data, key, choice) {
  if (!data.movements.some((m) => m.key === key)) throw new Error('No encuentro ese movimiento');
  return { ...data, movements: data.movements.map((m) => (m.key === key ? { ...m, kind: choice.kind, categoryId: choice.categoryId ?? null } : m)) };
}

/** Pone o quita el nombre propio de un movimiento. Un nombre vacío o igual al original lo quita. */
export function renameMovement(data, key, name) {
  const m = data.movements.find((x) => x.key === key);
  if (!m) throw new Error('No encuentro ese movimiento');
  const names = { ...(data.names || {}) };
  const v = String(name || '').trim().slice(0, 80);
  if (v && v !== m.description) names[key] = v; else delete names[key];
  return { ...data, names };
}

/**
 * Arreglo único al abrir datos antiguos: antes, el dinero que entraba por transferencia o "Pago de ..." en la cuenta
 * se daba por traspaso o reembolso sin preguntar, así que una nómina no salía en Ingresos. Esos movimientos vuelven a
 * "sin clasificar" para decidirlo una vez (la app recuerda la elección). No toca nada de lo clasificado a mano.
 * @param {import('./store.js').AppData} d
 */
export function reviewIncoming(d) {
  if (d.fixes && d.fixes.incomingReview) return d;
  const auto = (m) => m.source === 'revolut-account' && m.amountCents > 0 && !m.categoryId &&
    ((m.kind === 'traspaso' && /^recargas$|^topup$/i.test(m.rawType) && /^(pago de|payment from) /i.test(m.description)) ||
     (m.kind === 'reembolso-compartido' && /^transferir$|^transfer$/i.test(m.rawType) && /^(transferencia de|transfer from) /i.test(m.description)));
  return { ...d, movements: d.movements.map((m) => (auto(m) ? { ...m, kind: 'por-revisar' } : m)), fixes: { ...(d.fixes || {}), incomingReview: true } };
}
