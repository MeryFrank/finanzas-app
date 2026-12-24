// Sesión de la app: crear contraseña, desbloquear, bloquear (también por inactividad), guardar cifrado, importar y copias de seguridad.
// Lógica sin DOM: el almacenamiento y el reloj llegan como parámetros, así se prueba sin navegador.
import { createVault, openVault, seal, unseal } from './crypto.js';
import { emptyData, validateData, ingest, LOCK_OPTIONS, DEFAULT_LOCK_MINUTES } from './store.js';
import { importCsv } from './csv/import.js';
import { SOURCES } from './store.js';
import { applyRules, reviewIncoming, classifyMovement, reclassifyMovement, renameMovement } from './classify.js';
import { redact, redactData } from './redact.js';
import { recordSnapshot } from './portfolio.js';
import { setTipo, addCategory, deleteCategory } from './catedit.js';
import { exportBackup, restoreBackup, backupFileName } from './backup.js';

export const IDLE_MS = DEFAULT_LOCK_MINUTES * 60 * 1000; // por defecto se bloquea a los 5 minutos sin tocar la app o en segundo plano; se puede cambiar en Datos
export const MIN_PASSWORD = 12; // solo para contraseñas nuevas: las que ya existían siguen abriendo
const MAX_RETRIES = 5;

/** Datos leídos del disco o de una copia: se comprueban y se ponen al día. */
const prepare = (data) => redactData(reviewIncoming(validateData(data)));

function checkNewPassword(password, confirm) {
  if (password.length < MIN_PASSWORD) throw new Error(`La contraseña necesita al menos ${MIN_PASSWORD} caracteres`);
  if (password !== confirm) throw new Error('Las contraseñas no coinciden');
}

/** @typedef {{load():Promise<any|null>, save(envelope:any, expected:any):Promise<boolean>}} Storage */

export class Session {
  /** @param {{storage:Storage, now?:()=>string, iterations?:number}} opts */
  constructor({ storage, now = () => new Date().toISOString(), iterations }) {
    this.storage = storage;
    this.now = now;
    this.iterations = iterations;
    /** @type {'starting'|'new'|'locked'|'open'} */
    this.status = 'starting';
    /** @type {import('./store.js').AppData|null} */
    this.data = null;
    this.vault = null;
    this.envelope = null;
    this.lastTouch = 0;
    this.hiddenAt = null;
    this.queue = Promise.resolve();
  }

  /** Pone las operaciones que leen o escriben el disco en fila: nunca se cruzan dos guardados. */
  enqueue(job) {
    const p = this.queue.then(job);
    this.queue = p.catch(() => {});
    return p;
  }

  /**
   * Único camino para cambiar los datos. `change` recibe los datos actuales y devuelve los nuevos (sin modificar los que recibe).
   * La memoria cambia solo cuando el disco ya ha guardado. Si otra pestaña guardó antes, se cogen sus datos y se repite el cambio encima.
   * @param {(data:import('./store.js').AppData)=>import('./store.js').AppData} change
   */
  mutate(change, vault = this.vault) {
    return this.enqueue(async () => {
      if (!vault || this.vault !== vault) throw new Error('La app se ha bloqueado antes de guardar. Entra y repite el cambio.');
      let base = this.data;
      let expected = this.envelope;
      for (let i = 0; i < MAX_RETRIES; i++) {
        const data = change(base);
        const envelope = await seal(vault, data);
        if (await this.storage.save(envelope, expected)) {
          this.envelope = envelope;
          if (this.vault === vault) this.data = data; // si se ha bloqueado mientras guardaba, los datos no vuelven a memoria
          return;
        }
        expected = await this.storage.load();
        if (!expected || expected.header.salt !== vault.header.salt) {
          this.envelope = expected;
          if (this.vault === vault) this.lock();
          throw new Error('La contraseña se ha cambiado en otra pestaña. Entra otra vez y repite el cambio.');
        }
        base = prepare(await unseal(vault, expected));
      }
      throw new Error('No se ha podido guardar: hay otra pestaña guardando a la vez. Ciérrala y repite el cambio.');
    });
  }

  async start() {
    this.envelope = await this.storage.load();
    this.status = this.envelope ? 'locked' : 'new';
  }

  touch() { this.lastTouch = Date.parse(this.now()); }

  /** Tiempo de bloqueo elegido, en milisegundos. */
  get lockMs() { return ((this.data && this.data.settings && this.data.settings.lockMinutes) || DEFAULT_LOCK_MINUTES) * 60000; }

  /** @param {number} minutes uno de LOCK_OPTIONS */
  async setLockMinutes(minutes) {
    if (!LOCK_OPTIONS.includes(minutes)) throw new Error('Tiempo no válido');
    this.touch();
    await this.mutate((d) => ({ ...d, settings: { ...d.settings, lockMinutes: minutes } }));
  }

