// Plexi: conta do GitHub (Device Flow) e conexão do Mac com o relay.
const path = require('path');
const fs = require('fs');
const WebSocket = require('ws');
const { criarPar } = require('./par');

function criarConta({ pastaPrivada, ler, enviar, aparelhos, novaSessao, nomeDoMac }) {
  const ARQ = path.join(pastaPrivada, 'conta.json');
  const lerConta = () => { try { return JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch { return null; } };
  const gravarConta = (c) => { fs.writeFileSync(ARQ, JSON.stringify(c), { mode: 0o600 }); fs.chmodSync(ARQ, 0o600); };
  const configConta = () => { try { return ler('config.json').conta || {}; } catch { return {}; } };

  let conta = lerConta(); // { token, login }
  let relay = null;
  let estado = 'desligado'; // desligado | conectando | conectado | erro
  let erro = '';
  let tentativas = 0;
  let religar = null;
  const pares = new Map(); // chave do celular -> par

  const avisar = () => enviar('conta:mudou', resumo());
  const resumo = () => ({
    entrou: !!conta?.token, login: conta?.login || '', relay: configConta().relay || '', clientId: !!configConta().githubClientId,
    estado, erro, celulares: [...pares.values()].filter((p) => p.pronto()).length,
  });

  // ---------- login: Device Flow ----------
  let fluxo = null;
  async function comecarLogin() {
    const clientId = configConta().githubClientId;
    if (!clientId) return { erro: 'Falta o Client ID do OAuth App do GitHub (config.json → conta.githubClientId).' };
    const r = await fetch('https://github.com/login/device/code', {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, scope: '' }),
    }).then((x) => x.json()).catch((e) => ({ error: e.message }));
    if (r.error || !r.device_code) return { erro: r.error_description || r.error || 'O GitHub não respondeu' };
    fluxo = { ...r, ate: Date.now() + r.expires_in * 1000, intervalo: (r.interval || 5) * 1000 };
    esperarLogin(clientId);
    return { codigo: r.user_code, endereco: r.verification_uri };
  }
  async function esperarLogin(clientId) {
    const f = fluxo;
    while (f === fluxo && Date.now() < f.ate) {
      await new Promise((r) => setTimeout(r, f.intervalo));
      if (f !== fluxo) return;
      const r = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, device_code: f.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }),
      }).then((x) => x.json()).catch(() => ({ error: 'rede' }));
      if (r.access_token) {
        const u = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${r.access_token}`, 'User-Agent': 'plexi' } }).then((x) => x.json()).catch(() => ({}));
        conta = { token: r.access_token, login: u.login || '' };
        gravarConta(conta);
        fluxo = null;
        avisar();
        conectar();
        return;
      }
      if (r.error === 'slow_down') f.intervalo += 5000;
      else if (r.error && !['authorization_pending', 'rede'].includes(r.error)) { fluxo = null; erro = r.error_description || r.error; avisar(); return; }
    }
  }
  function sair() {
    fluxo = null;
    conta = null;
    try { fs.unlinkSync(ARQ); } catch {}
    desconectar();
    avisar();
  }

  // ---------- relay ----------
  function conectar() {
    clearTimeout(religar);
    const url = configConta().relay;
    if (!conta?.token || !url) { estado = 'desligado'; avisar(); return; }
    if (!/^wss:\/\//.test(url) && !/^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) { estado = 'erro'; erro = 'O relay precisa ser wss:// (ou ws://localhost para testes).'; avisar(); return; }
    desconectar(false);
    estado = 'conectando'; erro = ''; avisar();
    const ws = new WebSocket(url, { maxPayload: 512 * 1024, handshakeTimeout: 10000 });
    relay = ws;
    ws.on('open', () => ws.send(JSON.stringify({ tipo: 'entrar', token: conta.token, chave: aparelhos.identidade().pub, papel: 'mac', nome: nomeDoMac() })));
    ws.on('message', (bruto) => {
      let m;
      try { m = JSON.parse(bruto); } catch { return; }
      if (m.tipo === 'entrou') { estado = 'conectado'; tentativas = 0; avisar(); }
      else if (m.tipo === 'de' && typeof m.origem === 'string' && typeof m.dados === 'string') {
        let par = pares.get(m.origem);
        const ehOla = m.dados.startsWith('{"tipo":"ola"');
        if (!par && !ehOla) return;
        if (ehOla) {
          par?.fechar();
          par = criarPar({
            aparelhos, via: 'conta', nomeDoMac, novaSessao,
            enviarBruto: (dados) => { if (ws.readyState === 1) ws.send(JSON.stringify({ tipo: 'para', destino: m.origem, dados })); },
            aoFim: () => { pares.delete(m.origem); avisar(); },
          });
          pares.set(m.origem, par);
        }
        Promise.resolve(par.receber(m.dados)).then(avisar);
      } else if (m.tipo === 'presenca') {
        const online = new Set((m.aparelhos || []).map((a) => a.chave));
        for (const [chave, par] of pares) if (!online.has(chave)) { par.fechar(); pares.delete(chave); }
        avisar();
      }
    });
    ws.on('close', (codigo) => {
      if (relay !== ws) return;
      for (const p of pares.values()) p.fechar();
      pares.clear();
      if (codigo === 4003) { estado = 'erro'; erro = 'O GitHub recusou o login. Entre de novo.'; avisar(); return; }
      estado = 'conectando'; avisar();
      const espera = Math.min(60000, 1000 * 2 ** Math.min(6, tentativas++));
      religar = setTimeout(conectar, espera);
    });
    ws.on('error', (e) => { erro = e.message; });
  }
  function desconectar(avisa = true) {
    clearTimeout(religar);
    const ws = relay;
    relay = null;
    try { ws?.close(); } catch {}
    for (const p of pares.values()) p.fechar();
    pares.clear();
    if (avisa) { estado = 'desligado'; avisar(); }
  }

  if (conta?.token) setTimeout(conectar, 1500);
  return { resumo, comecarLogin, sair, conectar, desconectar, pares };
}

module.exports = { criarConta };
