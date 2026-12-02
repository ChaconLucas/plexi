const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarAparelhos } = require('../src/ponte/aparelhos');
const { novoPar, selar, Canal } = require('../src/ponte/cripto');

const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plexi-teste-'));
const ola = (eu, macPub, extra = {}) => ({ tipo: 'ola', chave: eu.pub, prova: selar({ ts: Date.now(), nome: 'Teste', ...extra }, eu.sec, macPub) });

test('identidade e lista ficam só com o dono (600)', () => {
  const p = pasta();
  criarAparelhos({ pastaPrivada: p, enviar: () => {} });
  assert.equal(fs.statSync(path.join(p, 'identidade.json')).mode & 0o777, 0o600);
});

test('QR: chave de uso único', async () => {
  const ap = criarAparelhos({ pastaPrivada: pasta(), enviar: () => {} });
  const mac = ap.identidade().pub;
  const { token } = ap.novoPareamento();
  const r1 = await ap.aceitarOla(ola(novoPar(), mac, { token }), 'direto');
  assert.ok(r1.ok);
  const r2 = await ap.aceitarOla(ola(novoPar(), mac, { token }), 'direto');
  assert.ok(r2.erro);
});

test('aparelho já autorizado entra sem chave; estranho é recusado', async () => {
  const ap = criarAparelhos({ pastaPrivada: pasta(), enviar: () => {} });
  const mac = ap.identidade().pub;
  const eu = novoPar();
  await ap.aceitarOla(ola(eu, mac, { token: ap.novoPareamento().token }), 'direto');
  assert.ok((await ap.aceitarOla(ola(eu, mac), 'direto')).ok);
  assert.equal((await ap.aceitarOla(ola(novoPar(), mac), 'direto')).erro, 'aparelho não autorizado');
});

test('prova velha (mais de 5 min) ou com chave errada é recusada', async () => {
  const ap = criarAparelhos({ pastaPrivada: pasta(), enviar: () => {} });
  const mac = ap.identidade().pub;
  const eu = novoPar();
  const velho = { tipo: 'ola', chave: eu.pub, prova: selar({ ts: Date.now() - 10 * 60 * 1000 }, eu.sec, mac) };
  assert.equal((await ap.aceitarOla(velho, 'direto')).erro, 'prova inválida');
  const trocada = { tipo: 'ola', chave: novoPar().pub, prova: selar({ ts: Date.now() }, eu.sec, mac) };
  assert.equal((await ap.aceitarOla(trocada, 'direto')).erro, 'prova inválida');
});

test('pela conta: aparelho novo espera aprovação e recebe canal que funciona', async () => {
  const pedidos = [];
  const ap = criarAparelhos({ pastaPrivada: pasta(), enviar: (canal, d) => canal === 'aparelhos:pedido' && d && pedidos.push(d) });
  const mac = ap.identidade().pub;
  const eu = novoPar();
  const espera = ap.aceitarOla(ola(eu, mac), 'conta');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(pedidos.length, 1);
  assert.match(pedidos[0].codigo, /^\d{6}$/);
  ap.responder(eu.pub, true);
  const r = await espera;
  assert.ok(r.ok);
  assert.deepEqual(new Canal(eu.sec, mac).abrir(r.canal.fechar({ tipo: 'bemvindo' })), { tipo: 'bemvindo' });
});

test('pela conta: recusar no Mac nega a entrada', async () => {
  const ap = criarAparelhos({ pastaPrivada: pasta(), enviar: () => {} });
  const eu = novoPar();
  const espera = ap.aceitarOla(ola(eu, ap.identidade().pub), 'conta');
  await new Promise((r) => setTimeout(r, 10));
  ap.responder(eu.pub, false);
  assert.ok((await espera).erro);
});

test('push só aceita token do Expo', async () => {
  const ap = criarAparelhos({ pastaPrivada: pasta(), enviar: () => {} });
  const eu = novoPar();
  await ap.aceitarOla(ola(eu, ap.identidade().pub, { token: ap.novoPareamento().token }), 'direto');
  ap.guardarPush(eu.pub, 'https://evil.example/');
  assert.equal(ap.comPush().length, 0);
  ap.guardarPush(eu.pub, 'ExponentPushToken[abc-123]');
  assert.equal(ap.comPush().length, 1);
});