  async create(password, confirm) {
    if (this.status !== 'new') throw new Error('Ya hay datos guardados');
    checkNewPassword(password, confirm);
    const data = { ...emptyData(), fixes: { incomingReview: true } };
    const { envelope, vault } = await createVault(password, data, { iterations: this.iterations });
    await this.enqueue(async () => {
      if (!await this.storage.save(envelope, null)) {
        this.envelope = await this.storage.load();
        this.status = 'locked';
        throw new Error('Ya se ha creado una contraseña en otra pestaña. Entra con ella.');
      }
      Object.assign(this, { envelope, vault, data, status: 'open' });
    });
    this.touch();
  }

  async unlock(password) {
    if (this.status !== 'locked') throw new Error('No hay nada que desbloquear');
    const dirty = await this.enqueue(async () => {
      const envelope = await this.storage.load(); // lo último del disco: otra pestaña puede haber guardado mientras estaba bloqueada
      const { data, vault } = await openVault(password, envelope);
      const ready = prepare(data);
      Object.assign(this, { envelope, data: ready, vault, status: 'open' });
      return ready !== data;
    });
    this.touch();
    if (dirty) await this.save().catch(() => {}); // si falla, se guardará con el próximo cambio
  }

  /** Cambia la contraseña de la app. Las copias de seguridad ya hechas siguen abriéndose con la suya. */
  async changePassword(current, password, confirm) {
    this.touch();
    checkNewPassword(password, confirm);
    const before = this.vault;
    await this.enqueue(async () => {
      const latest = await this.storage.load();
      const { data } = await openVault(current, latest).catch(() => { throw new Error('La contraseña actual no es correcta'); });
      const next = prepare(data);
      const { envelope, vault } = await createVault(password, next, { iterations: this.iterations });
      if (!before || this.vault !== before) throw new Error('La app se ha bloqueado: la contraseña no ha cambiado');
      if (!await this.storage.save(envelope, latest)) throw new Error('Otra pestaña ha guardado a la vez: la contraseña no ha cambiado. Repítelo.');
      this.envelope = envelope;
      if (this.vault === before) Object.assign(this, { data: next, vault });
    });
  }

  /** Olvida la clave y los datos en memoria. */
  lock() {
    if (this.status !== 'open') return;
    this.data = null;
    this.vault = null;
    this.status = 'locked';
  }

  save() { return this.mutate((d) => d); }

  /** Bloquea si lleva mucho rato sin actividad. Devuelve true si bloqueó. */
  checkIdle() {
    if (this.status === 'open' && Date.parse(this.now()) - this.lastTouch > this.lockMs) { this.lock(); return true; }
    return false;
  }

  /** La app pasa a segundo plano / vuelve; se bloquea si ha estado fuera más del tiempo elegido. Devuelve true si al volver se bloqueó. */
  visibility(hidden) {
    if (hidden) { this.hiddenAt = Date.parse(this.now()); return false; }
    const away = this.hiddenAt == null ? 0 : Date.parse(this.now()) - this.hiddenAt;
    this.hiddenAt = null;
    if (this.status === 'open' && away > this.lockMs) { this.lock(); return true; }
    return false;
  }

  /**
   * Importa varios CSV. Guarda una sola vez al final. Nunca se guarda el contenido, solo el nombre y las filas nuevas.
   * @param {{name:string, text:string}[]} files
   */
  async importFiles(files) {
    this.touch();
    const parsed = files.map((f) => ({ name: f.name, r: importCsv(f.text) }));
    const failed = ({ name, r }) => ({ file: name, ok: false, error: r.error });
    if (!parsed.some((p) => p.r.ok)) return parsed.map(failed);
    let out = [];
    await this.mutate((d) => {
      out = [];
      let data = d;
      for (const p of parsed) {
        if (!p.r.ok) { out.push(failed(p)); continue; }
        const res = ingest(data, p.r, p.name, this.now());
        data = res.data;
        out.push({ file: p.name, ok: true, format: p.r.format.id, label: SOURCES[p.r.format.id] || p.r.format.label, added: res.summary.added, already: res.summary.already, skipped: p.r.skipped || {} });
      }
      return { ...data, movements: applyRules(data.movements, data.rules) };
    });
    return out;
  }

  /** Clasifica a mano un movimiento (y los iguales que sigan pendientes). @returns {Promise<number>} cuántos se han clasificado */
  async classify(key, choice) {
    this.touch();
    let affected = 0;
    await this.mutate((d) => { const r = classifyMovement(d, key, choice); affected = r.affected; return r.data; });
    return affected;
  }

  async reclassify(key, choice) {
    this.touch();
    await this.mutate((d) => reclassifyMovement(d, key, choice));
  }

