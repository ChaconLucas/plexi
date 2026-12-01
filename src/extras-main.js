// Plexi: funções extras do processo principal (git, busca, arquivos da IDE, VS Code, login, atalho global).
const { ipcMain, app, globalShortcut, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile, spawn } = require('child_process');

function instalar({ tmux, janela, ler, SHELL }) {
  const rodar = (cmd, args, opcoes = {}) => new Promise((res) => {
    execFile(cmd, args, { timeout: 4000, maxBuffer: 16 * 1024 * 1024, ...opcoes }, (erro, saida) => res({ ok: !erro, saida: saida || '' }));
  });

  // ---------- git no cabeçalho ----------
  ipcMain.handle('git:info', async (_e, pastas) => {
    const saida = {};
    await Promise.all([...new Set(pastas)].slice(0, 40).map(async (pasta) => {
      if (!pasta || !fs.existsSync(pasta)) return;
      const r = await rodar('git', ['-C', pasta, 'status', '--porcelain=v2', '--branch', '--untracked-files=no'], { timeout: 2500 });
      if (!r.ok) { saida[pasta] = null; return; }
      const info = { branch: '', ahead: 0, behind: 0, mudancas: 0, conflitos: 0 };
      for (const l of r.saida.split('\n')) {
        if (l.startsWith('# branch.head ')) info.branch = l.slice(14);
        else if (l.startsWith('# branch.ab ')) { const m = l.match(/\+(\d+) -(\d+)/); if (m) { info.ahead = +m[1]; info.behind = +m[2]; } }
        else if (l.startsWith('u ')) info.conflitos++;
        else if (/^[12] /.test(l)) info.mudancas++;
      }
      saida[pasta] = info;
    }));
    return saida;
  });

  // ---------- busca em todos os terminais ----------
  const idValido = (id) => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);
  ipcMain.handle('tmux:capturar', async (_e, ids) => {
    const saida = {};
    await Promise.all((Array.isArray(ids) ? ids : []).filter(idValido).slice(0, 100).map(async (id) => {
      const r = await tmux(['capture-pane', '-p', '-J', '-S', '-5000', '-t', `=${id}:`]);
      if (r.ok) saida[id] = r.saida;
    }));
    return saida;
  });
  ipcMain.handle('tmux:procurar', async (_e, id, termo) => {
    if (!idValido(id) || typeof termo !== 'string') return false;
    await tmux(['copy-mode', '-t', `=${id}:`]);
    await tmux(['send-keys', '-t', `=${id}:`, '-X', 'search-backward-text', termo]);
    return true;
  });

  // ---------- arquivos (IDE leve) ----------
  // O editor só mexe dentro da pasta pessoal e nunca nas pastas de chaves e senhas.
  const CASA_USUARIO = fs.realpathSync(os.homedir());
  const PROIBIDAS = ['.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker', '.netrc', '.npmrc', '.pypirc', '.git-credentials',
    'Library/Keychains', 'Library/Cookies', 'Library/Application Support/Google/Chrome', 'Library/Mail', 'Library/Messages',
    '.config/gh', '.config/gcloud', '.password-store'].map((p) => path.join(CASA_USUARIO, p));
  function permitido(caminho) {
    if (typeof caminho !== 'string' || !path.isAbsolute(caminho)) return null;
    let real;
    try { real = fs.realpathSync(caminho); } catch { real = path.resolve(caminho); }
    if (real !== CASA_USUARIO && !real.startsWith(CASA_USUARIO + path.sep)) return null;
    if (PROIBIDAS.some((p) => real === p || real.startsWith(p + path.sep))) return null;
    return real;
  }
  const negado = { erro: 'O editor do Plexi não abre esse lugar (fora da sua pasta ou com chaves e senhas).' };
  const OCULTAR = new Set(['.git', 'node_modules', '.next', 'dist', 'build', '.turbo', '.cache', 'coverage', '.DS_Store', '__pycache__', '.venv', 'Pods', '.expo']);
  ipcMain.handle('arquivo:listar', async (_e, pasta) => {
    pasta = permitido(pasta);
    if (!pasta) return negado;
    try {
      const itens = await fs.promises.readdir(pasta, { withFileTypes: true });
      return itens
        .filter((i) => !OCULTAR.has(i.name))
        .map((i) => ({ nome: i.name, pasta: i.isDirectory(), caminho: path.join(pasta, i.name) }))
        .sort((a, b) => (a.pasta === b.pasta ? a.nome.localeCompare(b.nome) : a.pasta ? -1 : 1));
    } catch (e) { return { erro: e.message }; }
  });
  ipcMain.handle('arquivo:ler', async (_e, caminho) => {
    caminho = permitido(caminho);
    if (!caminho) return negado;
    try {
      const st = await fs.promises.stat(caminho);
      if (st.isDirectory()) return { erro: 'É uma pasta' };
      if (st.size > 5 * 1024 * 1024) return { erro: 'Arquivo grande demais para o editor (mais de 5 MB)' };
      const buf = await fs.promises.readFile(caminho);
      if (buf.subarray(0, 8000).includes(0)) return { erro: 'Arquivo binário' };
      return { texto: buf.toString('utf8'), mtime: st.mtimeMs };
    } catch (e) { return { erro: e.message }; }
  });
  ipcMain.handle('arquivo:gravar', async (_e, caminho, texto) => {
    caminho = permitido(caminho);
    if (!caminho || typeof texto !== 'string') return negado;
    try {
      const st = await fs.promises.stat(caminho).catch(() => null);
      if (st && !st.isFile()) return { erro: 'Não é um arquivo' };
      await fs.promises.writeFile(caminho, texto); return { ok: true, mtime: (await fs.promises.stat(caminho)).mtimeMs }; }
    catch (e) { return { erro: e.message }; }
  });
  ipcMain.handle('arquivo:existe', (_e, caminho) => { const c = permitido(caminho); try { return !!c && fs.statSync(c).isFile(); } catch { return false; } });
  ipcMain.handle('git:raiz', async (_e, pasta) => {
    if (typeof pasta !== 'string' || !path.isAbsolute(pasta)) return os.homedir();
    const r = await rodar('git', ['-C', pasta, 'rev-parse', '--show-toplevel']);
    return r.ok ? r.saida.trim() : pasta;
  });
  ipcMain.on('sistema:abrirNoVSCode', (_e, caminho, linha) => {
    caminho = permitido(caminho);
    if (!caminho) return;
    linha = Number.isInteger(Number(linha)) ? Number(linha) : 0;
    const alvo = linha ? `${caminho}:${linha}` : caminho;
    spawn(SHELL, ['-lc', 'code -g "$PLEXI_ALVO" || open -a "Visual Studio Code" "$PLEXI_ARQ"'], { env: { ...process.env, PLEXI_ALVO: alvo, PLEXI_ARQ: caminho }, detached: true, stdio: 'ignore' }).unref();
  });

  // ---------- abrir com o Mac ----------
  ipcMain.handle('sistema:abrirComOMac', (_e, ligar) => {
    if (typeof ligar === 'boolean') app.setLoginItemSettings({ openAtLogin: ligar });
    return { ligado: app.getLoginItemSettings().openAtLogin, empacotado: app.isPackaged };
  });

  // ---------- atalho global (chamar o Plexi de qualquer lugar) ----------
  let atalhoAtual = null;
  function registrarAtalho() {
    let cfg = {};
    try { cfg = ler('config.json').janela || {}; } catch {}
    if (atalhoAtual) { try { globalShortcut.unregister(atalhoAtual); } catch {} atalhoAtual = null; }
    if (!cfg.atalhoGlobal) return;
    try {
      const ok = globalShortcut.register(cfg.atalhoGlobal, () => {
        const j = janela();
        if (!j) return;
        if (j.isVisible() && j.isFocused()) { cfg.estiloQuake ? j.hide() : app.hide(); return; }
        if (cfg.estiloQuake) {
          const tela = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
          j.setBounds({ x: tela.x, y: tela.y, width: tela.width, height: Math.round(tela.height * (cfg.alturaQuake || 0.55)) });
        }
        j.show(); j.focus(); app.focus({ steal: true });
      });
      if (ok) atalhoAtual = cfg.atalhoGlobal;
    } catch {}
  }
  app.on('will-quit', () => globalShortcut.unregisterAll());
  return { registrarAtalho };
}

module.exports = { instalar };
