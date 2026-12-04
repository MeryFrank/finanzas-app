/**
 * Pasa los bytes del archivo a texto. Los CSV de las plataformas vienen en UTF-8, pero si se abren y guardan
 * en Excel (Windows) o Numbers pueden quedar en Windows-1252 y las tildes de la cabecera ("Descripción") se rompen.
 * @param {ArrayBuffer|Uint8Array} bytes
 * @returns {string}
 */
export function decodeCsv(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return new TextDecoder('windows-1252').decode(u8); }
}
