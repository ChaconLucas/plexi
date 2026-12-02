// Plexi: processo principal. Cada painel é uma sessão do tmux (servidor próprio: tmux -L plexi).
// A janela só "assiste" as sessões, então fechar ou travar o Plexi não mata nada.
const { app, BrowserWindow, ipcMain, Menu, Notification, shell, clipboard, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile, execFileSync, spawn } = require('child_process');
const pty = require('@lydell/node-pty');
// Segurança: só a página do próprio Plexi conversa com o processo principal.
const PAGINA = require('url').pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
function confiavel(e) {
  const url = e?.senderFrame?.url || '';
  return url === PAGINA || url.startsWith(PAGINA + '#') || url.startsWith(PAGINA + '?');
}
{
  const handle = ipcMain.handle.bind(ipcMain);
  const on = ipcMain.on.bind(ipcMain);
  ipcMain.handle = (canal, fn) => handle(canal, (e, ...a) => { if (!confiavel(e)) throw new Error('Plexi: pedido de origem não confiável'); return fn(e, ...a); });
  ipcMain.on = (canal, fn) => on(canal, (e, ...a) => { if (confiavel(e)) fn(e, ...a); });
}
const extrasMain = require('./extras-main');
const celular = require('./celular-servidor');

// PLEXI_CASA / PLEXI_SOCKET: rodar uma cópia isolada (testes) sem mexer no Plexi do dia a dia.
const CASA = process.env.PLEXI_CASA || path.join(os.homedir(), '.config', 'plexi');
const PADRAO = path.join(__dirname, '..', 'padrao');
const SOCKET = process.env.PLEXI_SOCKET || 'plexi';
if (process.env.PLEXI_CASA) app.setPath('userData', path.join(CASA, '.electron'));
const CONF_TMUX = path.join(CASA, 'tmux.conf');
const TMUX = ['/opt/homebrew/bin/tmux', '/usr/local/bin/tmux', '/usr/bin/tmux'].find((p) => fs.existsSync(p)) || 'tmux';
const SHELL = process.env.SHELL || '/bin/zsh';

let janela = null;
let extras = null;
let servidorCelular = null;
const ptys = new Map(); // id do painel -> pty do "tmux attach"

// ---------- ambiente ----------
// Aberto pelo Finder, o app recebe um PATH mínimo; pega o do shell de login.
try {
  const p = execFileSync(SHELL, ['-lc', 'printf %s "$PATH"'], { encoding: 'utf8', timeout: 4000 });
  if (p) process.env.PATH = p;
} catch {}

function ambiente(extra = {}) {
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', TERM_PROGRAM: 'Plexi', ...extra };
  delete env.TMUX;
  delete env.TMUX_PANE;
  if (!env.LANG) env.LANG = 'pt_BR.UTF-8';
  if (!env.LC_CTYPE) env.LC_CTYPE = 'UTF-8';
  return env;
}

function expandir(p) {
  if (!p) return os.homedir();
  return p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p;
}

// ---------- pasta de configuração ----------
// Quem usava a versão antiga (Mesa, em ~/.config/mesa) leva a configuração junto.
function migrarDaMesa() {
  const antiga = path.join(os.homedir(), '.config', 'mesa');
  if (process.env.PLEXI_CASA || fs.existsSync(CASA) || !fs.existsSync(antiga)) return;
  fs.cpSync(antiga, CASA, { recursive: true });
  for (const f of ['config.json', 'tema.json']) {
    const arq = path.join(CASA, f);
    try { fs.writeFileSync(arq, fs.readFileSync(arq, 'utf8').replace(/MESA_/g, 'PLEXI_').replace(/"MESA"/g, '"PLEXI"')); } catch {}
  }
}

