// Plexi no celular: servidor HTTP + WebSocket que mostra os terminais e os agentes no navegador do celular.
// Só liga quando a pessoa pede, exige um token secreto e escuta no IP do Tailscale (ou da rede local).
const { ipcMain, app } = require('electron');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QR = require('qrcode');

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
  const espalhar = (msg) => { for (const ws of clientes.keys()) mandar(ws, msg); };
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

  ipcMain.on('celular:estado', (_e, snap) => { snapshot = snap; espalhar({ tipo: 'estado', ...snapshot }); });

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
    const hostValido = `${host}:${porta}`;
    const origemValida = `http://${hostValido}`;
    const somenteLeitura = !!c.somenteLeitura;
    const CABECALHOS = {
      'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src ws://${hostValido}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    };

    servidor = http.createServer((req, res) => {
      const ip = ipDe(req);
      // Só aceita o endereço certo (bloqueia DNS rebinding) e só métodos de leitura.
      if (req.headers.host !== hostValido || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(400); return res.end(); }
      if (bloqueado(ip)) { res.writeHead(429, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Muitas tentativas. Espere 15 minutos.'); }
      const url = new URL(req.url, 'http://x');
      const { daUrl, cookie } = tokenDe(req);
      if (url.pathname === '/' && daUrl) {
        if (!igual(daUrl, token)) { errou(ip); res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Chave errada.'); }
        res.writeHead(302, { ...CABECALHOS, 'Set-Cookie': `plexi_t=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30 * 24 * 3600}`, Location: '/' });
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
    });

    wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
    servidor.on('upgrade', (req, socket, head) => {
      const ip = ipDe(req);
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
    const url = `http://${host}:${porta}/?t=${token}`;
    info = { url, urlCurta: `http://${host}:${porta}`, rede, host, porta, qr: await QR.toDataURL(url, { margin: 1, width: 320, color: { dark: '#1A0B2EFF', light: '#FFFFFFFF' } }) };
    return estadoAtual();
  }

  function conectar(ws, { ip, aparelho, somenteLeitura }) {
    const cliente = { id: crypto.randomBytes(6).toString('hex'), ip, aparelho, desde: Date.now() };
    clientes.set(ws, cliente);
    ultimoUso = Date.now();
    enviar('celular:clientes', clientes.size);
    enviar('celular:conectou', cliente);
    const terminais = new Map(); // id -> pty
    mandar(ws, { tipo: 'estado', ...snapshot, somenteLeitura });
    ws.on('message', (bruto) => {
      let m;
      try { m = JSON.parse(bruto); } catch { return; }
      ultimoUso = Date.now();
      if (m.tipo === 'abrir' && typeof m.id === 'string' && /^[\w-]{1,64}$/.test(m.id) && idsConhecidos().has(m.id)) {
        terminais.get(m.id)?.kill();
        const flags = [...(somenteLeitura ? ['read-only'] : []), ...(m.ajustar && !somenteLeitura ? [] : ['ignore-size'])];
        const args = [...tmuxArgs, 'attach-session', ...(flags.length ? ['-f', flags.join(',')] : []), '-t', `=${m.id}`];
        const p = pty.spawn(TMUX, args, { name: 'xterm-256color', cols: Math.max(20, m.cols || 80), rows: Math.max(5, m.rows || 30), env: ambiente() });
        terminais.set(m.id, p);
        p.onData((d) => mandar(ws, { tipo: 'dados', id: m.id, d }));
        p.onExit(() => { if (terminais.get(m.id) === p) { terminais.delete(m.id); mandar(ws, { tipo: 'saiu', id: m.id }); } });
      } else if (m.tipo === 'escrever') {
        if (!somenteLeitura && typeof m.d === 'string' && m.d.length <= 64 * 1024) terminais.get(m.id)?.write(m.d);
      } else if (m.tipo === 'tamanho') {
        try { terminais.get(m.id)?.resize(Math.max(20, m.cols), Math.max(5, m.rows)); } catch {}
      } else if (m.tipo === 'fechar') {
        const p = terminais.get(m.id); terminais.delete(m.id); try { p?.kill(); } catch {}
      }
    });
    ws.on('close', () => {
      clientes.delete(ws);
      for (const p of terminais.values()) { try { p.kill(); } catch {} }
      enviar('celular:clientes', clientes.size);
    });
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

  const estadoAtual = () => {
    const c = configCelular();
    return { ligado: !!servidor, ...(info || {}), clientes: clientes.size, aparelhos: [...clientes.values()], enderecos: enderecos(),
      rede: info?.rede || c.rede || 'tailscale', somenteLeitura: !!c.somenteLeitura, desligarSemUsoMin: c.desligarSemUsoMin ?? 60 };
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
  ipcMain.handle('celular:novoToken', () => {
    novaChave();
    const estava = !!servidor;
    desligar();
    return estava ? ligar() : estadoAtual();
  });

  return { desligar };
}

module.exports = { criar };
