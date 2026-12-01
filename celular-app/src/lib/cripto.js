// Cifra de ponta a ponta com o Mac (mesmo protocolo de src/ponte/cripto.js do Plexi).
import nacl from 'tweetnacl';
import { encodeBase64, decodeBase64, decodeUTF8, encodeUTF8 } from 'tweetnacl-util';
import * as Crypto from 'expo-crypto';

// Números aleatórios do sistema (não do Math.random).
nacl.setPRNG((x, n) => {
  const v = Crypto.getRandomValues(new Uint8Array(n));
  for (let i = 0; i < n; i++) x[i] = v[i];
});

export const b64 = encodeBase64;
export const deB64 = decodeBase64;

export function novoPar() {
  const p = nacl.box.keyPair();
  return { pub: b64(p.publicKey), sec: b64(p.secretKey) };
}

export function codigoDeConfirmacao(pubA, pubB) {
  const [x, y] = [pubA, pubB].sort();
  const h = nacl.hash(decodeUTF8(`plexi-v1|${x}|${y}`));
  const n = ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0;
  return String(n % 1000000).padStart(6, '0');
}

export function selar(obj, minhaSec, pubDoOutro) {
  const n = nacl.randomBytes(24);
  return { n: b64(n), c: b64(nacl.box(decodeUTF8(JSON.stringify(obj)), n, deB64(pubDoOutro), deB64(minhaSec))) };
}

export class Canal {
  constructor(minhaSec, pubDoOutro) {
    this.k = nacl.box.before(deB64(pubDoOutro), deB64(minhaSec));
    this.enviadas = 0;
    this.recebida = 0;
  }
  fechar(obj) {
    const n = nacl.randomBytes(24);
    const m = decodeUTF8(JSON.stringify({ ...obj, _s: ++this.enviadas }));
    return JSON.stringify({ n: b64(n), c: b64(nacl.box.after(m, n, this.k)) });
  }
  abrir(texto) {
    let e;
    try { e = JSON.parse(texto); } catch { return null; }
    if (!e || typeof e.n !== 'string' || typeof e.c !== 'string') return null;
    let m;
    try { m = nacl.box.open.after(deB64(e.c), deB64(e.n), this.k); } catch { return null; }
    if (!m) return null;
    let o;
    try { o = JSON.parse(encodeUTF8(m)); } catch { return null; }
    if (!Number.isInteger(o._s) || o._s <= this.recebida) return null;
    this.recebida = o._s;
    delete o._s;
    return o;
  }
}