function prepararCasa() {
  migrarDaMesa();
  fs.mkdirSync(CASA, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(CASA, 'temas'), { recursive: true });
  fs.mkdirSync(path.join(CASA, 'avisos'), { recursive: true });
  for (const f of ['tema.json', 'estilo.css', 'config.json', 'layouts.json', 'tmux.conf', 'favoritos.json']) {
    const destino = path.join(CASA, f);
    if (!fs.existsSync(destino)) fs.copyFileSync(path.join(PADRAO, f), destino);
  }
  // O guia e os temas prontos acompanham a versão do app.
  fs.copyFileSync(path.join(PADRAO, 'LEIA-ME-IA.md'), path.join(CASA, 'LEIA-ME-IA.md'));
  for (const t of fs.readdirSync(path.join(PADRAO, 'temas'))) {
    fs.copyFileSync(path.join(PADRAO, 'temas', t), path.join(CASA, 'temas', t));
  }
  protegerCasa();
  // config.json e tema.json: completa com chaves novas sem mexer no que ele já mudou.
  for (const f of ['config.json', 'tema.json']) {
    try {
      const atual = JSON.parse(fs.readFileSync(path.join(CASA, f), 'utf8'));
      const padrao = JSON.parse(fs.readFileSync(path.join(PADRAO, f), 'utf8'));
      if (f === 'tema.json' && atual.vidro && 'vibrancia' in atual.vidro && !('desfoqueDoMac' in atual.vidro)) {
        atual.vidro.desfoqueDoMac = atual.vidro.vibrancia === true;
      }
      if (f === 'tema.json' && atual.vidro) delete atual.vidro.vibrancia;
      const juntado = completar(atual, padrao);
      if (JSON.stringify(juntado) !== JSON.stringify(atual)) gravar(f, JSON.stringify(juntado, null, 2) + '\n');
    } catch {}
  }
}

function completar(atual, padrao) {
  if (typeof padrao !== 'object' || padrao === null || Array.isArray(padrao)) return atual === undefined ? padrao : atual;
  const saida = { ...atual };
  for (const k of Object.keys(padrao)) saida[k] = k in (atual || {}) ? completar(atual[k], padrao[k]) : padrao[k];
  return saida;
}

function ler(nome, json = true) {
  const texto = fs.readFileSync(path.join(CASA, nome), 'utf8');
  return json ? JSON.parse(texto) : texto;
}

function gravar(nome, texto) {
  const destino = path.join(CASA, nome);
  const tmp = destino + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, texto, { mode: 0o600 });
  fs.renameSync(tmp, destino);
}

// A pasta guarda a chave do celular: só o dono lê.
function protegerCasa() {
  try { fs.chmodSync(CASA, 0o700); } catch {}
  const andar = (pasta) => {
    for (const i of fs.readdirSync(pasta, { withFileTypes: true })) {
      const c = path.join(pasta, i.name);
      try { i.isDirectory() ? (fs.chmodSync(c, 0o700), andar(c)) : fs.chmodSync(c, 0o600); } catch {}
    }
  };
  try { andar(CASA); } catch {}
}

function lerTudo() {
  const r = { casa: CASA, erros: {} };
  for (const [chave, arquivo, json] of [
    ['tema', 'tema.json', true],
    ['config', 'config.json', true],
    ['layouts', 'layouts.json', true],
    ['estilo', 'estilo.css', false],
    ['favoritos', 'favoritos.json', true],
  ]) {
    try { r[chave] = ler(arquivo, json); } catch (e) { r.erros[chave] = e.message; }
  }
  try { r.estado = ler('estado.json'); } catch { r.estado = null; }
  r.temas = listarTemas();
  return r;
}

function listarTemas() {
  const pasta = path.join(CASA, 'temas');
  return fs.readdirSync(pasta).filter((f) => f.endsWith('.json')).map((f) => {
    try { const t = JSON.parse(fs.readFileSync(path.join(pasta, f), 'utf8')); return { arquivo: f, nome: t.nome || f, destaque: t.cores?.destaque, destaque2: t.cores?.destaque2, fundo: t.cores?.fundo, fundoAscii: t.fundo?.ascii, movimento: t.movimento?.modelo }; }
    catch { return null; }
  }).filter(Boolean);
}

