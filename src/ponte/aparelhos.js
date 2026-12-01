// Plexi: identidade do Mac, aparelhos autorizados, pareamento por QR e aprovação de aparelho novo.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { novoPar, codigoDeConfirmacao, abrirSelo, Canal } = require('./cripto');

function criarAparelhos({ pastaPrivada, enviar }) {
  fs.mkdirSync(pastaPrivada, { recursive: true, mode: 0o700 });
  const arq = (n) => path.join(pastaPrivada, n);
  const lerJson = (n, padrao) => { try { return JSON.parse(fs.readFileSync(arq(n), 'utf8')); } catch { return padrao; } };
  const gravarJson = (n, v) => { fs.writeFileSync(arq(n), JSON.stringify(v, null, 2), { mode: 0o600 }); fs.chmodSync(arq(n), 0o600); };

  let identidade = lerJson('identidade.json', null);
  if (!identidade?.pub || !identidade?.sec) { identidade = novoPar(); gravarJson('identidade.json', identidade); }
  let autorizados = lerJson('aparelhos.json', []);
  const salvar = () => gravarJson('aparelhos.json', autorizados);

  // Pareamento por QR: chave de uso único que vale 10 minutos.
  let pareamento = null;
  function novoPareamento() {
    pareamento = { token: crypto.randomBytes(24).toString('hex'), ate: Date.now() + 10 * 60 * 1000 };
    return pareamento;
  }

  const pendentes = new Map(); // chave -> { resolver, codigo, nome, via }

  // Recebe o "olá" de um celular e decide: entra, espera aprovação ou é recusado.
  // via: 'direto' (QR + rede) ou 'conta' (relay, mesma conta do GitHub, garantida pelo relay).
  function aceitarOla(ola, via) {
    if (!ola || typeof ola.chave !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(ola.chave)) return Promise.resolve({ erro: 'chave inválida' });
    const prova = abrirSelo(ola.prova || {}, identidade.sec, ola.chave);
    if (!prova || typeof prova.ts !== 'number' || Math.abs(Date.now() - prova.ts) > 5 * 60 * 1000) return Promise.resolve({ erro: 'prova inválida' });
    const nome = String(prova.nome || ola.nome || 'Celular').slice(0, 60);
    const entrar = (novo) => {
      let a = autorizados.find((x) => x.chave === ola.chave);
      if (!a) { a = { chave: ola.chave, nome, via, desde: Date.now() }; autorizados.push(a); }
      a.nome = nome; a.visto = Date.now();
      salvar();
      if (novo) enviar('aparelhos:mudou', listar());
      return { ok: true, canal: new Canal(identidade.sec, ola.chave), aparelho: a };
    };
    if (autorizados.some((x) => x.chave === ola.chave)) return Promise.resolve(entrar(false));
    if (typeof prova.token === 'string' && prova.token.length === 48 && pareamento && Date.now() < pareamento.ate
      && crypto.timingSafeEqual(Buffer.from(prova.token), Buffer.from(pareamento.token))) {
      pareamento = null; // uso único
      return Promise.resolve(entrar(true));
    }
    if (via === 'conta') {
      // Mesma conta do GitHub, mas aparelho novo: o Mac pergunta e mostra o código para conferir.
      const codigo = codigoDeConfirmacao(identidade.pub, ola.chave);
      return new Promise((resolver) => {
        pendentes.get(ola.chave)?.resolver({ erro: 'substituído' });
        const tempo = setTimeout(() => { pendentes.delete(ola.chave); resolver({ erro: 'ninguém aprovou a tempo' }); enviar('aparelhos:pedido', null); }, 2 * 60 * 1000);
        pendentes.set(ola.chave, { codigo, nome, via, resolver: (r) => { clearTimeout(tempo); resolver(r); } });
        enviar('aparelhos:pedido', { chave: ola.chave, nome, codigo });
      });
    }
    return Promise.resolve({ erro: 'aparelho não autorizado' });
  }

  function responder(chave, aprovado) {
    const p = pendentes.get(chave);
    if (!p) return false;
    pendentes.delete(chave);
    if (!aprovado) { p.resolver({ erro: 'recusado no Mac' }); return true; }
    let a = autorizados.find((x) => x.chave === chave);
    if (!a) { a = { chave, nome: p.nome, via: p.via, desde: Date.now() }; autorizados.push(a); salvar(); }
    enviar('aparelhos:mudou', listar());
    p.resolver({ ok: true, canal: new Canal(identidade.sec, chave), aparelho: a });
    return true;
  }

  function codigoPendente(chave) { return pendentes.get(chave)?.codigo || null; }
  function listar() { return autorizados.map(({ chave, nome, via, desde, visto, push }) => ({ chave, nome, via, desde, visto, temPush: !!push })); }
  function remover(chave) { autorizados = autorizados.filter((a) => a.chave !== chave); salvar(); enviar('aparelhos:mudou', listar()); }
  function guardarPush(chave, token) {
    const a = autorizados.find((x) => x.chave === chave);
    if (!a || typeof token !== 'string' || !/^ExponentPushToken\[[\w-]+\]$/.test(token)) return;
    a.push = token; salvar();
  }
  const comPush = () => autorizados.filter((a) => a.push);
  const autorizado = (chave) => autorizados.some((a) => a.chave === chave);

  return { identidade: () => ({ pub: identidade.pub }), segredo: () => identidade.sec, novoPareamento, aceitarOla, responder, codigoPendente, listar, remover, guardarPush, comPush, autorizado };
}

module.exports = { criarAparelhos };
