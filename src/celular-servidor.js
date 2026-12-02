// Plexi no celular: servidor HTTP + WebSocket que mostra os terminais e os agentes no navegador do celular.
// Só liga quando a pessoa pede, exige um token secreto e escuta no IP do Tailscale (ou da rede local).
const { ipcMain, app } = require('electron');
const http = require('http');
const https = require('https');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');
const { execFileSync, execFile } = require('child_process');
const { criarSessao } = require('./ponte/sessao');
const { criarAparelhos } = require('./ponte/aparelhos');
const { criarPar } = require('./ponte/par');
const { criarConta } = require('./ponte/conta');

const RAIZ = path.join(__dirname, '..');
const ARQUIVOS = {
  '/': ['src/celular/index.html', 'text/html; charset=utf-8'],
  '/app.js': ['src/celular/app.js', 'text/javascript; charset=utf-8'],
  '/app.css': ['src/celular/app.css', 'text/css; charset=utf-8'],
  '/xterm.js': ['node_modules/@xterm/xterm/lib/xterm.js', 'text/javascript; charset=utf-8'],
  '/xterm.css': ['node_modules/@xterm/xterm/css/xterm.css', 'text/css; charset=utf-8'],
  '/fit.js': ['node_modules/@xterm/addon-fit/lib/addon-fit.js', 'text/javascript; charset=utf-8'],
};

function enderecos() {
  const saida = { tailscale: null, local: null };
  for (const [nome, lista] of Object.entries(os.networkInterfaces())) {
    for (const i of lista || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const [a, b] = i.address.split('.').map(Number);
      if (a === 100 && b >= 64 && b <= 127) saida.tailscale ||= i.address; // 100.64.0.0/10
      else if (/^en\d/.test(nome) && (a === 192 || a === 10 || (a === 172 && b >= 16 && b <= 31))) saida.local ||= i.address;
    }
  }
  return saida;
}

// ---------- certificado HTTPS do Tailscale (nome *.ts.net) ----------
const CLI_TAILSCALE = ['/Applications/Tailscale.app/Contents/MacOS/Tailscale', '/opt/homebrew/bin/tailscale', '/usr/local/bin/tailscale'].find((c) => fs.existsSync(c));
const rodarTs = (args, tempo = 8000) => new Promise((res) => {
  if (!CLI_TAILSCALE) return res(null);
  execFile(CLI_TAILSCALE, args, { timeout: tempo, maxBuffer: 4 * 1024 * 1024 }, (erro, saida, err) => res(erro ? { erro: (err || erro.message).trim() } : { saida }));
});
async function infoTailscale() {
  const r = await rodarTs(['status', '--json']);
  if (!r?.saida) return null;
  try {
    const d = JSON.parse(r.saida);
    return { nome: String(d.Self?.DNSName || '').replace(/\.$/, ''), https: Array.isArray(d.CertDomains) && d.CertDomains.length > 0 };
  } catch { return null; }
}
async function certificadoTailscale(pasta) {
  // Teste local (só fora do app instalado): PLEXI_CERT_TESTE=<pasta com ts.crt, ts.key e nome.txt>.
  if (process.env.PLEXI_CERT_TESTE && !app.isPackaged) {
    const d = process.env.PLEXI_CERT_TESTE;
    try { return { nome: fs.readFileSync(path.join(d, 'nome.txt'), 'utf8').trim(), cert: fs.readFileSync(path.join(d, 'ts.crt')), key: fs.readFileSync(path.join(d, 'ts.key')) }; } catch { return null; }
  }
  const ts = await infoTailscale();
  if (!ts?.nome || !ts.https) return { semHttps: true, nome: ts?.nome };
  const crt = path.join(pasta, 'tailscale.crt');
  const key = path.join(pasta, 'tailscale.key');
  const r = await rodarTs(['cert', '--cert-file', crt, '--key-file', key, ts.nome], 60000);
  if (r?.erro) return { semHttps: true, nome: ts.nome, erro: r.erro };
  try { fs.chmodSync(key, 0o600); } catch {}
  try { return { nome: ts.nome, cert: fs.readFileSync(crt), key: fs.readFileSync(key) }; } catch { return { semHttps: true, nome: ts.nome }; }
}