// Recarrega na hora quando qualquer arquivo da pasta muda (por pessoa, IA ou pelo próprio Plexi).
const esperas = new Map();
function vigiarCasa() {
  const mapa = { 'tema.json': 'tema', 'config.json': 'config', 'layouts.json': 'layouts', 'estilo.css': 'estilo', 'favoritos.json': 'favoritos' };
  fs.watch(CASA, (_tipo, nome) => {
    if (!nome) return;
    if (mapa[nome]) {
      clearTimeout(esperas.get(nome));
      esperas.set(nome, setTimeout(() => {
        try { enviar('config:mudou', mapa[nome], ler(nome, nome !== 'estilo.css'), null); }
        catch (e) { enviar('config:mudou', mapa[nome], null, e.message); }
        if (nome === 'config.json') { montarMenu(); extras?.registrarAtalho(); }
      }, 120));
    }
  });
  fs.watch(path.join(CASA, 'temas'), () => {
    clearTimeout(esperas.get('temas'));
    esperas.set('temas', setTimeout(() => enviar('temas:mudou', listarTemas()), 200));
  });
  // Avisos mandados pelos hooks do Claude Code (bin/plexi-avisar).
  const pastaAvisos = path.join(CASA, 'avisos');
  const lerAvisos = () => {
    for (const f of fs.readdirSync(pastaAvisos)) {
      if (!f.endsWith('.json')) continue;
      const arq = path.join(pastaAvisos, f);
      try { enviar('aviso', JSON.parse(fs.readFileSync(arq, 'utf8'))); } catch {}
      try { fs.unlinkSync(arq); } catch {}
    }
  };
  fs.watch(pastaAvisos, () => setTimeout(lerAvisos, 50));
  lerAvisos();
}

function enviar(canal, ...args) {
  if (janela && !janela.isDestroyed()) janela.webContents.send(canal, ...args);
}

// ---------- tmux ----------
function tmux(args) {
  return new Promise((res) => {
    execFile(TMUX, ['-L', SOCKET, '-f', CONF_TMUX, ...args], { env: ambiente(), timeout: 5000 }, (erro, saida, err) => {
      res({ ok: !erro, saida: (saida || '').trim(), erro: (err || erro?.message || '').trim() });
    });
  });
}

// Junta a saída do terminal em blocos para não afogar a janela com mensagens.
const fila = new Map();
let filaAgendada = false;
function empilhar(id, dados) {
  fila.set(id, (fila.get(id) || '') + dados);
  if (!filaAgendada) {
    filaAgendada = true;
    setTimeout(() => {
      filaAgendada = false;
      for (const [i, d] of fila) enviar('pty:dados', i, d);
      fila.clear();
    }, 6);
  }
}

const idValido = (id) => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);

// Shells instalados neste Mac (só esses podem ser escolhidos num painel).
function listarShells() {
  const caminhos = new Set();
  try { for (const l of fs.readFileSync('/etc/shells', 'utf8').split('\n')) if (l.startsWith('/')) caminhos.add(l.trim()); } catch {}
  for (const p of ['/opt/homebrew/bin', '/usr/local/bin']) for (const n of ['zsh', 'bash', 'fish', 'nu', 'pwsh', 'xonsh', 'elvish', 'dash']) caminhos.add(`${p}/${n}`);
  const vistos = new Set();
  return [...caminhos].filter((c) => { try { fs.accessSync(c, fs.constants.X_OK); return fs.statSync(c).isFile(); } catch { return false; } })
    .map((c) => ({ nome: path.basename(c), caminho: c }))
    .filter((s) => { const real = (() => { try { return fs.realpathSync(s.caminho); } catch { return s.caminho; } })(); if (vistos.has(real)) return false; vistos.add(real); return true; });
}
const NOMES_SHELL = { zsh: 'Zsh', bash: 'Bash', sh: 'sh', dash: 'Dash', fish: 'Fish', nu: 'Nushell', pwsh: 'PowerShell', xonsh: 'Xonsh', elvish: 'Elvish', tcsh: 'tcsh', csh: 'csh', ksh: 'Korn' };
ipcMain.handle('sistema:shells', () => ({ padrao: SHELL, lista: listarShells().map((s) => ({ ...s, rotulo: NOMES_SHELL[s.nome] || s.nome })) }));
ipcMain.handle('pty:abrir', async (_e, { id, pasta, comando, cols, rows, shell } = {}) => {
  if (!idValido(id)) return { erro: 'id inválido' };
  // Shell escolhido para o painel: só se estiver instalado.
  const escolhido = typeof shell === 'string' && shell ? listarShells().find((s) => s.caminho === shell) : null;
  if (typeof comando !== 'string') comando = '';
  if (typeof pasta !== 'string') pasta = '~';
  const anterior = ptys.get(id);
  if (anterior) { ptys.delete(id); try { anterior.kill(); } catch {} }
  const existe = (await tmux(['has-session', '-t', `=${id}`])).ok;
  let dir = expandir(pasta);
  if (!fs.existsSync(dir)) dir = os.homedir();
  cols = Math.max(20, cols || 80);
  rows = Math.max(5, rows || 24);
  if (!existe) {
    const login = escolhido && escolhido.nome !== 'elvish' ? ['-l'] : [];
    const r = await tmux(['new-session', '-d', '-s', id, '-c', dir, '-x', String(cols), '-y', String(rows), '-e', `PLEXI_PAINEL=${id}`, '-e', `PLEXI_AVISOS=${path.join(CASA, 'avisos')}`,
      ...(escolhido ? ['-e', `SHELL=${escolhido.caminho}`, escolhido.caminho, ...login] : [])]);
    if (!r.ok) return { erro: r.erro };
    if (comando) await tmux(['send-keys', '-t', `=${id}:`, comando, 'Enter']);
  }
  const p = pty.spawn(TMUX, ['-L', SOCKET, '-f', CONF_TMUX, 'attach-session', '-t', `=${id}`], {
    name: 'xterm-256color', cols, rows, cwd: dir, env: ambiente(),
  });
  ptys.set(id, p);
  p.onData((d) => empilhar(id, d));
  p.onExit(({ exitCode }) => {
    if (ptys.get(id) !== p) return; // foi o Plexi que desligou
    ptys.delete(id);
    tmux(['has-session', '-t', `=${id}`]).then((r) => enviar('pty:saiu', id, exitCode, r.ok));
  });
  return { novo: !existe };
});

