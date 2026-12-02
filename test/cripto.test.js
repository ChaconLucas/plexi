const { test } = require('node:test');
const assert = require('node:assert/strict');
const { novoPar, selar, abrirSelo, Canal, codigoDeConfirmacao } = require('../src/ponte/cripto');

test('canal cifra e decifra nos dois sentidos', () => {
  const mac = novoPar(); const cel = novoPar();
  const a = new Canal(mac.sec, cel.pub); const b = new Canal(cel.sec, mac.pub);
  assert.deepEqual(b.abrir(a.fechar({ tipo: 'oi', x: 1 })), { tipo: 'oi', x: 1 });
  assert.deepEqual(a.abrir(b.fechar({ tipo: 'volta' })), { tipo: 'volta' });
});

test('canal recusa mensagem repetida (replay)', () => {
  const mac = novoPar(); const cel = novoPar();
  const a = new Canal(mac.sec, cel.pub); const b = new Canal(cel.sec, mac.pub);
  const m = a.fechar({ tipo: 'x' });
  assert.ok(b.abrir(m));
  assert.equal(b.abrir(m), null);
});

test('canal recusa mensagem alterada ou de outra chave', () => {
  const mac = novoPar(); const cel = novoPar(); const intruso = novoPar();
  const a = new Canal(mac.sec, cel.pub);
  const m = JSON.parse(a.fechar({ tipo: 'x' }));
  m.c = m.c.slice(0, -4) + 'AAAA';
  assert.equal(new Canal(cel.sec, mac.pub).abrir(JSON.stringify(m)), null);
  assert.equal(new Canal(intruso.sec, mac.pub).abrir(a.fechar({ tipo: 'y' })), null);
  assert.equal(new Canal(cel.sec, mac.pub).abrir('lixo'), null);
});

test('selo só abre com a chave certa', () => {
  const mac = novoPar(); const cel = novoPar(); const intruso = novoPar();
  const s = selar({ ts: 1 }, cel.sec, mac.pub);
  assert.deepEqual(abrirSelo(s, mac.sec, cel.pub), { ts: 1 });
  assert.equal(abrirSelo(s, intruso.sec, cel.pub), null);
});

test('código de confirmação é igual nos dois lados e tem 6 dígitos', () => {
  const a = novoPar().pub; const b = novoPar().pub;
  assert.equal(codigoDeConfirmacao(a, b), codigoDeConfirmacao(b, a));
  assert.match(codigoDeConfirmacao(a, b), /^\d{6}$/);
});
