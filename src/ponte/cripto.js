// Plexi: cifra de ponta a ponta entre o Mac e o celular (NaCl box: Curve25519 + XSalsa20 + Poly1305).
// O mesmo protocolo roda no app do celular (celular-app/src/cripto.js).
const nacl = require('tweetnacl');

const b64 = (u8) => Buffer.from(u8).toString('base64');
const deB64 = (s) => new Uint8Array(Buffer.from(String(s), 'base64'));
const utf8 = (s) => new Uint8Array(Buffer.from(String(s), 'utf8'));
const deUtf8 = (u8) => Buffer.from(u8).toString('utf8');

function novoPar() {
  const p = nacl.box.keyPair();
  return { pub: b64(p.publicKey), sec: b64(p.secretKey) };
}

// Código de 6 dígitos que aparece igual nos dois aparelhos (confere que ninguém trocou as chaves no meio).
function codigoDeConfirmacao(pubA, pubB) {
  const [x, y] = [pubA, pubB].sort();
  const h = nacl.hash(utf8(`plexi-v1|${x}|${y}`));
  const n = ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0;
  return String(n % 1000000).padStart(6, '0');
}

// Caixa avulsa (usada no "olá" antes do canal existir).
function selar(obj, minhaSec, pubDoOutro) {
  const n = nacl.randomBytes(24);
  return { n: b64(n), c: b64(nacl.box(utf8(JSON.stringify(obj)), n, deB64(pubDoOutro), deB64(minhaSec))) };
}
function abrirSelo(selo, minhaSec, pubDoOutro) {
  try {
    const m = nacl.box.open(deB64(selo.c), deB64(selo.n), deB64(pubDoOutro), deB64(minhaSec));
    return m ? JSON.parse(deUtf8(m)) : null;
  } catch { return null; }
}

// Canal: chave combinada + contador contra repetição.
class Canal {
  constructor(minhaSec, pubDoOutro) {
    this.k = nacl.box.before(deB64(pubDoOutro), deB64(minhaSec));
    this.enviadas = 0;
    this.recebida = 0;
  }
  fechar(obj) {
    const n = nacl.randomBytes(24);
    const m = utf8(JSON.stringify({ ...obj, _s: ++this.enviadas }));
    return JSON.stringify({ n: b64(n), c: b64(nacl.box.after(m, n, this.k)) });
  }
  abrir(texto) {
    let e;
    try { e = JSON.parse(texto); } catch { return null; }
    if (!e || typeof e.n !== 'string' || typeof e.c !== 'string') return null;
    const m = nacl.box.open.after(deB64(e.c), deB64(e.n), this.k);
    if (!m) return null;
    let o;
    try { o = JSON.parse(deUtf8(m)); } catch { return null; }
    if (!Number.isInteger(o._s) || o._s <= this.recebida) return null; // repetida ou fora de ordem
    this.recebida = o._s;
    delete o._s;
    return o;
  }
}

module.exports = { nacl, b64, deB64, novoPar, codigoDeConfirmacao, selar, abrirSelo, Canal };