ipcMain.on('pty:escrever', (_e, id, dados) => { if (typeof dados === 'string') ptys.get(id)?.write(dados); });
ipcMain.on('pty:redimensionar', (_e, id, cols, rows) => {
  try { ptys.get(id)?.resize(Math.max(20, cols), Math.max(5, rows)); } catch {}
});
ipcMain.handle('pty:fechar', async (_e, id, matar) => {
  if (!idValido(id)) return false;
  const p = ptys.get(id);
  ptys.delete(id);
  try { p?.kill(); } catch {}
  if (matar) await tmux(['kill-session', '-t', `=${id}`]);
  return true;
});
ipcMain.handle('tmux:limpar', (_e, id) => (idValido(id) ? tmux(['clear-history', '-t', `=${id}:`]) : false));

// O que roda em cada painel e em qual pasta (para o cabeçalho, os avisos e os layouts).
ipcMain.handle('tmux:info', async () => {
  const r = await tmux(['list-panes', '-a', '-F', '#{session_name}\t#{pane_current_command}\t#{pane_current_path}\t#{pane_pid}\t#{pane_title}']);
  if (!r.ok) return {};
  const info = {};
  for (const linha of r.saida.split('\n')) {
    const [id, comando, pasta, pid, titulo] = linha.split('\t');
    if (id && !info[id]) info[id] = { comando, pasta, pid: Number(pid), titulo };
  }
  return info;
});

ipcMain.handle('tmux:sessoes', async () => {
  const r = await tmux(['list-sessions', '-F', '#{session_name}\t#{pane_current_path}\t#{pane_current_command}\t#{session_created}']);
  if (!r.ok) return [];
  return r.saida.split('\n').filter(Boolean).map((l) => {
    const [id, pasta, comando, criada] = l.split('\t');
    return { id, pasta, comando, criada: Number(criada) * 1000 };
  });
});

// Linha de comando do que está rodando em primeiro plano em cada painel (para salvar layouts).
ipcMain.handle('tmux:comandos', async () => {
  const [r, ps] = await Promise.all([
    tmux(['list-panes', '-a', '-F', '#{session_name}\t#{pane_pid}']),
    rodar('/bin/ps', ['-axo', 'pid=,ppid=,command=']),
  ]);
  const filhos = new Map();
  for (const l of ps.split('\n')) {
    const m = l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
    if (m && !filhos.has(Number(m[2]))) filhos.set(Number(m[2]), m[3]);
  }
  const saida = {};
  for (const l of (r.saida || '').split('\n')) {
    const [id, pid] = l.split('\t');
    if (id) saida[id] = (filhos.get(Number(pid)) || '').replace(/^\S*\/(?=[^/\s]+(\s|$))/, '');
  }
  return saida;
});

// ---------- servidores ligados ----------
function rodar(cmd, args) {
  return new Promise((res) => execFile(cmd, args, { timeout: 5000, maxBuffer: 8 * 1024 * 1024 }, (_e, saida) => res(saida || '')));
}

