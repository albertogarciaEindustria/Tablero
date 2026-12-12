/* Descifrado de los datos del Reporte ICE (WebCrypto: PBKDF2-SHA256 + AES-256-GCM).
 *
 * 1. datos/config.json trae la sal y las vueltas del PBKDF2 (no son secretos) y
 *    lo que dice la portada (fecha del corte y de la publicación).
 * 2. Con el usuario y la contraseña escritos se derivan 64 bytes (PBKDF2 de la
 *    contraseña con sal + byte 0 + usuario normalizado): los primeros 32 son la
 *    llave AES-256 del usuario y con los otros 32 se calcula su «casilla» (el
 *    nombre del archivo datos/a-<casilla>.bin). Si el usuario o la contraseña
 *    están mal, ese archivo no existe.
 * 3. El archivo de la casilla trae las llaves de los datos que ese usuario
 *    puede ver; cada archivo de datos (datos/d-*.bin) es JSON comprimido con
 *    gzip y cifrado con su propia llave. Los Excel van en sus propios archivos
 *    d-*.bin y su llave viene dentro de los datos que los ofrecen.
 * Es el mismo esquema de ProgramasPY/cifrado.py y ProgramasPY/accesos.py.
 */
const Cripto = (function () {
  'use strict';
  const codificador = new TextEncoder();
  const AAD_DATOS = codificador.encode('tablero-ice/datos/v1');
  const AAD_ACCESO = codificador.encode('tablero-ice/acceso/v1');

  function desdeBase64(texto) {
    const binario = atob(texto);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return bytes;
  }

  function hex(buffer) {
    return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('');
  }

  /** Guiones y espacios no cuentan (igual que accesos.normalizar_contrasena). */
  function normalizarContrasena(contrasena) {
    return String(contrasena || '').replace(/[\s\-‐-―]/g, '');
  }

  /** Sin acentos, símbolos ni mayúsculas (igual que accesos.normalizar_usuario). */
  function normalizarUsuario(texto) {
    return String(texto || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function disponible() {
    return !!(window.crypto && crypto.subtle && window.DecompressionStream && window.fetch);
  }

  /** {llave, casilla} de un usuario y su contraseña (tarda 1-3 s: así se frena la fuerza bruta). */
  async function derivar(usuario, contrasena, sal, iteraciones) {
    const base = await crypto.subtle.importKey('raw', codificador.encode(normalizarContrasena(contrasena)),
                                               'PBKDF2', false, ['deriveBits']);
    const s = desdeBase64(sal), u = codificador.encode(normalizarUsuario(usuario));
    const salUsuario = new Uint8Array(s.length + 1 + u.length);
    salUsuario.set(s, 0);
    salUsuario.set(u, s.length + 1);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: salUsuario, iterations: iteraciones, hash: 'SHA-256' }, base, 512));
    const llave = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['decrypt']);
    const casilla = hex(await crypto.subtle.digest('SHA-256', bits.slice(32))).slice(0, 32);
    bits.fill(0);
    return { llave, casilla };
  }

  async function descifrar(buffer, llave, aad) {
    const bytes = new Uint8Array(buffer);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: aad },
                                 llave, bytes.slice(12));
  }

  /** Contenido del archivo de llaves de la casilla. */
  async function abrirAcceso(buffer, llave) {
    const claro = await descifrar(buffer, llave, AAD_ACCESO);
    return JSON.parse(new TextDecoder().decode(claro));
  }

  /** Datos de un archivo d-*.bin con su llave (base64). */
  async function abrirDatos(buffer, llaveBase64) {
    const llave = await crypto.subtle.importKey('raw', desdeBase64(llaveBase64), 'AES-GCM', false, ['decrypt']);
    const comprimido = await descifrar(buffer, llave, AAD_DATOS);
    const flujo = new Blob([comprimido]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(flujo).text());
  }

  return { disponible, derivar, abrirAcceso, abrirDatos, normalizarUsuario };
})();
