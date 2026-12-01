// Plexi no celular: servidor HTTP + WebSocket que mostra os terminais e os agentes no navegador do celular.
// Só liga quando a pessoa pede, exige um token secreto e escuta no IP do Tailscale (ou da rede local).
const { ipcMain } = require('electron');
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
  const clientes = new Set();

  const configCelular = () => {
    let c = {};
    try { c = ler('config.json'); } catch {}
    c.celular ||= {};
    if (!c.celular.token) { c.celular.token = crypto.randomBytes(24).toString('hex'); gravar('config.json', JSON.stringify(c, null, 2) + '\n'); }
    return c.celular;
  };

  const mandar = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  const espalhar = (msg) => { for (const ws of clientes) mandar(ws, msg); };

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

    servidor = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://x');
      const { daUrl, cookie } = tokenDe(req);
      if (url.pathname === '/' && igual(daUrl, token)) {
        res.writeHead(302, { 'Set-Cookie': `plexi_t=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`, Location: '/' });
        return res.end();
      }
      if (!igual(cookie, token)) { res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Plexi: abra pelo QR code do app.'); }
      const arq = ARQUIVOS[url.pathname];
      if (!arq) { res.writeHead(404); return res.end(); }
      fs.readFile(path.join(RAIZ, arq[0]), (erro, dados) => {
        if (erro) { res.writeHead(500); return res.end(); }
        res.writeHead(200, { 'Content-Type': arq[1], 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' });
        res.end(dados);
      });
    });

    wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
    servidor.on('upgrade', (req, socket, head) => {
      const { cookie } = tokenDe(req);
      if (!igual(cookie, token) || new URL(req.url, 'http://x').pathname !== '/ws') { socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => conectar(ws));
    });

    await new Promise((res, rej) => { servidor.once('error', rej); servidor.listen(porta, host, res); }).catch((e) => { servidor = null; throw e; });
    const url = `http://${host}:${porta}/?t=${token}`;
    info = { url, urlCurta: `http://${host}:${porta}`, rede, host, porta, qr: await QR.toDataURL(url, { margin: 1, width: 320, color: { dark: '#1A0B2EFF', light: '#FFFFFFFF' } }) };
    return estadoAtual();
  }

  function conectar(ws) {
    clientes.add(ws);
    enviar('celular:clientes', clientes.size);
    const terminais = new Map(); // id -> pty
    mandar(ws, { tipo: 'estado', ...snapshot });
    ws.on('message', (bruto) => {
      let m;
      try { m = JSON.parse(bruto); } catch { return; }
      if (m.tipo === 'abrir' && typeof m.id === 'string' && /^[\w-]+$/.test(m.id)) {
        terminais.get(m.id)?.kill();
        const args = [...tmuxArgs, 'attach-session', ...(m.ajustar ? [] : ['-f', 'ignore-size']), '-t', `=${m.id}`];
        const p = pty.spawn(TMUX, args, { name: 'xterm-256color', cols: Math.max(20, m.cols || 80), rows: Math.max(5, m.rows || 30), env: ambiente() });
        terminais.set(m.id, p);
        p.onData((d) => mandar(ws, { tipo: 'dados', id: m.id, d }));
        p.onExit(() => { if (terminais.get(m.id) === p) { terminais.delete(m.id); mandar(ws, { tipo: 'saiu', id: m.id }); } });
      } else if (m.tipo === 'escrever') {
        terminais.get(m.id)?.write(String(m.d || ''));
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
    for (const ws of clientes) { try { ws.close(); } catch {} }
    clientes.clear();
    try { wss?.close(); } catch {}
    try { servidor?.close(); } catch {}
    servidor = null; wss = null; info = null;
    enviar('celular:clientes', 0);
    return estadoAtual();
  }

  const estadoAtual = () => ({ ligado: !!servidor, ...(info || {}), clientes: clientes.size, enderecos: enderecos(), rede: info?.rede || configCelular().rede || 'tailscale' });

  ipcMain.handle('celular:ligar', async () => { try { return await ligar(); } catch (e) { return { erro: e.code === 'EADDRINUSE' ? 'A porta já está em uso. Troque celular.porta no config.json.' : e.message }; } });
  ipcMain.handle('celular:desligar', () => desligar());
  ipcMain.handle('celular:estado', () => estadoAtual());
  ipcMain.handle('celular:rede', (_e, rede) => {
    const c = ler('config.json'); c.celular ||= {}; c.celular.rede = rede === 'local' ? 'local' : 'tailscale';
    gravar('config.json', JSON.stringify(c, null, 2) + '\n');
    return true;
  });
  ipcMain.handle('celular:novoToken', () => {
    const c = ler('config.json'); c.celular ||= {}; c.celular.token = crypto.randomBytes(24).toString('hex');
    gravar('config.json', JSON.stringify(c, null, 2) + '\n');
    const estava = !!servidor;
    desligar();
    return estava ? ligar() : estadoAtual();
  });

  return { desligar };
}

module.exports = { criar };