ipcMain.handle('servidores:listar', async () => {
  const [lsof, ps, paineis] = await Promise.all([
    rodar('/usr/sbin/lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pcn']),
    rodar('/bin/ps', ['-axo', 'pid=,ppid=,command=']),
    tmux(['list-panes', '-a', '-F', '#{session_name} #{pane_pid}']),
  ]);
  const porPid = new Map();
  let atual = null;
  for (const linha of lsof.split('\n')) {
    const t = linha[0], v = linha.slice(1);
    if (t === 'p') { atual = Number(v); if (!porPid.has(atual)) porPid.set(atual, { pid: atual, programa: '', portas: new Set(), enderecos: new Set() }); }
    else if (t === 'c' && atual) porPid.get(atual).programa = v;
    else if (t === 'n' && atual) {
      const m = v.match(/:(\d+)$/);
      if (m) { porPid.get(atual).portas.add(Number(m[1])); porPid.get(atual).enderecos.add(v.replace(/:\d+$/, '')); }
    }
  }
  const pai = new Map(), linhaCmd = new Map();
  for (const l of ps.split('\n')) {
    const m = l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);
    if (m) { pai.set(Number(m[1]), Number(m[2])); linhaCmd.set(Number(m[1]), m[3]); }
  }
  const painelDoPid = new Map();
  for (const l of (paineis.saida || '').split('\n')) {
    const [s, p] = l.split(' ');
    if (s && p) painelDoPid.set(Number(p), s);
  }
  const lista = [];
  const pids = [...porPid.keys()];
  const pastas = new Map();
  if (pids.length) {
    const cwd = await rodar('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-F', 'pn', '-p', pids.join(',')]);
    let p = null;
    for (const linha of cwd.split('\n')) {
      if (linha[0] === 'p') p = Number(linha.slice(1));
      else if (linha[0] === 'n' && p) pastas.set(p, linha.slice(1));
    }
  }
  for (const s of porPid.values()) {
    let painel = null;
    for (let x = s.pid, passos = 0; x > 1 && passos < 40; x = pai.get(x), passos++) {
      if (painelDoPid.has(x)) { painel = painelDoPid.get(x); break; }
    }
    lista.push({
      pid: s.pid, programa: s.programa, portas: [...s.portas].sort((a, b) => a - b),
      soLocal: [...s.enderecos].every((e) => /127\.0\.0\.1|\[::1\]|localhost/.test(e)),
      comando: linhaCmd.get(s.pid) || s.programa, pasta: pastas.get(s.pid) || '', painel,
    });
  }
  return lista.sort((a, b) => (a.portas[0] || 0) - (b.portas[0] || 0));
});

ipcMain.handle('servidores:desligar', async (_e, pid) => {
  // Só desliga quem está mesmo escutando numa porta TCP agora.
  pid = Number(pid);
  if (!Number.isInteger(pid) || pid <= 1) return { erro: 'processo inválido' };
  const escutando = await rodar('/usr/sbin/lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-a', '-p', String(pid), '-t']);
  if (!escutando.trim()) return { erro: 'esse processo não está escutando em nenhuma porta' };
  const ps = await rodar('/bin/ps', ['-o', 'ppid=,command=', '-p', String(pid)]);
  const m = ps.trim().match(/^(\d+)\s+(.*)$/);
  try { process.kill(pid, 'SIGTERM'); } catch (e) { return { erro: e.message }; }
  // Invólucros npm exec / pnpm exec / npx ficam de pé sozinhos: leva junto.
  if (m) {
    const ppid = Number(m[1]);
    const cmdPai = await rodar('/bin/ps', ['-o', 'command=', '-p', String(ppid)]);
    if (/\b(npm|pnpm|yarn) exec\b|\bnpx\b|\bpnpm dlx\b/.test(cmdPai)) { try { process.kill(ppid, 'SIGTERM'); } catch {} }
  }
  await new Promise((r) => setTimeout(r, 1500));
  try { process.kill(pid, 0); process.kill(pid, 'SIGKILL'); } catch {}
  return { ok: true };
});

