// Quita los números de cuenta (IBAN) y de tarjeta de los textos que llegan en los extractos, antes de guardarlos.
// Solo se tocan los que superan su control matemático (módulo 97 en el IBAN, Luhn en la tarjeta), para no borrar referencias normales.

/** Longitud del IBAN por país. */
const IBAN_LENGTH = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BR: 29, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20,
  EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IS: 26, IT: 27, JO: 30,
  KW: 30, KZ: 20, LB: 28, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31, MU: 30, NL: 18, NO: 15, PK: 24, PL: 28,
  PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SE: 24, SI: 19, SK: 24, SM: 27, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20
};
const SEP = /[ -]/;

function validIban(s) {
  const moved = s.slice(4) + s.slice(0, 4);
  let rest = 0;
  for (const c of moved) for (const d of String(parseInt(c, 36))) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1;
}

function validCard(digits) {
  let sum = 0;
  [...digits].reverse().forEach((c, i) => { let n = Number(c); if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; });
  return sum % 10 === 0 && !/^0+$/.test(digits);
}

/** Fin del IBAN que empieza en `at` (se admiten espacios y guiones entre caracteres), o -1 si no hay ninguno. */
function ibanEnd(text, at) {
  const need = IBAN_LENGTH[text.slice(at, at + 2).toUpperCase()];
  if (!need) return -1;
  let chars = '';
  let i = at;
  for (; i < text.length && chars.length < need; i++) {
    if (/[a-z0-9]/i.test(text[i])) chars += text[i].toUpperCase();
    else if (!SEP.test(text[i])) return -1;
  }
  return chars.length === need && validIban(chars) ? i : -1;
}

const mask = (raw, name) => `[${name} terminada en ${raw.replace(/[ -]/g, '').slice(-4)}]`;

/**
 * "Transferencia a ES91 2100 ... 1332" -> "Transferencia a [cuenta terminada en 1332]"
 * @param {string} text
 */
export function redact(text) {
  const src = String(text ?? '');
  let out = '';
  let last = 0;
  for (const m of src.matchAll(/(?<![a-z0-9])[a-z]{2}\d{2}/gi)) {
    if (m.index < last) continue;
    const end = ibanEnd(src, m.index);
    if (end < 0) continue;
    out += src.slice(last, m.index) + mask(src.slice(m.index, end), 'cuenta');
    last = end;
  }
  out += src.slice(last);
  return out.replace(/(?<![a-z0-9])\d(?:[ -]?\d){14,15}(?![a-z0-9])/gi, (n) => (validCard(n.replace(/[ -]/g, '')) ? mask(n, 'tarjeta') : n));
}

/**
 * Limpia datos guardados antes de existir este filtro. También cambia las claves (llevan la descripción dentro), igual que
 * al importar: así, volver a subir un extracto antiguo no duplica nada. Devuelve el mismo objeto si no había nada que quitar.
 * @param {import('./store.js').AppData} d
 */
export function redactData(d) {
  let changed = false;
  const r = (s) => { const v = redact(s); if (v !== s) changed = true; return v; };
  const list = (rows, field) => rows.map((x) => ({ ...x, key: r(x.key), [field]: r(x[field]) }));
  const next = {
    ...d,
    movements: list(d.movements, 'description'),
    investmentEvents: list(d.investmentEvents, 'rawDescription'),
    fundEvents: list(d.fundEvents, 'rawDescription'),
    rules: d.rules.map((x) => { const p = r(x.pattern); return { ...x, pattern: p === x.pattern ? p : p.toLowerCase() }; }),
    names: Object.fromEntries(Object.entries(d.names || {}).map(([k, v]) => [r(k), r(v)])),
    activity: d.activity.map((x) => ({ ...x, file: r(x.file) }))
  };
  return changed ? next : d;
}
