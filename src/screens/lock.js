import { esc } from './html.js';
import { MIN_PASSWORD } from '../core/session.js';
import { versionText } from '../version.js';

const versionLine = () => `<p class="note version">${versionText()}</p>`;

/**
 * Usuario fijo y oculto: así el llavero del iPhone guarda UNA sola entrada para la app y la rellena siempre,
 * en vez de proponer una contraseña nueva o mezclarla con la de la copia de seguridad.
 */
export const APP_USER = 'Finanzas';
export const BACKUP_USER = 'Finanzas - copia de seguridad';
export const userField = (name) => `<input class="vh" type="text" name="username" autocomplete="username" value="${name}" readonly tabindex="-1" aria-hidden="true">`;

/** En iPhone, Safari y el icono de la pantalla de inicio guardan los datos por separado. */
const standalone = () => typeof window !== 'undefined' && (window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));

const error = (msg) => (msg ? `<p class="error" role="alert">${esc(msg)}</p>` : '');

/** Primera vez: crear la contraseña. */
export const setupScreen = (msg) => `
<form class="card stack" data-form="setup">
  <h2>Crea tu contraseña</h2>
  <p class="note">*protege todos tus datos en este dispositivo; si la olvidas no se pueden recuperar, así que guarda también una copia de seguridad</p>
  ${standalone() ? '' : '<p class="warn">*ábrela siempre desde el icono de la pantalla de inicio (Compartir › Añadir a pantalla de inicio): Safari guarda los datos aparte y los borra si pasas 7 días sin entrar</p>'}
  <p class="note">*si ya tenías contraseña y ves esta pantalla, este sitio no tiene tus datos: crea una y restaura tu copia en Datos</p>
  ${userField(APP_USER)}
  <label>Contraseña<input name="password" type="password" autocomplete="new-password" minlength="${MIN_PASSWORD}" required></label>
  <label>Repite la contraseña<input name="confirm" type="password" autocomplete="new-password" required></label>
  <p class="note">*mínimo ${MIN_PASSWORD} caracteres</p>
  ${error(msg)}
  <button class="btn" type="submit">Crear y entrar</button>
</form>${versionLine()}`;


/** Datos cifrados ya existentes: pedir la contraseña. */
export const unlockScreen = (msg) => `
<form class="card stack" data-form="unlock">
  <h2>Desbloquear</h2>
  ${userField(APP_USER)}
  <label>Contraseña<input name="password" type="password" autocomplete="current-password" enterkeyhint="go" required autofocus></label>
  ${error(msg)}
  <button class="btn" type="submit">Entrar</button>
</form>${versionLine()}`;