// ---------- configuração vinda da janela ----------
ipcMain.handle('config:ler', () => lerTudo());
ipcMain.handle('config:gravar', (_e, nome, conteudo) => {
  if (!['tema.json', 'config.json', 'layouts.json', 'estado.json', 'estilo.css', 'favoritos.json'].includes(nome)) return false;
  gravar(nome, typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo, null, 2) + '\n');
  return true;
});
ipcMain.handle('tema:aplicar', (_e, arquivo) => {
  const origem = path.join(CASA, 'temas', path.basename(arquivo));
  try { fs.copyFileSync(path.join(CASA, 'tema.json'), path.join(CASA, 'tema.anterior.json')); } catch {}
  gravar('tema.json', fs.readFileSync(origem, 'utf8'));
  return true;
});
ipcMain.handle('tema:salvarComo', (_e, nome) => {
  const tema = ler('tema.json');
  tema.nome = nome;
  const arquivo = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meu-tema';
  fs.writeFileSync(path.join(CASA, 'temas', `${arquivo}.json`), JSON.stringify(tema, null, 2) + '\n', { mode: 0o600 });
  return arquivo;
});
ipcMain.handle('tema:padrao', () => {
  try { fs.copyFileSync(path.join(CASA, 'tema.json'), path.join(CASA, 'tema.anterior.json')); } catch {}
  gravar('tema.json', fs.readFileSync(path.join(PADRAO, 'tema.json'), 'utf8'));
  gravar('estilo.css', fs.readFileSync(path.join(PADRAO, 'estilo.css'), 'utf8'));
  return true;
});
ipcMain.handle('tema:desfazer', () => {
  const anterior = path.join(CASA, 'tema.anterior.json');
  if (!fs.existsSync(anterior)) return false;
  const agora = fs.readFileSync(path.join(CASA, 'tema.json'), 'utf8');
  gravar('tema.json', fs.readFileSync(anterior, 'utf8'));
  fs.writeFileSync(anterior, agora);
  return true;
});

// Desfoque do macOS atrás da janela (material = estilo do vidro).
const MATERIAIS = ['under-window', 'hud', 'fullscreen-ui', 'sidebar', 'popover', 'menu', 'window', 'content', 'header', 'sheet', 'tooltip'];
ipcMain.on('janela:vibrancia', (_e, ligada, material) => {
  if (!janela) return;
  janela.setVibrancy(ligada ? (MATERIAIS.includes(material) ? material : 'under-window') : null);
});

// Imagem de fundo: copia para ~/.config/plexi/fundos e devolve o caminho.
ipcMain.handle('fundo:escolher', async () => {
  const r = await dialog.showOpenDialog(janela, {
    title: 'Imagem de fundo do Plexi',
    properties: ['openFile'],
    filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'avif'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const pasta = path.join(CASA, 'fundos');
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, path.basename(r.filePaths[0]));
  if (path.resolve(r.filePaths[0]) !== destino) fs.copyFileSync(r.filePaths[0], destino);
  return destino;
});
ipcMain.handle('fundo:lista', () => {
  const pasta = path.join(CASA, 'fundos');
  try { return fs.readdirSync(pasta).filter((f) => /\.(png|jpe?g|gif|webp|avif|heic)$/i.test(f)).map((f) => path.join(pasta, f)); } catch { return []; }
});
ipcMain.on('sistema:copiar', (_e, texto) => { if (typeof texto === 'string' && texto.length <= 1024 * 1024) clipboard.writeText(texto); });
ipcMain.on('sistema:abrirLink', (_e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on('sistema:abrirArquivo', (_e, nome) => shell.openPath(nome ? path.join(CASA, path.basename(nome)) : CASA));
ipcMain.on('sistema:notificar', (_e, titulo, corpo) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: titulo, body: corpo, silent: false });
  n.on('click', () => { janela?.show(); janela?.focus(); });
  n.show();
});
ipcMain.on('sistema:contador', (_e, n) => { app.dock?.setBadge(n > 0 ? String(n) : ''); });

