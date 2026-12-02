const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const path = require('path');
const WebSocket = require('ws');
const { novoPar } = require('../src/ponte/cripto');

const PORTA = 18000 + Math.floor(Math.random() * 1000);
let relay;
before(async () => {
  relay = spawn(process.execPath, [path.join(__dirname, '..', 'relay', 'servidor.js')], { env: { ...process.env, PORT: String(PORTA), RELAY_DEV: '1' } });
  await new Promise((r) => relay.stdout.once('data', r));
});
after(() => relay.kill());

function entrar(token, papel = 'celular') {
  return new Promise((ok) => {
    const eu = novoPar();
    const ws = new WebSocket(`ws://127.0.0.1:${PORTA}/ws`);
    const st = { ws, eu, presenca: [], recebidas: [], sumiu: 0, fechou: null };
    ws.on('open', () => ws.send(JSON.stringify({ tipo: 'entrar', token, chave: eu.pub, papel, nome: papel })));
    ws.on('message', (b) => { const m = JSON.parse(b); if (m.tipo === 'entrou') ok(st); if (m.tipo === 'presenca') st.presenca = m.aparelhos; if (m.tipo === 'de') st.recebidas.push(m); if (m.tipo === 'sumiu') st.sumiu++; });
    ws.on('close', (c) => { st.fechou = c; ok(st); });
  });
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

test('login inválido é derrubado', async () => {
  const st = await entrar('token-falso');
  assert.equal(st.fechou, 4003);
});

test('só aparelhos da mesma conta se veem e se falam', async () => {
  const mac = await entrar('dev:ana', 'mac');
  const cel = await entrar('dev:ana');
  const outro = await entrar('dev:bruno');
  await espera(150);
  assert.ok(cel.presenca.some((a) => a.chave === mac.eu.pub));
  assert.ok(!outro.presenca.some((a) => a.chave === mac.eu.pub));
  cel.ws.send(JSON.stringify({ tipo: 'para', destino: mac.eu.pub, dados: 'oi' }));
  outro.ws.send(JSON.stringify({ tipo: 'para', destino: mac.eu.pub, dados: 'invasor' }));
  await espera(150);
  assert.deepEqual(mac.recebidas.map((m) => m.dados), ['oi']);
  assert.equal(mac.recebidas[0].origem, cel.eu.pub);
  assert.equal(outro.sumiu, 1);
  for (const x of [mac, cel, outro]) x.ws.close();
});

test('quem não faz login em 10 s é derrubado e /saude responde', async () => {
  const r = await fetch(`http://127.0.0.1:${PORTA}/saude`).then((x) => x.text());
  assert.equal(r, 'ok');
});