  async rename(key, name) {
    this.touch();
    await this.mutate((d) => renameMovement(d, key, redact(name)));
  }

  async setTipo(id, tipo) { this.touch(); await this.mutate((d) => setTipo(d, id, tipo)); }

  async addCategory(c) { this.touch(); let id; await this.mutate((d) => { const r = addCategory(d, c); id = r.id; return r.data; }); return id; }

  async deleteCategory(id) { this.touch(); let moved = 0; await this.mutate((d) => { const r = deleteCategory(d, id); moved = r.moved; return r.data; }); return moved; }

  /** Precios a mano (isin -> euros por participación). Vacío o 0 = usar el precio del archivo. Guarda también la foto de hoy. */
  async setPrices(prices) {
    this.touch();
    const clean = {};
    for (const [k, v] of Object.entries(prices)) if (Number.isFinite(v) && v > 0) clean[k] = v;
    await this.mutate((data) => {
      const d = { ...data, prices: clean };
      return { ...d, portfolioHistory: recordSnapshot(d, this.now().slice(0, 10)) };
    });
  }

  async setAssetType(isin, kind) { this.touch(); await this.mutate((d) => ({ ...d, assetTypes: { ...d.assetTypes, [isin]: kind } })); }

  async setPortfolioSettings(s) {
    this.touch();
    const pct = Number(s.targetFixedPct); const m = Number(s.monthlyEur);
    const portfolioSettings = { targetFixedPct: Number.isFinite(pct) ? Math.min(100, Math.max(0, Math.round(pct))) : 10, monthlyEur: Number.isFinite(m) && m > 0 ? Math.round(m) : 0 };
    await this.mutate((d) => ({ ...d, portfolioSettings }));
  }

  /** Marca o desmarca una casilla del proceso mensual; al cambiar de mes se parte de cero. */
  async toggleMonthly(key) {
    this.touch();
    const month = new Date(this.now()).toISOString().slice(0, 7);
    await this.mutate((d) => {
      const cur = d.monthly.month === month ? d.monthly.checks : {};
      const checks = { ...cur, [key]: !cur[key] };
      const all = ['c1', 'c2', 'c3', 'c4', 'c5'].every((k) => checks[k]);
      return { ...d, monthly: { month, checks, lastDoneAt: all ? new Date(this.now()).toISOString() : d.monthly.lastDoneAt } };
    });
  }

  /** Ajustes de independencia; solo se guardan los campos válidos que se pasen. */
  async setIndependence(c) {
    this.touch();
    const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
    const age = num(c.age, 16, 89);
    const next = {};
    if (age !== undefined) { next.age = Math.round(age); next.ageYear = new Date(this.now()).getFullYear(); }
    const ret = num(c.retirementMonthly, 100, 100000); if (ret !== undefined) next.retirementMonthly = Math.round(ret);
    const tax = num(c.taxPct, 0, 60); if (tax !== undefined) next.taxPct = Math.round(tax);
    const ipc = num(c.ipc, 0, 20); if (ipc !== undefined) next.ipc = Math.round(ipc * 10) / 10;
    await this.mutate((d) => ({ ...d, independence: { ...d.independence, ...next } }));
  }

  /** @param {number} euros objetivo mensual de ahorro; 0 o vacío = sin objetivo */
  async setSavingsTarget(euros) {
    this.touch();
    const v = Number(euros);
    await this.mutate((d) => ({ ...d, savingsTarget: Number.isFinite(v) && v > 0 ? Math.round(v) : 0 }));
  }

  /** @param {Record<string,number>} target euros al mes por grupo de ingreso */
  async setIncomeTarget(target) {
    this.touch();
    await this.mutate((d) => ({ ...d, incomeTarget: { ...target }, incomeTargetSavedAt: this.now() }));
  }

  /** @param {Record<string,number>} budget euros al mes por grupo */
  async setBudget(budget) {
    this.touch();
    await this.mutate((d) => ({ ...d, budget: { ...budget }, budgetSavedAt: this.now() }));
  }

  /** @returns {Promise<{name:string, text:string}>} */
  async makeBackup(password) {
    this.touch();
    if (password.length < MIN_PASSWORD) throw new Error(`La contraseña de la copia necesita al menos ${MIN_PASSWORD} caracteres`);
    const vault = this.vault;
    const out = { name: backupFileName(this.now()), text: await exportBackup(password, this.data, { iterations: this.iterations }) };
    await this.mutate((d) => ({ ...d, lastBackupAt: new Date(this.now()).toISOString() }), vault);
    return out;
  }

  /** Sustituye los datos actuales por los de la copia. */
  async restore(password, fileText) {
    this.touch();
    const vault = this.vault; // si la app se bloquea mientras se abre la copia, no se restaura nada
    const restored = prepare(await restoreBackup(password, fileText));
    await this.mutate(() => restored, vault);
  }
}