// ---------- personalizar com IA ----------
let ia = null;
ipcMain.handle('ia:pedir', (_e, pedido) => {
  if (ia) return { erro: 'Já tem um pedido rodando.' };
  if (typeof pedido !== 'string' || !pedido.trim() || pedido.length > 4000) return { erro: 'Pedido vazio ou grande demais.' };
  let comando;
  try { comando = ler('config.json').ia?.comando; } catch {}
  comando ||= 'claude -p "$PLEXI_PEDIDO" --permission-mode acceptEdits --allowedTools Read,Edit,Write,Glob --disallowedTools Bash,WebFetch,WebSearch';
  const contexto = 'Você está personalizando o Plexi, um app de terminais. Leia o LEIA-ME-IA.md desta pasta e atenda o pedido abaixo editando tema.json, estilo.css, config.json ou layouts.json. O Plexi recarrega sozinho. No fim, diga em português do Brasil, em 1 a 3 frases curtas, o que mudou.';
  ia = spawn(SHELL, ['-lc', comando], {
    cwd: CASA,
    env: ambiente({ PLEXI_PEDIDO: `${contexto}\n\nPedido: ${pedido}` }),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  ia.stdout.on('data', (d) => enviar('ia:saida', d.toString()));
  ia.stderr.on('data', (d) => enviar('ia:saida', d.toString()));
  ia.on('close', (codigo) => { ia = null; enviar('ia:fim', codigo); });
  return { ok: true };
});
ipcMain.handle('ia:cancelar', () => { ia?.kill('SIGTERM'); return true; });

// ---------- menu e atalhos ----------
const ACOES = [
  ['Painel', [
    ['dividirAoLado', 'Dividir ao lado'], ['dividirAbaixo', 'Dividir abaixo'], null,
    ['renomearPainel', 'Renomear painel'], ['maximizarPainel', 'Maximizar / voltar'], ['limparTerminal', 'Limpar terminal'], null,
    ['focoEsquerda', 'Ir para a esquerda'], ['focoDireita', 'Ir para a direita'], ['focoCima', 'Ir para cima'], ['focoBaixo', 'Ir para baixo'], null,
    ['fecharPainel', 'Fechar painel'],
  ]],
  ['Aba', [
    ['novaAba', 'Nova aba'], ['proximaAba', 'Próxima aba'], ['abaAnterior', 'Aba anterior'], null,
    ...Array.from({ length: 9 }, (_, i) => [`aba${i + 1}`, `Ir para a aba ${i + 1}`, `Cmd+${i + 1}`]), null,
    ['fecharAba', 'Fechar aba'],
  ]],
  ['Ferramentas', [
    ['agentes', 'Agentes'], ['buscar', 'Buscar em todos os terminais'], ['editor', 'Editor'], ['problemas', 'Problemas'], null,
    ['favoritos', 'Comandos favoritos'], ['transmitir', 'Mandar para todos os painéis da aba'], ['modoFoco', 'Modo foco'], null,
    ['celular', 'Ver no celular'],
  ]],
  ['Plexi', [
    ['paleta', 'Paleta de comandos'], ['servidores', 'Servidores ligados'], ['layouts', 'Layouts'], ['salvarLayout', 'Salvar aba como layout'], null,
    ['fonteMaior', 'Aumentar fonte'], ['fonteMenor', 'Diminuir fonte'], ['fonteNormal', 'Fonte normal'],
  ]],
];

function montarMenu() {
  let atalhos = {};
  try { atalhos = ler('config.json').atalhos || {}; } catch {}
  const item = ([acao, rotulo, tecla]) => ({
    label: rotulo,
    accelerator: atalhos[acao] || tecla || undefined,
    click: () => enviar('acao', acao),
  });
  const modelo = [
    { label: 'Plexi', submenu: [
      { role: 'about', label: 'Sobre o Plexi' }, { type: 'separator' },
      { label: 'Personalizar…', accelerator: atalhos.personalizar || 'Cmd+,', click: () => enviar('acao', 'personalizar') },
      { label: 'Abrir pasta de configuração', click: () => shell.openPath(CASA) }, { type: 'separator' },
      { role: 'hide', label: 'Ocultar o Plexi' }, { role: 'hideOthers', label: 'Ocultar os outros' }, { type: 'separator' },
      { role: 'quit', label: 'Sair (os terminais continuam rodando)' },
    ] },
    { label: 'Editar', submenu: [
      { role: 'undo', label: 'Desfazer' }, { role: 'redo', label: 'Refazer' }, { type: 'separator' },
      { role: 'cut', label: 'Recortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Colar' }, { role: 'selectAll', label: 'Selecionar tudo' },
    ] },
    ...ACOES.map(([nome, itens]) => ({ label: nome, submenu: itens.map((i) => (i ? item(i) : { type: 'separator' })) })),
    { label: 'Ver', submenu: [
      { role: 'togglefullscreen', label: 'Tela cheia' },
      { label: 'Recarregar a janela', accelerator: 'Cmd+Shift+R', click: () => janela?.reload() },
      { role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' },
    ] },
    { role: 'windowMenu', label: 'Janela' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo));
}

// ---------- janela ----------
function lerJanela() {
  try { return JSON.parse(fs.readFileSync(path.join(CASA, 'janela.json'), 'utf8')); } catch { return { width: 1400, height: 880 }; }
}

function criarJanela() {
  let tema = {};
  try { tema = ler('tema.json'); } catch {}
  const vidro = (tema.vidro?.desfoqueDoMac ?? tema.vidro?.vibrancia) === true;
  janela = new BrowserWindow({
    ...lerJanela(),
    minWidth: 520, minHeight: 320,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 13 },
    vibrancy: vidro ? (MATERIAIS.includes(tema.vidro?.material) ? tema.vidro.material : 'under-window') : undefined,
    visualEffectState: 'active',
    backgroundColor: '#00000000',
    transparent: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      webSecurity: true, allowRunningInsecureContent: false, spellcheck: false, navigateOnDragDrop: false, webviewTag: false,
    },
  });
  janela.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  janela.once('ready-to-show', () => janela.show());
  const guardar = () => {
    if (!janela || janela.isDestroyed() || janela.isFullScreen()) return;
    fs.writeFileSync(path.join(CASA, 'janela.json'), JSON.stringify(janela.getBounds()), { mode: 0o600 });
  };
  janela.on('resized', guardar);
  janela.on('moved', guardar);
  janela.on('focus', () => enviar('janela:foco', true));
  janela.on('blur', () => enviar('janela:foco', false));
  janela.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // A janela nunca sai da página do Plexi (nem por link, nem por arquivo solto em cima).
  janela.webContents.on('will-navigate', (e, url) => { if (url !== PAGINA) e.preventDefault(); });
  janela.webContents.on('will-redirect', (e) => e.preventDefault());
  janela.webContents.on('will-attach-webview', (e) => e.preventDefault());
  janela.on('closed', () => { janela = null; desligarPtys(); });

  // Teste: PLEXI_PRINT=/caminho.png tira um print da janela e (com PLEXI_PRINT_SAIR=1) fecha.
  // Só no modo de desenvolvimento: o app instalado ignora essas variáveis.
  if (process.env.PLEXI_PRINT && !app.isPackaged) {
    janela.webContents.on('console-message', (e, ...antigos) => { const m = e.message ?? antigos[1]; console.log(`[janela ${e.level ?? antigos[0]}] ${m}`); });
    // PLEXI_JS: código para rodar na janela antes do print (testes).
    if (process.env.PLEXI_JS) janela.webContents.once('did-finish-load', () => setTimeout(() => janela.webContents.executeJavaScript(process.env.PLEXI_JS).catch((e) => console.log('PLEXI_JS:', e.message)), 1500));
    janela.webContents.once('did-finish-load', () => setTimeout(async () => {
      const img = await janela.webContents.capturePage();
      fs.writeFileSync(process.env.PLEXI_PRINT, img.toPNG());
      if (process.env.PLEXI_PRINT_SAIR) app.quit();
    }, Number(process.env.PLEXI_PRINT_ESPERA || 3500)));
  }
}

function desligarPtys() {
  for (const p of ptys.values()) { try { p.kill(); } catch {} }
  ptys.clear();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setName('Plexi');
  app.on('second-instance', () => { if (janela) { janela.show(); janela.focus(); } });
  app.whenReady().then(() => {
    // Nenhuma permissão do navegador (câmera, microfone, localização, etc.).
    const { session } = require('electron');
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, responder) => responder(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    prepararCasa();
    extras = extrasMain.instalar({ tmux, janela: () => janela, ler, SHELL });
    extras.registrarAtalho();
    servidorCelular = celular.criar({ tmuxArgs: ['-L', SOCKET, '-f', CONF_TMUX], TMUX, ambiente, pty, ler, gravar, enviar });
    montarMenu();
    vigiarCasa();
    criarJanela();
    app.on('activate', () => { if (!janela) criarJanela(); });
  });
  app.on('before-quit', () => { desligarPtys(); ia?.kill('SIGTERM'); servidorCelular?.desligar(); });
  app.on('window-all-closed', () => app.quit());
}