function criar({ tmuxArgs, TMUX, ambiente, pty, ler, gravar, enviar }) {
  let servidor = null;
  let wss = null;
  let info = null;
  let snapshot = { paineis: [], tema: {} };
  const clientes = new Map(); // ws -> { id, ip, aparelho, desde }
  const falhas = new Map(); // ip -> { n, ate }
  let desligarEm = null;
  let ultimoUso = Date.now();

  // A chave do celular mora fora da pasta de configuração (que a IA de personalização lê), só para o dono.
  const ARQ_CHAVE = path.join(app.getPath('userData'), 'celular-chave');
  const lerChave = () => { try { const t = fs.readFileSync(ARQ_CHAVE, 'utf8').trim(); return /^[a-f0-9]{48}$/.test(t) ? t : null; } catch { return null; } };
  const gravarChave = (t) => { fs.mkdirSync(path.dirname(ARQ_CHAVE), { recursive: true, mode: 0o700 }); fs.writeFileSync(ARQ_CHAVE, t, { mode: 0o600 }); fs.chmodSync(ARQ_CHAVE, 0o600); };
  const novaChave = () => { const t = crypto.randomBytes(24).toString('hex'); gravarChave(t); return t; };
  const configCelular = () => {
    let c = {};
    try { c = ler('config.json'); } catch {}
    c.celular ||= {};
    let token = lerChave();
    if (c.celular.token) { // versão antiga guardava no config.json: muda de lugar
      if (!token && /^[a-f0-9]{48}$/.test(c.celular.token)) { token = c.celular.token; gravarChave(token); }
      delete c.celular.token;
      gravar('config.json', JSON.stringify(c, null, 2) + '\n');
    }
    return { ...c.celular, token: token || novaChave() };
  };

  const mandar = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  // Todas as sessões ativas (página web, app direto, app pela conta) recebem o mesmo retrato.
  const sessoes = new Set();
  const espalhar = (msg) => { for (const s of sessoes) { try { s.mandar(msg); } catch {} } };
  let nomeMac = null;
  const nomeDoMac = () => { if (nomeMac) return nomeMac; try { nomeMac = execFileSync('/usr/sbin/scutil', ['--get', 'ComputerName'], { encoding: 'utf8' }).trim(); } catch { nomeMac = os.hostname(); } return nomeMac; };
  const aparelhos = criarAparelhos({ pastaPrivada: app.getPath('userData'), enviar });

  function novaSessao({ mandar: mandarSessao, aparelho }) {
    const c = configCelular();
    const reg = { mandar: mandarSessao };
    const s = criarSessao({
      mandar: mandarSessao, TMUX, tmuxArgs, pty, ambiente, idsConhecidos, somenteLeitura: !!c.somenteLeitura,
      aoUso: () => { ultimoUso = Date.now(); },
      aoPush: (token) => { if (aparelho) aparelhos.guardarPush(aparelho.chave, token); },
    });
    sessoes.add(reg);
    enviar('celular:clientes', sessoes.size);
    return {
      receber: s.receber,
      inicio: () => mandarSessao({ tipo: 'estado', ...snapshot, somenteLeitura: !!c.somenteLeitura }),
      fechar: () => { s.fechar(); sessoes.delete(reg); enviar('celular:clientes', sessoes.size); },
    };
  }
  const conta = criarConta({ pastaPrivada: app.getPath('userData'), ler, enviar, aparelhos, novaSessao, nomeDoMac });

  // ---------- notificações no celular (pelo serviço de push do Expo) ----------
  const estadosAntes = new Map();
  async function notificarMudancas(snap) {
    const destinos = aparelhos.comPush();
    for (const p of snap.paineis || []) {
      const agora = p.agente?.estado;
      const antes = estadosAntes.get(p.id);
      estadosAntes.set(p.id, agora);
      if (!destinos.length || !antes || antes === agora || !['pede', 'pronto'].includes(agora)) continue;
      if (configCelular().notificacoes === false) continue;
      const corpo = agora === 'pede' ? 'pede você' : 'terminou';
      const msgs = destinos.map((a) => ({ to: a.push, title: p.nome, body: `${corpo} · ${nomeDoMac()}`, sound: 'default', data: { painel: p.id, mac: aparelhos.identidade().pub } }));
      fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(msgs) }).catch(() => {});
    }
  }
  const idsConhecidos = () => new Set((snapshot.paineis || []).map((p) => p.id));
  const ipDe = (req) => String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const bloqueado = (ip) => (falhas.get(ip)?.ate || 0) > Date.now();
  function errou(ip) {
    const f = falhas.get(ip) || { n: 0, ate: 0 };
    f.n++;
    if (f.n >= 10) { f.ate = Date.now() + 15 * 60 * 1000; f.n = 0; enviar('celular:alerta', `Muitas tentativas erradas de ${ip}: bloqueado por 15 minutos.`); }
    falhas.set(ip, f);
  }
  const aparelhoDe = (ua = '') => (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : 'Navegador');

  ipcMain.on('celular:estado', (_e, snap) => {
    snapshot = snap;
    if (!sessoes.size && !aparelhos.comPush().length) return;
    espalhar({ tipo: 'estado', ...snapshot, somenteLeitura: !!configCelular().somenteLeitura });
    notificarMudancas(snap);
  });

  function tokenDe(req) {
    const url = new URL(req.url, 'http://x');
    const daUrl = url.searchParams.get('t');
    const cookie = (req.headers.cookie || '').match(/plexi_t=([a-f0-9]+)/)?.[1];
    return { daUrl, cookie };
  }
  const igual = (a, b) => !!a && !!b && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

  async function ligar() {
    if (servidor) return estadoAtual();
    const c = configCelular();
    const ips = enderecos();
    const rede = c.rede === 'local' ? 'local' : 'tailscale';
    const host = rede === 'local' ? ips.local : ips.tailscale;
    if (!host) return { erro: rede === 'tailscale' ? 'Não achei o Tailscale ligado neste Mac. Ligue o Tailscale ou escolha "rede de casa".' : 'Não achei a rede local (Wi-Fi ou cabo).' };
    const porta = Number(c.porta) || 4780;
    const token = c.token;
    // Pelo Tailscale, tenta HTTPS com o certificado do nome *.ts.net (se estiver liberado no painel do Tailscale).
    const cert = rede === 'tailscale' && c.https !== false ? await certificadoTailscale(app.getPath('userData')) : null;
    const seguro = !!(cert?.cert && cert?.key);
    const nomeHost = seguro ? cert.nome : host;
    avisoHttps = rede === 'tailscale' && !seguro ? (cert?.erro ? `HTTPS: ${cert.erro}` : 'Para HTTPS, ligue "HTTPS Certificates" em login.tailscale.com/admin/dns e desligue/ligue de novo.') : '';
    const hostValido = `${nomeHost}:${porta}`;
    const origemValida = `${seguro ? 'https' : 'http'}://${hostValido}`;
    const somenteLeitura = !!c.somenteLeitura;
    const CABECALHOS = {
      'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src ${seguro ? 'wss' : 'ws'}://${hostValido}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      ...(seguro ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    };

    const tratar = (req, res) => {
      const ip = ipDe(req);
      // Só aceita o endereço certo (bloqueia DNS rebinding) e só métodos de leitura.
      if (req.headers.host !== hostValido || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(400); return res.end(); }
      if (bloqueado(ip)) { res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Muitas tentativas. Espere 15 minutos.'); }
      const url = new URL(req.url, 'http://x');
      const { daUrl, cookie } = tokenDe(req);
      if (url.pathname === '/' && daUrl) {
        if (!igual(daUrl, token)) { errou(ip); res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Chave errada.'); }
        res.writeHead(302, { ...CABECALHOS, 'Set-Cookie': `plexi_t=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30 * 24 * 3600}${seguro ? '; Secure' : ''}`, Location: '/' });
        return res.end();
      }
      if (!igual(cookie, token)) { if (cookie) errou(ip); res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Plexi: abra pelo QR code do app.'); }
      const arq = ARQUIVOS[url.pathname];
      if (!arq) { res.writeHead(404); return res.end(); }
      fs.readFile(path.join(RAIZ, arq[0]), (erro, dados) => {
        if (erro) { res.writeHead(500); return res.end(); }
        res.writeHead(200, { ...CABECALHOS, 'Content-Type': arq[1] });
        res.end(dados);
      });
    };
    servidor = seguro ? https.createServer({ key: cert.key, cert: cert.cert, minVersion: 'TLSv1.2' }, tratar) : http.createServer(tratar);

    wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
    servidor.on('upgrade', (req, socket, head) => {
      const ip = ipDe(req);
      // App nativo: sem cookie e sem Origin; quem prova é a chave do aparelho (cifra de ponta a ponta).
      if (new URL(req.url, 'http://x').pathname === '/app') {
        // O app no Android manda Origin = o próprio endereço do Mac; outro site nunca passa daqui.
        if (bloqueado(ip) || req.headers.host !== hostValido || (req.headers.origin && req.headers.origin !== origemValida)) { socket.destroy(); return; }
        wss.handleUpgrade(req, socket, head, (ws) => conectarApp(ws, ip));
        return;
      }
      const { cookie } = tokenDe(req);
      // Mesma origem, mesmo endereço e chave certa; senão, derruba.
      const ok = !bloqueado(ip) && req.headers.host === hostValido && req.headers.origin === origemValida
        && igual(cookie, token) && new URL(req.url, 'http://x').pathname === '/ws';
      if (!ok) { if (cookie) errou(ip); socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => conectar(ws, { ip, aparelho: aparelhoDe(req.headers['user-agent']), somenteLeitura }));
    });

    await new Promise((res, rej) => { servidor.once('error', rej); servidor.listen(porta, host, res); }).catch((e) => { servidor = null; throw e; });
    // Desliga sozinho depois de um tempo sem nenhum celular usando.
    const limite = Number(c.desligarSemUsoMin ?? 60);
    ultimoUso = Date.now();
    clearInterval(desligarEm);
    if (limite > 0) desligarEm = setInterval(() => {
      if (clientes.size === 0 && Date.now() - ultimoUso > limite * 60 * 1000) { desligar(); enviar('celular:alerta', `Ver no celular desligou sozinho: ${limite} min sem uso.`); }
    }, 30 * 1000);
    const url = `${origemValida}/?t=${token}`;
    info = { url, urlCurta: origemValida, rede, host: nomeHost, porta, seguro, ip: host, qr: await QR.toDataURL(url, { margin: 1, width: 320, color: { dark: '#1A0B2EFF', light: '#FFFFFFFF' } }) };
    return estadoAtual();
  }

  // Página web no navegador do celular (cookie).
  function conectar(ws, { ip, aparelho }) {
    const cliente = { id: crypto.randomBytes(6).toString('hex'), ip, aparelho, desde: Date.now() };
    clientes.set(ws, cliente);
    ultimoUso = Date.now();
    enviar('celular:conectou', cliente);
    const sessao = novaSessao({ mandar: (m) => mandar(ws, m) });
    sessao.inicio();
    ws.on('message', (bruto) => { let m; try { m = JSON.parse(bruto); } catch { return; } sessao.receber(m); });
    ws.on('close', () => { clientes.delete(ws); sessao.fechar(); });
  }

  // App nativo pela rede (Tailscale ou Wi-Fi): tudo cifrado de ponta a ponta.
  function conectarApp(ws, ip) {
    const cliente = { id: crypto.randomBytes(6).toString('hex'), ip, aparelho: 'App', desde: Date.now() };
    const par = criarPar({
      aparelhos, via: 'direto', nomeDoMac, novaSessao: (o) => { cliente.aparelho = `App · ${o.aparelho?.nome || 'celular'}`; clientes.set(ws, cliente); enviar('celular:conectou', cliente); return novaSessao(o); },
      enviarBruto: (dados) => { if (ws.readyState === 1) ws.send(dados); },
      aoFim: () => { errou(ip); setTimeout(() => ws.close(), 100); },
    });
    ws.on('message', (bruto) => par.receber(bruto.toString()));
    ws.on('close', () => { clientes.delete(ws); par.fechar(); });
  }

  function desligar() {
    for (const ws of clientes.keys()) { try { ws.close(); } catch {} }
    clearInterval(desligarEm);
    clientes.clear();
    try { wss?.close(); } catch {}
    try { servidor?.close(); } catch {}
    servidor = null; wss = null; info = null;
    enviar('celular:clientes', 0);
    return estadoAtual();
  }

  let avisoHttps = '';
  const estadoAtual = () => {
    const c = configCelular();
    return { ligado: !!servidor, ...(info || {}), clientes: clientes.size, aparelhos: [...clientes.values()], enderecos: enderecos(),
      rede: info?.rede || c.rede || 'tailscale', avisoHttps, somenteLeitura: !!c.somenteLeitura, desligarSemUsoMin: c.desligarSemUsoMin ?? 60 };
  };

  ipcMain.handle('celular:ligar', async () => { try { return await ligar(); } catch (e) { return { erro: e.code === 'EADDRINUSE' ? 'A porta já está em uso. Troque celular.porta no config.json.' : e.message }; } });
  ipcMain.handle('celular:desligar', () => desligar());
  ipcMain.handle('celular:estado', () => estadoAtual());
  ipcMain.handle('celular:rede', (_e, rede) => {
    const c = ler('config.json'); c.celular ||= {}; c.celular.rede = rede === 'local' ? 'local' : 'tailscale';
    gravar('config.json', JSON.stringify(c, null, 2) + '\n');
    return true;
  });
  ipcMain.handle('celular:desconectar', (_e, id) => {
    for (const [ws, c] of clientes) if (c.id === id) { try { ws.close(); } catch {} }
    return true;
  });
  ipcMain.handle('celular:opcoes', (_e, { somenteLeitura, desligarSemUsoMin } = {}) => {
    const c = ler('config.json'); c.celular ||= {};
    if (typeof somenteLeitura === 'boolean') c.celular.somenteLeitura = somenteLeitura;
    if (Number.isFinite(desligarSemUsoMin)) c.celular.desligarSemUsoMin = Math.max(0, Math.min(1440, desligarSemUsoMin));
    gravar('config.json', JSON.stringify(c, null, 2) + '\n');
    const estava = !!servidor;
    desligar();
    return estava ? ligar() : estadoAtual();
  });
  // ---------- aparelhos (app) e conta ----------
  ipcMain.handle('aparelhos:listar', () => aparelhos.listar());
  ipcMain.handle('aparelhos:remover', (_e, chave) => { aparelhos.remover(String(chave)); return aparelhos.listar(); });
  ipcMain.handle('aparelhos:responder', (_e, chave, sim) => aparelhos.responder(String(chave), !!sim));
  ipcMain.handle('aparelhos:parear', async () => {
    const r = conta.resumo();
    const direto = servidor && info ? { host: info.host, porta: info.porta, rede: info.rede, ...(info.seguro ? { tls: true } : {}) } : null;
    if (!direto && !(r.entrou && r.relay)) return { erro: 'Ligue o "Ver no celular" (rede) ou entre com o GitHub (relay) antes de parear.' };
    const p = aparelhos.novoPareamento();
    const dados = { v: 1, mac: nomeDoMac(), chave: aparelhos.identidade().pub, token: p.token, ...(direto || {}), ...(r.entrou && r.relay ? { relay: r.relay, login: r.login } : {}) };
    const link = `plexi://parear?d=${Buffer.from(JSON.stringify(dados)).toString('base64url')}`;
    return { link, ate: p.ate, qr: await QR.toDataURL(link, { margin: 1, width: 320, errorCorrectionLevel: 'M' }), codigo: aparelhos.identidade().pub.slice(0, 8) };
  });
  ipcMain.handle('conta:estado', () => conta.resumo());
  ipcMain.handle('conta:entrar', () => conta.comecarLogin());
  ipcMain.handle('conta:sair', () => { conta.sair(); return conta.resumo(); });
  ipcMain.handle('conta:configurar', (_e, { relay, githubClientId } = {}) => {
    const c = ler('config.json'); c.conta ||= {};
    if (typeof relay === 'string') c.conta.relay = relay.trim();
    if (typeof githubClientId === 'string') c.conta.githubClientId = githubClientId.trim();
    gravar('config.json', JSON.stringify(c, null, 2) + '\n');
    conta.conectar();
    return conta.resumo();
  });

  ipcMain.handle('celular:novoToken', () => {
    novaChave();
    const estava = !!servidor;
    desligar();
    return estava ? ligar() : estadoAtual();
  });

  return { desligar: () => { desligar(); conta.desconectar(false); } };
}

module.exports = { criar };
