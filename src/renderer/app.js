'use strict';
// Plexi: interface. Abas → árvore de divisões → painéis. Cada painel é uma sessão do tmux.

const $ = (s, raiz = document) => raiz.querySelector(s);
function el(tag, classe, props = {}, ...filhos) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  for (const [k, v] of Object.entries(props)) {
    if (k === 'texto') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) e.style.setProperty(sk, sv); else e.style[sk] = sv; }
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null) e.append(f);
  return e;
}
const ICONES = {
  lado: '<svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M10 4v12"/></svg>',
  abaixo: '<svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M3 10h14"/></svg>',
  max: '<svg viewBox="0 0 20 20"><path d="M7 3H3v4M13 3h4v4M7 17H3v-4M13 17h4v-4"/></svg>',
  min: '<svg viewBox="0 0 20 20"><path d="M3 7h4V3M17 7h-4V3M3 13h4v4M17 13h-4v4"/></svg>',
  fechar: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>',
};
const SHELLS = /^-?(zsh|bash|fish|sh|dash|nu|pwsh|xonsh|elvish|tcsh|csh|ksh|login|tmux)$/;
// Nomes amigáveis do que está rodando no painel.
const PROGRAMAS = { node: 'Node', python: 'Python', python3: 'Python', ipython: 'IPython', ruby: 'Ruby', irb: 'Ruby', go: 'Go', cargo: 'Rust', rustc: 'Rust', docker: 'Docker', 'docker-compose': 'Docker', kubectl: 'Kubernetes', ssh: 'SSH', mosh: 'Mosh', vim: 'Vim', nvim: 'Neovim', nano: 'nano', emacs: 'Emacs', git: 'Git', lazygit: 'Lazygit', npm: 'npm', pnpm: 'pnpm', yarn: 'Yarn', bun: 'Bun', deno: 'Deno', psql: 'PostgreSQL', mysql: 'MySQL', 'redis-cli': 'Redis', sqlite3: 'SQLite', htop: 'htop', top: 'top', btop: 'btop', less: 'less', man: 'manual', make: 'make', java: 'Java', php: 'PHP', codex: 'Codex', gemini: 'Gemini', aider: 'Aider', tsc: 'TypeScript', next: 'Next', vite: 'Vite', expo: 'Expo', claude: 'Claude' };
const novoId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const nomeBase = (p) => (p || '').replace(/\/+$/, '').split('/').pop() || '~';
const encurtar = (p) => (p || '').replace(/^\/Users\/[^/]+/, '~');
const semAcento = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

let cfg = { tema: {}, config: {}, layouts: [], estilo: '', temas: [] };
let estado = { abas: [], abaAtiva: null, paineis: {} };
const vivos = new Map(); // id -> painel vivo
const conteudos = new Map(); // id da aba -> div
let infoTmux = {};
// Pontos de encaixe para as funções que moram em outros arquivos (agentes, git, busca, IDE, celular…).
const extras = {
  acoes: {}, rotulos: {}, gavetas: {}, interceptar: [], itensPaleta: [],
  aoPainel: [], aoTema: [], aoConfig: [], aoCabecalho: [], aoDados: [], aoEscrever: [], aoAviso: [], aoMarcar: [], aoInfo: [], aoIniciar: [], aoRender: [],
};
const chamar = (lista, ...args) => { for (const f of lista) { try { f(...args); } catch (e) { console.error(e); } } };
let janelaFocada = document.hasFocus();

// =====================================================================
// Tema (tokens → variáveis CSS → xterm)
// =====================================================================
function achatar(obj, prefixo = '', saida = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (Array.isArray(v)) v.forEach((x, i) => typeof x !== 'object' && saida.push([`${prefixo}${k}-${i}`, x]));
    else if (v && typeof v === 'object') achatar(v, `${prefixo}${k}-`, saida);
    else if (typeof v !== 'boolean') saida.push([`${prefixo}${k}`, v]);
  }
  return saida;
}

function opaca(cor) {
  const m = String(cor).match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return `rgb(${m[1]}, ${m[2]}, ${m[3]})`;
  return String(cor).length === 9 ? String(cor).slice(0, 7) : cor;
}

// Fundo do terminal sem transparência nenhuma? Então dá para usar a placa de vídeo sem rastros.
function fundoOpaco(t) {
  const fundo = String(t.terminal?.cores?.fundo || '');
  const m = fundo.match(/rgba\([^)]*,\s*([\d.]+)\s*\)/);
  const alfa = m ? Number(m[1]) : fundo.length === 9 ? parseInt(fundo.slice(7), 16) / 255 : 1;
  return alfa >= 1 && (t.vidro?.opacidadePaineis ?? 1) >= 1;
}

function temaXterm(t) {
  const c = t.terminal?.cores || {};
  return {
    background: fundoOpaco(t) ? c.fundo : 'rgba(0, 0, 0, 0)', // transparente: o fundo vem do painel (deixa o vidro aparecer)
    foreground: c.texto, cursor: c.cursor, cursorAccent: opaca(c.fundo || '#000'), selectionBackground: c.selecao,
    black: c.preto, red: c.vermelho, green: c.verde, yellow: c.amarelo, blue: c.azul, magenta: c.magenta, cyan: c.ciano, white: c.branco,
    brightBlack: c.pretoClaro, brightRed: c.vermelhoClaro, brightGreen: c.verdeClaro, brightYellow: c.amareloClaro,
    brightBlue: c.azulClaro, brightMagenta: c.magentaClaro, brightCyan: c.cianoClaro, brightWhite: c.brancoClaro,
  };
}

function opcoesTerminal() {
  const t = cfg.tema.terminal || {};
  return {
    fontFamily: t.fonte || 'Menlo, monospace', fontSize: t.tamanho || 13, lineHeight: t.alturaLinha || 1.15,
    letterSpacing: t.espacoLetras || 0, cursorStyle: t.cursor || 'bar', cursorBlink: t.cursorPisca !== false,
    theme: temaXterm(cfg.tema), macOptionIsMeta: !!cfg.config.terminal?.opcaoComoMeta,
  };
}

let fundoAscii = null;
function aplicarTema(tema) {
  cfg.tema = tema;
  const linhas = achatar(tema).filter(([k]) => !/^fundo-imagem$/.test(k)).map(([k, v]) => `--${k}: ${v};`);
  $('#tokens').textContent = `:root {\n${linhas.join('\n')}\n}`;
  const vidro = tema.vidro || {};
  plexi.vibrancia((vidro.desfoqueDoMac ?? vidro.vibrancia) === true, vidro.material);
  aplicarFundo(tema);
  document.body.dataset.movimento = tema.movimento?.modelo || 'suave';
  chamar(extras.aoTema, tema);
  const op = opcoesTerminal();
  for (const v of vivos.values()) {
    for (const [k, val] of Object.entries(op)) v.term.options[k] = val;
    try { v.term.clearTextureAtlas?.(); } catch {}
    if (v.aberto) ajustarRenderizador(v);
    ajustar(v);
  }
}

function aplicarFundo(tema) {
  const f = tema.fundo || {};
  const ef = tema.efeitos || {};
  const img = $('#fundo-imagem');
  img.style.backgroundImage = f.imagem ? `url("${encodeURI('file://' + f.imagem.replace(/^~/, '')).replace(/"/g, '%22')}")` : 'none';
  if (f.imagem?.startsWith('~')) img.style.backgroundImage = 'none';
  img.dataset.movimento = f.imagemMovimento || 'parado';
  img.dataset.ajuste = f.imagemAjuste || 'cover';
  document.body.classList.toggle('com-gradiente', !!f.gradiente);
  document.body.classList.toggle('com-scanlines', !!ef.scanlines);
  document.body.classList.toggle('com-brilho-texto', (ef.brilhoTexto || 0) > 0);
  if (!fundoAscii) fundoAscii = new ASCII.Fundo($('#fundo-ascii'));
  fundoAscii.configurar({
    modo: f.ascii || 'nenhum', velocidade: f.asciiVelocidade ?? 1, tamanho: f.asciiTamanho ?? 14,
    cor1: tema.cores?.destaque, cor2: tema.cores?.destaque2, caracteres: f.asciiCaracteres || '',
  });
}

function aplicarEstilo(css) { $('#estilo-livre').textContent = css || ''; }

// =====================================================================
// Estado (salvo em estado.json)
// =====================================================================
let esperaSalvar;
function salvar() {
  clearTimeout(esperaSalvar);
  esperaSalvar = setTimeout(() => plexi.gravar('estado.json', estado), 350);
}
const abaAtiva = () => estado.abas.find((a) => a.id === estado.abaAtiva) || estado.abas[0];
const abaDoPainel = (id) => estado.abas.find((a) => idsDe(a.arvore).includes(id));

function idsDe(no) {
  if (!no) return [];
  return no.tipo === 'painel' ? [no.id] : no.filhos.flatMap(idsDe);
}
function substituir(no, id, novo) {
  if (no.tipo === 'painel') return no.id === id ? novo : no;
  return { ...no, filhos: no.filhos.map((f) => substituir(f, id, novo)) };
}
function remover(no, id) {
  if (!no) return null;
  if (no.tipo === 'painel') return no.id === id ? null : no;
  const [a, b] = no.filhos.map((f) => remover(f, id));
  if (!a) return b;
  if (!b) return a;
  return { ...no, filhos: [a, b] };
}
function trocar(no, a, b) {
  if (no.tipo === 'painel') return no.id === a ? { ...no, id: b } : no.id === b ? { ...no, id: a } : no;
  return { ...no, filhos: no.filhos.map((f) => trocar(f, a, b)) };
}

function corSeguinte() {
  const cores = cfg.tema.paineis || ['#C084FC'];
  return cores[estado.abas.length % cores.length];
}

// =====================================================================
// Painéis
// =====================================================================
function nomeDoPainel(id) {
  const meta = estado.paineis[id] || {};
  if (meta.nome) return meta.nome;
  const info = infoTmux[id];
  return nomeBase(info?.pasta || meta.pasta) || 'Terminal';
}

function programaIA(comando) {
  try { return new RegExp(cfg.config.avisos?.programas || '^claude$').test(comando || ''); } catch { return false; }
}

function criarPainel(meta = {}, id = novoId()) {
  estado.paineis[id] = { nome: meta.nome || '', cor: meta.cor || '', pasta: meta.pasta || cfg.config.novoPainel?.pasta || '~', comando: meta.comando || '', shell: meta.shell ?? cfg.config.terminal?.shellPadrao ?? '' };
  criarVivo(id, !!meta.comando);
  return id;
}

function criarVivo(id, rodarComando = false) {
  const meta = estado.paineis[id];
  const corpo = el('div', 'corpo');
  const cor = el('button', 'cor', { title: 'Cor do painel', onclick: (e) => { e.stopPropagation(); escolherCor(e.currentTarget, meta.cor, (c) => { meta.cor = c; pintar(v); salvar(); renderAbas(); }); } });
  const nome = el('span', 'nome', { ondblclick: () => renomear(id) });
  const detalhe = el('span', 'detalhe');
  const selo = el('span', 'selo', { hidden: true });
  const seloIA = el('span', 'selo ia', { hidden: true, texto: 'Claude' });
  const btnMax = el('button', 'botao', { title: 'Maximizar (Cmd+Shift+Enter)', html: ICONES.max, onclick: () => maximizar(id) });
  const acoes = el('div', 'acoes', {},
    el('button', 'botao', { title: 'Dividir ao lado (Cmd+D)', html: ICONES.lado, onclick: () => { focar(id); dividir('h'); } }),
    el('button', 'botao', { title: 'Dividir abaixo (Cmd+Shift+D)', html: ICONES.abaixo, onclick: () => { focar(id); dividir('v'); } }),
    btnMax,
    el('button', 'botao perigo', { title: 'Fechar (Cmd+W)', html: ICONES.fechar, onclick: () => fecharPainel(id) }),
  );
  const extrasEl = el('span', 'extras');
  const cabecalho = el('div', 'cabecalho', { draggable: 'true' }, cor, nome, seloIA, extrasEl, detalhe, selo, acoes);
  const raiz = el('section', 'painel', { 'data-id': id }, cabecalho, corpo);

  const term = new Terminal({
    ...opcoesTerminal(), allowTransparency: true, allowProposedApi: true, scrollback: 1000,
    macOptionClickForcesSelection: true, drawBoldTextInBrightColors: false, minimumContrastRatio: 1,
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  // Links só abrem com ⌘-clique e só se forem http(s), inclusive os links "escondidos" (OSC 8).
  const abrirSeguro = (ev, uri) => { if (ev?.metaKey && /^https?:\/\//i.test(uri)) plexi.abrirLink(uri); };
  term.loadAddon(new WebLinksAddon.WebLinksAddon(abrirSeguro));
  term.options.linkHandler = { activate: abrirSeguro, allowNonHttpProtocols: false };

  const v = { id, el: raiz, corpo, cabecalho, nomeEl: nome, detalheEl: detalhe, selo, seloIA, btnMax, term, fit, extrasEl, acoesEl: acoes,
    aberto: false, cols: 0, rows: 0, aviso: null, inicio: 0, ultimo: 0, rodarComando, titulo: '' };
  vivos.set(id, v);
  pintar(v);

  term.onData((d) => { plexi.escrever(id, d); chamar(extras.aoEscrever, id, d); });
  term.onBinary((d) => plexi.escrever(id, d));
  term.onBell(() => marcarAviso(v, 'sino', 'Pediu atenção'));
  term.onTitleChange((t) => { v.titulo = t; atualizarCabecalho(v); });
  // Copiar do tmux (OSC 52) vai para a área de transferência do Mac.
  term.parser.registerOscHandler(52, (dados) => {
    const b64 = dados.split(';').pop();
    if (b64 && b64 !== '?') {
      try { plexi.copiar(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))); avisoRapido('Copiado'); } catch {}
    }
    return true;
  });
  term.attachCustomKeyEventHandler((ev) => {
    if (ev.type !== 'keydown') return true;
    const escrever = (s) => { plexi.escrever(id, s); ev.preventDefault(); return false; };
    if (ev.key === 'Enter' && ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey) return escrever(cfg.config.terminal?.shiftEnter ?? '\x1b\r');
    if (ev.metaKey && !ev.altKey && !ev.ctrlKey && !ev.shiftKey) {
      if (ev.key === 'ArrowLeft') return escrever('\x01');
      if (ev.key === 'ArrowRight') return escrever('\x05');
      if (ev.key === 'Backspace') return escrever('\x15');
    }
    if (ev.altKey && !ev.metaKey && !ev.ctrlKey && !cfg.config.terminal?.opcaoComoMeta) {
      if (ev.key === 'ArrowLeft') return escrever('\x1bb');
      if (ev.key === 'ArrowRight') return escrever('\x1bf');
      if (ev.key === 'Backspace') return escrever('\x17');
    }
    return true;
  });

  raiz.addEventListener('mousedown', () => focar(id), true);
  new ResizeObserver(() => ajustar(v)).observe(corpo);

  // Arrastar o cabeçalho: solta em outro painel para trocar de lugar, ou numa aba para mudar de aba.
  cabecalho.addEventListener('dragstart', (e) => { e.dataTransfer.setData('plexi/painel', id); e.dataTransfer.effectAllowed = 'move'; });
  raiz.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('plexi/painel')) { e.preventDefault(); raiz.classList.add('alvo-troca'); } });
  raiz.addEventListener('dragleave', () => raiz.classList.remove('alvo-troca'));
  raiz.addEventListener('drop', (e) => {
    raiz.classList.remove('alvo-troca');
    const outro = e.dataTransfer.getData('plexi/painel');
    if (!outro || outro === id) return;
    e.preventDefault();
    const aba = abaDoPainel(id);
    if (abaDoPainel(outro) === aba) aba.arvore = trocar(aba.arvore, id, outro);
    render(); salvar();
  });
  chamar(extras.aoPainel, v);
  return v;
}

function pintar(v) {
  const meta = estado.paineis[v.id];
  if (meta?.cor) v.el.style.setProperty('--cor-painel', meta.cor);
  else v.el.style.removeProperty('--cor-painel');
  atualizarCabecalho(v);
}

function atualizarCabecalho(v) {
  const info = infoTmux[v.id] || {};
  const comando = info.comando || '';
  const ehIA = programaIA(comando);
  v.ia = ehIA;
  v.nomeEl.textContent = nomeDoPainel(v.id);
  const partes = [];
  if (comando && !SHELLS.test(comando) && !ehIA) partes.push(PROGRAMAS[comando] || comando);
  const shell = estado.paineis[v.id]?.shell;
  if (shell) partes.push(shell.split('/').pop());
  if (info.pasta) partes.push(encurtar(info.pasta));
  const titulo = (v.titulo || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  if (ehIA && titulo && !/^claude( code)?$/i.test(titulo)) partes.unshift(titulo);
  v.detalheEl.textContent = partes.join('  ·  ');
  v.detalheEl.title = partes.join('\n');
  v.seloIA.hidden = !ehIA;
  v.selo.hidden = !v.aviso;
  v.selo.textContent = v.aviso?.rotulo || '';
  v.el.classList.toggle('com-aviso', !!v.aviso);
  chamar(extras.aoCabecalho, v, info);
}

let ajustesPendentes = new Set();
function ajustar(v) {
  ajustesPendentes.add(v);
  if (ajustesPendentes.size > 1) return;
  requestAnimationFrame(() => {
    for (const x of ajustesPendentes) {
      if (!x.aberto || !x.el.isConnected || !x.corpo.clientWidth) continue;
      try { x.fit.fit(); } catch {}
      if (x.term.cols !== x.cols || x.term.rows !== x.rows) {
        x.cols = x.term.cols; x.rows = x.term.rows;
        plexi.redimensionar(x.id, x.cols, x.rows);
      }
    }
    ajustesPendentes.clear();
  });
}

function abrirTerminal(v) {
  if (v.aberto || !v.el.isConnected) return;
  v.term.open(v.corpo);
  v.aberto = true;
  animarEntrada(v.el);
  ajustarRenderizador(v);
  v.term.textarea?.addEventListener('focus', () => focar(v.id, false));
  try { v.fit.fit(); } catch {}
  conectar(v);
}

// Placa de vídeo (WebGL): bem mais leve com muita saída, mas deixa rastros se o fundo for transparente.
// "auto" liga só quando o fundo do terminal é opaco.
function ajustarRenderizador(v) {
  const modo = cfg.config.terminal?.placaDeVideo ?? 'auto';
  const quer = modo === true || (modo === 'auto' && fundoOpaco(cfg.tema));
  if (quer && !v.gl) {
    try {
      const gl = new WebglAddon.WebglAddon();
      gl.onContextLoss(() => { gl.dispose(); v.gl = null; });
      v.term.loadAddon(gl);
      v.gl = gl;
    } catch { v.gl = null; }
  } else if (!quer && v.gl) {
    try { v.gl.dispose(); } catch {}
    v.gl = null;
  }
}

async function conectar(v) {
  v.el.querySelector('.encerrado')?.remove();
  const meta = estado.paineis[v.id];
  v.cols = v.term.cols; v.rows = v.term.rows;
  const r = await plexi.abrir({ id: v.id, pasta: meta.pasta, comando: v.rodarComando ? meta.comando : '', cols: v.cols, rows: v.rows, shell: meta.shell || '' });
  v.rodarComando = false;
  if (r?.erro) return avisoRapido(`Não abriu o terminal: ${r.erro}`, { erro: true });
  if (r?.novo) mostrarEntrada(v);
}

function textoDoLetreiro(id, modelo) {
  const info = infoTmux[id] || {};
  const meta = estado.paineis[id] || {};
  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return String(modelo || '{nome}')
    .replace(/\{nome\}/g, meta.nome || nomeBase(info.pasta || meta.pasta))
    .replace(/\{pasta\}/g, nomeBase(info.pasta || meta.pasta))
    .replace(/\{hora\}/g, hora)
    .replace(/\{aba\}/g, abaDoPainel(id)?.nome || '');
}

function mostrarEntrada(v, forcar = false) {
  const a = cfg.tema.ascii || {};
  if (!forcar && (!a.entrada || a.entrada === 'nenhuma')) return;
  const meta = estado.paineis[v.id] || {};
  ASCII.entrada(v.corpo, {
    modo: a.entrada || 'decodificar',
    linhas: ASCII.letreiro(textoDoLetreiro(v.id, a.texto), a.estilo || 'bloco'),
    sub: textoDoLetreiro(v.id, a.subtitulo ?? '{pasta} · {hora}').replace(/^~$/, encurtar(meta.pasta)),
    duracaoMs: a.duracaoMs || 1300,
  });
}

plexi.aoReceber((id, dados) => {
  const v = vivos.get(id);
  if (!v) return;
  v.term.write(dados);
  chamar(extras.aoDados, v, dados);
  if (v.ia && !v.viaHook) {
    const agora = Date.now();
    if (!v.inicio || agora - v.ultimo > (cfg.config.avisos?.silencioMs || 3500)) v.inicio = agora;
    v.ultimo = agora;
  }
});

plexi.aoSair((id, _codigo, sessaoViva) => {
  const v = vivos.get(id);
  if (!v) return;
  if (sessaoViva) return conectar(v); // só o "attach" caiu: volta sozinho
  const caixa = el('div', 'encerrado', {},
    el('span', '', { texto: 'O terminal foi encerrado.' }),
    el('div', '', {},
      el('button', 'botao contorno', { texto: 'Abrir de novo', onclick: () => { v.term.reset(); conectar(v); } }),
      el('button', 'botao', { texto: 'Fechar painel', onclick: () => fecharPainel(id, true) }),
    ),
  );
  v.corpo.append(caixa);
});

// ---------- avisos (Claude terminou, sino, hooks) ----------
function painelVisivelEFocado(v) {
  const aba = abaDoPainel(v.id);
  return janelaFocada && aba?.id === estado.abaAtiva && aba.focado === v.id;
}

function marcarAviso(v, tipo, mensagem) {
  if (painelVisivelEFocado(v)) return;
  const rotulos = { terminou: 'Terminou', sino: 'Atenção', pede: 'Pede você' };
  v.aviso = { tipo, rotulo: rotulos[tipo] || 'Aviso', mensagem };
  chamar(extras.aoMarcar, v, tipo, mensagem);
  atualizarCabecalho(v);
  renderAbas();
  contarAvisos();
  if (!janelaFocada && cfg.config.avisos?.notificacaoDoMac !== false) {
    const aba = abaDoPainel(v.id);
    plexi.notificar(`${nomeDoPainel(v.id)}: ${v.aviso.rotulo.toLowerCase()}`, mensagem || `Aba ${aba?.nome || ''}`.trim());
  }
}

function limparAviso(v) {
  if (!v?.aviso) return;
  v.aviso = null;
  atualizarCabecalho(v);
  renderAbas();
  contarAvisos();
}

function contarAvisos() {
  const n = [...vivos.values()].filter((v) => v.aviso).length;
  plexi.contador(cfg.config.avisos?.contadorNoDock === false ? 0 : n);
}

setInterval(() => {
  const agora = Date.now();
  const silencio = cfg.config.avisos?.silencioMs || 3500;
  const minimo = cfg.config.avisos?.trabalhoMinimoMs || 2500;
  for (const v of vivos.values()) {
    if (!v.inicio || agora - v.ultimo < silencio) continue;
    const trabalhou = v.ultimo - v.inicio;
    v.inicio = 0;
    if (v.ia && !v.viaHook && trabalhou >= minimo) marcarAviso(v, 'terminou');
  }
}, 1000);

plexi.aoAviso((a) => {
  const v = vivos.get(a?.painel);
  if (!v) return;
  v.viaHook = true; // o Claude avisa sozinho: não precisa adivinhar pelo silêncio
  v.inicio = 0;
  chamar(extras.aoAviso, v, a);
  const msg = a.dados?.message || '';
  if (a.tipo === 'pronto') marcarAviso(v, 'terminou', msg);
  else if (a.tipo === 'pede') marcarAviso(v, 'pede', msg);
});

plexi.aoFocoJanela((f) => {
  janelaFocada = f;
  if (f) { const a = abaAtiva(); limparAviso(vivos.get(a?.focado)); }
});

// =====================================================================
// Abas e montagem
// =====================================================================
function render() {
  renderAbas();
  for (const [id, div] of conteudos) if (!estado.abas.some((a) => a.id === id)) { div.remove(); conteudos.delete(id); }
  for (const aba of estado.abas) {
    let div = conteudos.get(aba.id);
    if (!div) { div = el('div', 'aba-conteudo'); conteudos.set(aba.id, div); $('#area').append(div); }
    div.classList.toggle('escondida', aba.id !== estado.abaAtiva);
    const ids = idsDe(aba.arvore);
    if (aba.maximizado && !ids.includes(aba.maximizado)) aba.maximizado = null;
    div.replaceChildren(aba.maximizado ? vivos.get(aba.maximizado).el : montar(aba.arvore));
    for (const id of ids) {
      const v = vivos.get(id);
      v.btnMax.innerHTML = aba.maximizado === id ? ICONES.min : ICONES.max;
      v.el.style.flex = aba.maximizado === id ? '1 1 0' : v.el.style.flex;
      v.el.classList.toggle('focado', aba.focado === id);
    }
  }
  for (const v of vivos.values()) { abrirTerminal(v); ajustar(v); }
  chamar(extras.aoRender);
  const a = abaAtiva();
  const v = vivos.get(a?.focado);
  if (v?.aberto && !document.querySelector('.gaveta:not([hidden]) :focus, .paleta-fundo:not([hidden]), input:focus')) v.term.focus();
}

function montar(no) {
  if (no.tipo === 'painel') { const v = vivos.get(no.id); v.el.style.flex = ''; return v.el; }
  const d = el('div', `divisao ${no.dir}`);
  const a = montar(no.filhos[0]);
  const b = montar(no.filhos[1]);
  const p = no.proporcao ?? 0.5;
  a.style.flex = `${p} 1 0`;
  b.style.flex = `${1 - p} 1 0`;
  const alca = el('div', 'alca', { ondblclick: () => { no.proporcao = 0.5; render(); salvar(); } });
  alca.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    alca.setPointerCapture(e.pointerId);
    alca.classList.add('ativa');
    const r = d.getBoundingClientRect();
    const mover = (ev) => {
      let x = no.dir === 'h' ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height;
      x = Math.min(0.92, Math.max(0.08, x));
      no.proporcao = x;
      a.style.flex = `${x} 1 0`;
      b.style.flex = `${1 - x} 1 0`;
    };
    const soltar = () => { alca.classList.remove('ativa'); alca.removeEventListener('pointermove', mover); alca.removeEventListener('pointerup', soltar); salvar(); };
    alca.addEventListener('pointermove', mover);
    alca.addEventListener('pointerup', soltar);
  });
  d.append(a, alca, b);
  return d;
}

function renderAbas() {
  const nav = $('#abas');
  nav.replaceChildren(...estado.abas.map((aba, i) => {
    const ids = idsDe(aba.arvore);
    const comAviso = ids.some((id) => vivos.get(id)?.aviso);
    const nome = aba.nome || nomeDoPainel(aba.focado || ids[0]);
    const e = el('div', `aba${aba.id === estado.abaAtiva ? ' ativa' : ''}${comAviso ? ' com-aviso' : ''}`, {
      draggable: 'true', title: `${nome}  (Cmd+${i + 1})`,
      onclick: () => irParaAba(aba.id),
      ondblclick: () => renomearAba(aba, e),
      oncontextmenu: (ev) => { ev.preventDefault(); escolherCor(e.querySelector('.ponto'), aba.cor, (c) => { aba.cor = c; renderAbas(); salvar(); }); },
    },
    el('span', 'ponto'), el('span', 'nome', { texto: nome }),
    ids.length > 1 ? el('span', 'qtd', { texto: ids.length }) : null,
    el('button', 'botao x', { texto: '×', title: 'Fechar aba', onclick: (ev) => { ev.stopPropagation(); fecharAba(aba.id); } }));
    if (aba.cor) e.style.setProperty('--cor-aba', aba.cor);
    e.addEventListener('dragstart', (ev) => ev.dataTransfer.setData('plexi/aba', aba.id));
    e.addEventListener('dragover', (ev) => { ev.preventDefault(); e.classList.add('arrastando-sobre'); });
    e.addEventListener('dragleave', () => e.classList.remove('arrastando-sobre'));
    e.addEventListener('drop', (ev) => {
      e.classList.remove('arrastando-sobre');
      const outraAba = ev.dataTransfer.getData('plexi/aba');
      const painel = ev.dataTransfer.getData('plexi/painel');
      if (outraAba && outraAba !== aba.id) {
        const de = estado.abas.findIndex((x) => x.id === outraAba);
        const [movida] = estado.abas.splice(de, 1);
        estado.abas.splice(estado.abas.indexOf(aba), 0, movida);
      } else if (painel) moverPainelParaAba(painel, aba);
      render(); salvar();
    });
    return e;
  }));
}

function moverPainelParaAba(id, destino) {
  const origem = abaDoPainel(id);
  if (!origem || origem === destino) return;
  origem.arvore = remover(origem.arvore, id);
  if (!origem.arvore) estado.abas = estado.abas.filter((a) => a !== origem);
  else if (origem.focado === id) origem.focado = idsDe(origem.arvore)[0];
  destino.arvore = { tipo: 'divisao', dir: 'h', proporcao: 0.5, filhos: [destino.arvore, { tipo: 'painel', id }] };
  destino.focado = id;
  estado.abaAtiva = destino.id;
}

function animarEntrada(e) {
  e.classList.remove('entrando');
  void e.offsetWidth;
  e.classList.add('entrando');
  e.addEventListener('animationend', () => e.classList.remove('entrando'), { once: true });
}

function irParaAba(id) {
  if (!estado.abas.some((a) => a.id === id)) return;
  const mudou = estado.abaAtiva !== id;
  estado.abaAtiva = id;
  render(); salvar();
  if (mudou) animarEntrada(conteudos.get(id));
  limparAviso(vivos.get(abaAtiva().focado));
}

function novaAba(meta = {}) {
  const pasta = meta.pasta || cfg.config.novoPainel?.pasta || '~';
  const id = criarPainel({ pasta });
  const aba = { id: novoId(), nome: meta.nome || '', cor: meta.cor || corSeguinte(), arvore: { tipo: 'painel', id }, focado: id, maximizado: null };
  estado.abas.push(aba);
  estado.abaAtiva = aba.id;
  render(); salvar();
  return aba;
}

function fecharAba(id, forcar = false) {
  const aba = estado.abas.find((a) => a.id === id);
  if (!aba) return;
  const ids = idsDe(aba.arvore);
  const rodando = ids.map((i) => infoTmux[i]?.comando).filter((c) => c && !SHELLS.test(c));
  if (!forcar && rodando.length && !(aba.confirmar && Date.now() - aba.confirmar < 3000)) {
    aba.confirmar = Date.now();
    avisoRapido(`Tem ${rodando.length} programa(s) rodando nessa aba (${[...new Set(rodando.map((c) => (programaIA(c) ? 'Claude' : c)))].join(', ')}). Feche de novo para confirmar.`);
    return;
  }
  for (const i of ids) descartarPainel(i);
  const idx = estado.abas.indexOf(aba);
  estado.abas.splice(idx, 1);
  if (!estado.abas.length) return novaAba();
  if (estado.abaAtiva === id) estado.abaAtiva = estado.abas[Math.max(0, idx - 1)].id;
  render(); salvar();
}

function renomearAba(aba, e) {
  const nomeEl = e.querySelector('.nome');
  const input = el('input', '', { value: aba.nome || nomeEl.textContent });
  nomeEl.replaceWith(input);
  input.focus(); input.select();
  const fim = (ok) => { if (ok) aba.nome = input.value.trim(); renderAbas(); salvar(); };
  input.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') fim(true); if (ev.key === 'Escape') fim(false); });
  input.addEventListener('blur', () => fim(true));
}

// =====================================================================
// Ações nos painéis
// =====================================================================
function focar(id, focarTerminal = true) {
  const aba = abaDoPainel(id);
  if (!aba) return;
  const mudouAba = estado.abaAtiva !== aba.id;
  if (aba.focado === id && !mudouAba) { limparAviso(vivos.get(id)); return; }
  aba.focado = id;
  estado.abaAtiva = aba.id;
  if (mudouAba) render();
  else for (const i of idsDe(aba.arvore)) vivos.get(i)?.el.classList.toggle('focado', i === id);
  const v = vivos.get(id);
  limparAviso(v);
  if (focarTerminal && v?.aberto) v.term.focus();
  renderAbas();
  salvar();
}

function dividir(dir, extra = {}) {
  const aba = abaAtiva();
  const f = aba.focado || idsDe(aba.arvore)[0];
  const herdar = cfg.config.novoPainel?.herdarPasta !== false;
  const pasta = (herdar && (infoTmux[f]?.pasta || estado.paineis[f]?.pasta)) || cfg.config.novoPainel?.pasta || '~';
  const n = criarPainel({ pasta, shell: estado.paineis[f]?.shell ?? '', ...extra });
  aba.arvore = substituir(aba.arvore, f, { tipo: 'divisao', dir, proporcao: 0.5, filhos: [{ tipo: 'painel', id: f }, { tipo: 'painel', id: n }] });
  aba.maximizado = null;
  aba.focado = n;
  render(); salvar();
}

function descartarPainel(id) {
  const v = vivos.get(id);
  plexi.fechar(id, true);
  if (v) { v.term.dispose(); v.el.remove(); vivos.delete(id); }
  delete estado.paineis[id];
  contarAvisos();
}

function fecharPainel(id, forcar = false) {
  id ||= abaAtiva()?.focado;
  const v = vivos.get(id);
  const aba = abaDoPainel(id);
  if (!v || !aba) return;
  const comando = infoTmux[id]?.comando;
  if (!forcar && comando && !SHELLS.test(comando) && !(v.confirmar && Date.now() - v.confirmar < 3000)) {
    v.confirmar = Date.now();
    avisoRapido(`"${programaIA(comando) ? 'Claude' : comando}" ainda está rodando em ${nomeDoPainel(id)}. Feche de novo para confirmar.`);
    return;
  }
  const ids = idsDe(aba.arvore);
  if (ids.length === 1) return fecharAba(aba.id, true);
  const vizinho = ids[Math.max(0, ids.indexOf(id) - 1)] === id ? ids[1] : ids[Math.max(0, ids.indexOf(id) - 1)];
  aba.arvore = remover(aba.arvore, id);
  if (aba.maximizado === id) aba.maximizado = null;
  descartarPainel(id);
  aba.focado = vizinho;
  render(); salvar();
}

function maximizar(id) {
  const aba = abaDoPainel(id || abaAtiva()?.focado);
  if (!aba) return;
  id ||= aba.focado;
  aba.maximizado = aba.maximizado ? null : id;
  aba.focado = id;
  render(); salvar();
}

function focoNaDirecao(dir) {
  const aba = abaAtiva();
  const atual = vivos.get(aba?.focado);
  if (!atual) return;
  const r = atual.el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let melhor = null, menor = Infinity;
  for (const id of idsDe(aba.arvore)) {
    if (id === atual.id) continue;
    const o = vivos.get(id).el.getBoundingClientRect();
    if (!o.width) continue;
    const ox = o.left + o.width / 2, oy = o.top + o.height / 2;
    const ok = { esquerda: o.right <= r.left + 2, direita: o.left >= r.right - 2, cima: o.bottom <= r.top + 2, baixo: o.top >= r.bottom - 2 }[dir];
    if (!ok) continue;
    const d = Math.hypot(ox - cx, oy - cy) + (dir === 'esquerda' || dir === 'direita' ? Math.abs(oy - cy) : Math.abs(ox - cx));
    if (d < menor) { menor = d; melhor = id; }
  }
  if (melhor) focar(melhor);
}

function renomear(id) {
  id ||= abaAtiva()?.focado;
  const v = vivos.get(id);
  if (!v) return;
  const input = el('input', '', { value: estado.paineis[id].nome || nomeDoPainel(id), placeholder: 'Nome (vazio = automático)' });
  v.nomeEl.replaceChildren(input);
  input.focus(); input.select();
  let feito = false;
  const fim = (ok) => {
    if (feito) return; feito = true;
    if (ok) estado.paineis[id].nome = input.value.trim();
    atualizarCabecalho(v); renderAbas(); salvar(); v.term.focus();
  };
  input.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') fim(true); if (ev.key === 'Escape') fim(false); });
  input.addEventListener('blur', () => fim(true));
  input.addEventListener('mousedown', (ev) => ev.stopPropagation());
}

function escolherCor(ancora, atual, aoEscolher) {
  document.querySelector('.escolher-cor')?.remove();
  const r = ancora.getBoundingClientRect();
  const caixa = el('div', 'escolher-cor', { style: { left: `${r.left - 6}px`, top: `${r.bottom + 8}px` } },
    ...(cfg.tema.paineis || []).map((c) => el('button', c === atual ? 'atual' : '', { style: { background: c }, title: c, onclick: () => { aoEscolher(c); caixa.remove(); } })),
    el('button', !atual ? 'atual' : '', { style: { background: 'var(--gradiente)' }, title: 'Cor do tema', onclick: () => { aoEscolher(''); caixa.remove(); } }),
  );
  document.body.append(caixa);
  setTimeout(() => document.addEventListener('mousedown', function fora(e) { if (!caixa.contains(e.target)) { caixa.remove(); document.removeEventListener('mousedown', fora); } }), 0);
}

function mudarFonte(delta) {
  const t = structuredClone(cfg.tema);
  t.terminal ||= {};
  t.terminal.tamanho = delta === 0 ? 13 : Math.min(32, Math.max(8, (t.terminal.tamanho || 13) + delta));
  aplicarTema(t);
  gravarTema();
}

// =====================================================================
// Layouts
// =====================================================================
async function layoutDaAba(aba) {
  const comandos = await plexi.comandos();
  const converter = (no) => {
    if (no.tipo === 'painel') {
      const m = estado.paineis[no.id] || {};
      const cmd = comandos[no.id] || '';
      return { tipo: 'painel', nome: m.nome || '', cor: m.cor || '', pasta: encurtar(infoTmux[no.id]?.pasta || m.pasta), comando: m.comando || (SHELLS.test(cmd.split(' ')[0]) ? '' : cmd) };
    }
    return { tipo: 'divisao', dir: no.dir, proporcao: Math.round((no.proporcao ?? 0.5) * 100) / 100, filhos: no.filhos.map(converter) };
  };
  return { nome: aba.nome || nomeDoPainel(aba.focado), cor: aba.cor || '', arvore: converter(aba.arvore) };
}

function abrirLayout(l) {
  const montarNo = (no) => {
    if (no.tipo === 'painel') return { tipo: 'painel', id: criarPainel({ nome: no.nome, cor: no.cor, pasta: no.pasta, comando: no.comando }) };
    return { tipo: 'divisao', dir: no.dir === 'v' ? 'v' : 'h', proporcao: no.proporcao ?? 0.5, filhos: (no.filhos || []).slice(0, 2).map(montarNo) };
  };
  const arvore = montarNo(l.arvore);
  const ids = idsDe(arvore);
  const aba = { id: novoId(), nome: l.nome || '', cor: l.cor || corSeguinte(), arvore, focado: ids[0], maximizado: null };
  estado.abas.push(aba);
  estado.abaAtiva = aba.id;
  render(); salvar();
}

function gravarLayouts() { plexi.gravar('layouts.json', cfg.layouts); }

// =====================================================================
// Gavetas: servidores, layouts, personalizar
// =====================================================================
let gavetaAberta = null;
let temporizadorGaveta = null;

function abrirGaveta(nome) {
  clearInterval(temporizadorGaveta);
  if (gavetaAberta === nome) return fecharGaveta();
  gavetaAberta = nome;
  $('#gaveta').hidden = false;
  $('#gaveta').classList.toggle('estudio', nome === 'personalizar');
  if (nome !== 'personalizar') $('#gaveta .abas-estudio')?.remove();
  animarEntrada($('#gaveta'));
  document.querySelectorAll('[data-gaveta]').forEach((b) => b.classList.toggle('ativo', b.dataset.gaveta === nome));
  const titulos = { servidores: 'Servidores ligados', layouts: 'Layouts', personalizar: 'Personalizar' };
  $('#gaveta-titulo').textContent = titulos[nome] || extras.gavetas[nome]?.titulo || '';
  ($('#gaveta').dataset.nome = nome);
  (extras.gavetas[nome]?.desenhar || { servidores: gavetaServidores, layouts: gavetaLayouts, personalizar: gavetaPersonalizar }[nome])();
}

function fecharGaveta() {
  clearInterval(temporizadorGaveta);
  gavetaAberta = null;
  $('#gaveta').hidden = true;
  const v = vivos.get(abaAtiva()?.focado);
  v?.term.focus();
}

// ---------- servidores ----------
let mostrarTodos = false;
function filtrarServidores(lista) {
  const ignorar = cfg.config.servidores?.ignorar || [];
  return lista.filter((s) => s.painel || !ignorar.some((p) => s.programa.startsWith(p.replace(/\\x20/g, ' '))));
}

async function gavetaServidores() {
  const corpo = $('#gaveta-corpo');
  const desenhar = async () => {
    if (gavetaAberta !== 'servidores') return;
    const todos = await plexi.servidores();
    const lista = mostrarTodos ? todos : filtrarServidores(todos);
    $('#contagem-servidores').textContent = filtrarServidores(todos).length || '';
    const cartoes = lista.map((s) => {
      const meta = s.painel && estado.paineis[s.painel];
      const porta = s.portas[0];
      return el('div', 'cartao', {},
        el('div', 'titulo', {},
          el('span', 'porta', { texto: s.portas.map((p) => `:${p}`).join(' ') }),
          el('span', '', { texto: s.programa }),
          meta ? el('span', 'etiqueta cor', { texto: nomeDoPainel(s.painel), style: meta.cor ? { '--cor-painel': meta.cor } : {}, title: 'Ir para o painel', onclick: () => focar(s.painel) }) : null,
          !s.soLocal ? el('span', 'etiqueta', { texto: 'rede', title: 'Escuta fora do localhost' }) : null,
        ),
        el('div', 'sub', { texto: s.comando.length > 160 ? s.comando.slice(0, 160) + '…' : s.comando, title: s.comando }),
        s.pasta ? el('div', 'sub', { texto: encurtar(s.pasta) }) : null,
        el('div', 'acoes', {},
          el('button', 'botao contorno', { texto: 'Abrir', onclick: () => plexi.abrirLink(`http://localhost:${porta}`) }),
          el('button', 'botao contorno perigo', { texto: 'Desligar', onclick: async (e) => {
            e.currentTarget.disabled = true; e.currentTarget.textContent = 'Desligando…';
            const r = await plexi.desligarServidor(s.pid);
            avisoRapido(r?.erro ? `Não desligou: ${r.erro}` : `Porta ${porta} desligada`, { erro: !!r?.erro });
            desenhar();
          } }),
        ),
      );
    });
    corpo.replaceChildren(
      el('p', 'dica', { texto: 'O que está escutando numa porta agora. Os que nasceram num painel mostram de qual.' }),
      el('label', 'alternar', {}, el('input', '', { type: 'checkbox', checked: mostrarTodos, onchange: (e) => { mostrarTodos = e.target.checked; desenhar(); } }), 'Mostrar também os apps do Mac'),
      el('h3', '', { texto: `${lista.length} ligado(s)` }),
      ...(cartoes.length ? cartoes : [el('div', 'vazio', { texto: 'Nenhum servidor ligado.' })]),
    );
  };
  await desenhar();
  temporizadorGaveta = setInterval(desenhar, cfg.config.servidores?.atualizarMs || 3000);
}

async function contarServidores() {
  try { $('#contagem-servidores').textContent = filtrarServidores(await plexi.servidores()).length || ''; } catch {}
}

// ---------- layouts ----------
async function gavetaLayouts(rascunho = null) {
  const corpo = $('#gaveta-corpo');
  if (rascunho) {
    // Conferir antes de salvar: nome, pasta e comando de início de cada painel.
    const paineis = [];
    const coletar = (no) => (no.tipo === 'painel' ? paineis.push(no) : no.filhos.forEach(coletar));
    coletar(rascunho.arvore);
    const nome = el('input', 'campo', { value: rascunho.nome, placeholder: 'Nome do layout' });
    corpo.replaceChildren(
      el('p', 'dica', { texto: 'Confira o que cada painel abre. O comando roda sozinho quando o layout abre (deixe vazio para só abrir o terminal).' }),
      nome,
      el('h3', '', { texto: `${paineis.length} painel(is)` }),
      ...paineis.map((p, i) => el('div', 'cartao', {},
        el('div', 'titulo', {}, el('span', 'etiqueta cor', { texto: p.nome || `Painel ${i + 1}`, style: p.cor ? { '--cor-painel': p.cor } : {} })),
        el('input', 'campo', { value: p.nome, placeholder: 'Nome', style: { marginTop: '8px' }, oninput: (e) => { p.nome = e.target.value; } }),
        el('input', 'campo', { value: p.pasta, placeholder: 'Pasta', style: { marginTop: '6px' }, oninput: (e) => { p.pasta = e.target.value; } }),
        el('input', 'campo', { value: p.comando, placeholder: 'Comando de início (ex.: pnpm dev)', style: { marginTop: '6px', fontFamily: 'var(--terminal-fonte)' }, oninput: (e) => { p.comando = e.target.value; } }),
      )),
      el('div', 'linha', { style: { marginTop: '12px' } },
        el('button', 'botao primario', { texto: 'Salvar layout', onclick: () => {
          rascunho.nome = nome.value.trim() || rascunho.nome || 'Sem nome';
          const i = cfg.layouts.findIndex((l) => l.nome === rascunho.nome);
          if (i >= 0) cfg.layouts[i] = rascunho; else cfg.layouts.push(rascunho);
          gravarLayouts();
          avisoRapido(`Layout "${rascunho.nome}" salvo`);
          gavetaLayouts();
        } }),
        el('button', 'botao', { texto: 'Cancelar', onclick: () => gavetaLayouts() }),
      ),
    );
    nome.focus();
    return;
  }
  const contar = (no) => (no?.tipo === 'painel' ? 1 : (no?.filhos || []).reduce((s, f) => s + contar(f), 0));
  const nomes = (no) => (no?.tipo === 'painel' ? [no.nome || nomeBase(no.pasta)] : (no?.filhos || []).flatMap(nomes));
  corpo.replaceChildren(
    el('p', 'dica', { texto: 'Um layout abre uma aba inteira de uma vez: cada painel na sua pasta, rodando o seu comando.' }),
    el('button', 'botao primario', { texto: 'Salvar a aba atual como layout', onclick: async () => gavetaLayouts(await layoutDaAba(abaAtiva())) }),
    el('h3', '', { texto: 'Salvos' }),
    ...(cfg.layouts.length ? cfg.layouts.map((l, i) => el('div', 'cartao', {},
      el('div', 'titulo', {}, el('span', 'ponto', { style: { width: '9px', height: '9px', borderRadius: '50%', background: l.cor || 'var(--cores-destaque)' } }), l.nome),
      el('div', 'sub', { texto: `${contar(l.arvore)} painel(is): ${nomes(l.arvore).join(', ')}` }),
      el('div', 'acoes', {},
        el('button', 'botao contorno', { texto: 'Abrir', onclick: () => { abrirLayout(l); fecharGaveta(); } }),
        el('button', 'botao contorno perigo', { texto: 'Apagar', onclick: (e) => {
          if (e.currentTarget.dataset.certeza) { cfg.layouts.splice(i, 1); gravarLayouts(); gavetaLayouts(); }
          else { e.currentTarget.dataset.certeza = '1'; e.currentTarget.textContent = 'Apagar mesmo?'; }
        } }),
      ),
    )) : [el('div', 'vazio', { texto: 'Nenhum layout ainda.' })]),
    el('p', 'dica', { texto: 'Ficam em layouts.json: dá para editar à mão ou pedir para a IA.' }),
    el('button', 'botao contorno', { texto: 'Abrir layouts.json', onclick: () => plexi.abrirArquivo('layouts.json') }),
  );
}

// ---------- personalizar ----------
let ultimoTemaGravado = '';
let esperaTema;
function gravarTema() {
  clearTimeout(esperaTema);
  esperaTema = setTimeout(() => {
    ultimoTemaGravado = JSON.stringify(cfg.tema, null, 2) + '\n';
    plexi.gravar('tema.json', ultimoTemaGravado);
  }, 300);
}

function editorDeTokens() {
  const ehCor = (v) => typeof v === 'string' && /^(#[0-9a-f]{3,8}|rgba?\()/i.test(v.trim());
  const paraHex = (v) => {
    const m = v.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (m) return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('');
    if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + [...v.slice(1)].map((c) => c + c).join('');
    return v.slice(0, 7);
  };
  const comAlfa = (hex, original) => {
    const m = original.match(/rgba\([^)]*,\s*([\d.]+)\s*\)/);
    const a = m ? m[1] : original.length === 9 ? (parseInt(original.slice(7), 16) / 255).toFixed(2) : null;
    if (a === null) return hex;
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  };
  const mudar = (obj, chave, valor) => { obj[chave] = valor; aplicarTema(cfg.tema); gravarTema(); };

  const linha = (obj, chave, rotulo) => {
    const v = obj[chave];
    const valor = el('div', 'valor');
    if (ehCor(v)) {
      const texto = el('input', '', { type: 'text', value: v, spellcheck: 'false' });
      const cor = el('input', '', { type: 'color', value: paraHex(v) });
      cor.addEventListener('input', () => { const novo = comAlfa(cor.value, obj[chave]); texto.value = novo; mudar(obj, chave, novo); });
      texto.addEventListener('change', () => { cor.value = paraHex(texto.value); mudar(obj, chave, texto.value); });
      valor.append(cor, texto);
    } else if (typeof v === 'number') {
      const passo = v <= 1 && !Number.isInteger(v) ? 0.01 : Math.abs(v) < 4 ? 0.05 : 1;
      const n = el('input', '', { type: 'number', value: v, step: passo });
      n.addEventListener('input', () => { if (n.value !== '') mudar(obj, chave, Number(n.value)); });
      valor.append(n);
    } else if (typeof v === 'boolean') {
      valor.append(el('input', '', { type: 'checkbox', checked: v, onchange: (e) => mudar(obj, chave, e.target.checked) }));
    } else if (Array.isArray(v)) {
      v.forEach((c, i) => {
        if (!ehCor(c)) return;
        const cor = el('input', '', { type: 'color', value: paraHex(c), title: c });
        cor.addEventListener('input', () => { v[i] = cor.value; mudar(obj, chave, v); });
        valor.append(cor);
      });
      valor.style.flexWrap = 'wrap';
    } else {
      const t = el('input', '', { type: 'text', value: v ?? '', spellcheck: 'false' });
      t.addEventListener('change', () => mudar(obj, chave, t.value));
      valor.append(t);
    }
    return el('div', 'token', {}, el('label', '', { texto: rotulo, title: rotulo }), valor);
  };

  const grupo = (obj, prefixo) => Object.keys(obj).flatMap((k) => {
    const v = obj[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) return grupo(v, `${prefixo}${k}.`);
    return [linha(obj, k, prefixo + k)];
  });

  return el('div', 'tokens', {}, ...Object.keys(cfg.tema).filter((k) => k !== 'nome').map((k) => {
    const v = cfg.tema[k];
    const conteudo = v && typeof v === 'object' && !Array.isArray(v) ? grupo(v, '') : [linha(cfg.tema, k, k)];
    return el('details', '', {}, el('summary', '', { texto: k }), ...conteudo);
  }));
}

let iaUI = null;
let iaRodando = false;
plexi.aoSaidaIA((t) => { if (iaUI?.saida.isConnected) { iaUI.saida.textContent += t; iaUI.saida.scrollTop = 1e9; } });
plexi.aoFimIA((codigo) => {
  iaRodando = false;
  if (iaUI?.botaoPedir.isConnected) {
    iaUI.botaoPedir.disabled = false; iaUI.botaoPedir.textContent = 'Pedir'; iaUI.botaoCancelar.hidden = true;
  }
  avisoRapido(codigo === 0 ? 'A IA terminou a personalização' : 'A IA parou sem terminar', { erro: codigo !== 0 });
});

// =====================================================================
// Paleta de comandos (Cmd+K)
// =====================================================================
const ROTULOS = {
  dividirAoLado: 'Dividir ao lado', dividirAbaixo: 'Dividir abaixo', fecharPainel: 'Fechar painel', novaAba: 'Nova aba', fecharAba: 'Fechar aba',
  proximaAba: 'Próxima aba', abaAnterior: 'Aba anterior', maximizarPainel: 'Maximizar painel', renomearPainel: 'Renomear painel',
  servidores: 'Servidores ligados', layouts: 'Layouts', personalizar: 'Personalizar', salvarLayout: 'Salvar aba como layout',
  limparTerminal: 'Limpar terminal', fonteMaior: 'Aumentar fonte', fonteMenor: 'Diminuir fonte', fonteNormal: 'Fonte normal',
  focoEsquerda: 'Painel da esquerda', focoDireita: 'Painel da direita', focoCima: 'Painel de cima', focoBaixo: 'Painel de baixo',
};

async function abrirPaleta() {
  const fundo = $('#paleta');
  const busca = $('#paleta-busca');
  const lista = $('#paleta-lista');
  const tecla = (a) => (cfg.config.atalhos?.[a] || '').replace('Cmd', '⌘').replace('Shift', '⇧').replace('Alt', '⌥').replace(/\+/g, '');
  const itens = [
    ...Object.entries({ ...ROTULOS, ...extras.rotulos }).map(([a, r]) => ({ grupo: 'Ação', texto: r, tecla: tecla(a), fazer: () => executar(a) })),
    ...estado.abas.flatMap((aba) => idsDe(aba.arvore).map((id) => ({ grupo: 'Painel', texto: `${nomeDoPainel(id)}  ·  ${aba.nome || nomeDoPainel(aba.focado)}`, fazer: () => focar(id) }))),
    ...cfg.layouts.map((l) => ({ grupo: 'Layout', texto: `Abrir ${l.nome}`, fazer: () => abrirLayout(l) })),
    ...extras.itensPaleta.flatMap((f) => { try { return f(); } catch { return []; } }),
    ...cfg.temas.map((t) => ({ grupo: 'Tema', texto: t.nome, fazer: () => plexi.aplicarTema(t.arquivo) })),
    { grupo: 'Arquivo', texto: 'Abrir a pasta de configuração', fazer: () => plexi.abrirArquivo('') },
  ];
  const soltas = (await plexi.sessoes()).filter((s) => !estado.paineis[s.id]);
  for (const s of soltas) {
    itens.push({ grupo: 'Sessão solta', texto: `${nomeBase(s.pasta)}  ·  ${programaIA(s.comando) ? 'Claude' : s.comando}`, fazer: () => reabrirSolta(s) });
  }
  let sel = 0;
  let filtrados = itens;
  const desenhar = () => {
    const termos = semAcento(busca.value).split(/\s+/).filter(Boolean);
    filtrados = itens.filter((i) => termos.every((t) => semAcento(`${i.grupo} ${i.texto}`).includes(t)));
    sel = Math.min(sel, Math.max(0, filtrados.length - 1));
    lista.replaceChildren(...filtrados.slice(0, 80).map((i, n) => el('li', n === sel ? 'sel' : '', {
      onmousemove: () => { if (sel !== n) { sel = n; desenhar(); } }, onclick: () => escolher(i),
    }, el('span', 'grupo', { texto: i.grupo }), el('span', '', { texto: i.texto }), i.tecla ? el('span', 'tecla', { texto: i.tecla }) : null)));
    lista.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  const fechar = () => { fundo.hidden = true; busca.onkeydown = null; busca.oninput = null; const v = vivos.get(abaAtiva()?.focado); v?.term.focus(); };
  const escolher = (i) => { fechar(); i.fazer(); };
  busca.value = '';
  fundo.hidden = false;
  fundo.onmousedown = (e) => { if (e.target === fundo) fechar(); };
  busca.oninput = () => { sel = 0; desenhar(); };
  busca.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(filtrados.length - 1, sel + 1); desenhar(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); desenhar(); e.preventDefault(); }
    else if (e.key === 'Enter') { if (filtrados[sel]) escolher(filtrados[sel]); }
    else if (e.key === 'Escape') fechar();
  };
  desenhar();
  busca.focus();
}

function reabrirSolta(s) {
  estado.paineis[s.id] = { nome: '', cor: '', pasta: s.pasta, comando: '' };
  criarVivo(s.id);
  const aba = abaAtiva();
  aba.arvore = substituir(aba.arvore, aba.focado, { tipo: 'divisao', dir: 'h', proporcao: 0.5, filhos: [{ tipo: 'painel', id: aba.focado }, { tipo: 'painel', id: s.id }] });
  aba.focado = s.id;
  render(); salvar();
}

// =====================================================================
// Avisos rápidos
// =====================================================================
function avisoRapido(texto, { erro = false, ms = 3200, acao } = {}) {
  const caixa = el('div', `aviso-rapido${erro ? ' erro' : ''}`, {}, el('span', '', { texto }),
    acao ? el('button', 'botao contorno', { texto: acao.rotulo, onclick: () => { acao.fazer(); caixa.remove(); } }) : null);
  $('#avisos-rapidos').append(caixa);
  setTimeout(() => caixa.remove(), ms);
}

// =====================================================================
// Ações (menu, atalhos, botões)
// =====================================================================
function executar(acao) {
  for (const f of extras.interceptar) if (f(acao)) return;
  if (extras.acoes[acao]) return extras.acoes[acao]();
  const aba = abaAtiva();
  const mapa = {
    dividirAoLado: () => dividir('h'), dividirAbaixo: () => dividir('v'),
    fecharPainel: () => (gavetaAberta ? fecharGaveta() : fecharPainel()),
    novaAba: () => novaAba(), fecharAba: () => fecharAba(aba?.id),
    proximaAba: () => { const i = estado.abas.indexOf(aba); irParaAba(estado.abas[(i + 1) % estado.abas.length].id); },
    abaAnterior: () => { const i = estado.abas.indexOf(aba); irParaAba(estado.abas[(i - 1 + estado.abas.length) % estado.abas.length].id); },
    maximizarPainel: () => maximizar(), renomearPainel: () => renomear(),
    focoEsquerda: () => focoNaDirecao('esquerda'), focoDireita: () => focoNaDirecao('direita'),
    focoCima: () => focoNaDirecao('cima'), focoBaixo: () => focoNaDirecao('baixo'),
    paleta: () => abrirPaleta(), servidores: () => abrirGaveta('servidores'), layouts: () => abrirGaveta('layouts'),
    personalizar: () => abrirGaveta('personalizar'),
    salvarLayout: async () => { abrirGaveta('layouts'); gavetaLayouts(await layoutDaAba(aba)); },
    limparTerminal: () => { const id = aba?.focado; if (!id) return; vivos.get(id)?.term.clear(); plexi.escrever(id, '\x0c'); plexi.limpar(id); },
    fonteMaior: () => mudarFonte(1), fonteMenor: () => mudarFonte(-1), fonteNormal: () => mudarFonte(0),
  };
  const m = acao.match(/^aba(\d)$/);
  if (m) { const alvo = estado.abas[Number(m[1]) - 1]; if (alvo) irParaAba(alvo.id); return; }
  mapa[acao]?.();
}

plexi.aoAcao(executar);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('#paleta').hidden) return;
    if (document.querySelector('.escolher-cor')) return document.querySelector('.escolher-cor').remove();
    if (gavetaAberta) fecharGaveta();
  }
});
$('#nova-aba').addEventListener('click', () => novaAba());
$('#abrir-paleta').addEventListener('click', () => abrirPaleta());
$('#fechar-gaveta').addEventListener('click', fecharGaveta);
document.querySelectorAll('[data-gaveta]').forEach((b) => b.addEventListener('click', () => abrirGaveta(b.dataset.gaveta)));
document.querySelectorAll('[data-acao]').forEach((b) => b.addEventListener('click', () => executar(b.dataset.acao)));
$('.barra-abas').addEventListener('dblclick', (e) => { if (e.target.classList.contains('barra-abas') || e.target.classList.contains('espaco')) novaAba(); });

// =====================================================================
// Configuração mudou no disco (pessoa, IA ou o próprio Plexi)
// =====================================================================
plexi.aoMudarConfig((qual, conteudo, erro) => {
  if (erro) return avisoRapido(`${qual === 'estilo' ? 'estilo.css' : qual + '.json'} com erro: ${erro}. Mantive o anterior.`, { erro: true, ms: 7000 });
  if (qual === 'tema') {
    const texto = JSON.stringify(conteudo, null, 2) + '\n';
    if (texto === ultimoTemaGravado) return;
    aplicarTema(conteudo);
    if (gavetaAberta === 'personalizar') gavetaPersonalizar();
  } else if (qual === 'config') {
    cfg.config = conteudo;
    aplicarTema(cfg.tema);
    for (const v of vivos.values()) atualizarCabecalho(v);
  } else if (qual === 'layouts') {
    cfg.layouts = Array.isArray(conteudo) ? conteudo : [];
    if (gavetaAberta === 'layouts' && !$('#gaveta-corpo input')) gavetaLayouts();
  } else if (qual === 'estilo') aplicarEstilo(conteudo);
  chamar(extras.aoConfig, qual, conteudo);
});
plexi.aoMudarTemas((temas) => { cfg.temas = temas; if (gavetaAberta === 'personalizar') gavetaPersonalizar(); });

// =====================================================================
// Início
// =====================================================================
async function atualizarInfo() {
  if (document.hidden) return; // janela escondida: não gasta nada
  infoTmux = await plexi.info();
  let mudou = false;
  for (const v of vivos.values()) {
    const i = infoTmux[v.id];
    const meta = estado.paineis[v.id];
    if (i?.pasta && meta && meta.pasta !== encurtar(i.pasta)) { meta.pasta = encurtar(i.pasta); mudou = true; }
    atualizarCabecalho(v);
  }
  renderAbas();
  if (mudou) salvar();
  chamar(extras.aoInfo);
}

async function iniciar() {
  const r = await plexi.ler();
  for (const [qual, erro] of Object.entries(r.erros || {})) avisoRapido(`${qual} com erro: ${erro}`, { erro: true, ms: 8000 });
  cfg = { tema: r.tema || {}, config: r.config || {}, layouts: Array.isArray(r.layouts) ? r.layouts : [], estilo: r.estilo || '', temas: r.temas || [], favoritos: Array.isArray(r.favoritos) ? r.favoritos : [] };
  aplicarEstilo(cfg.estilo);
  aplicarTema(cfg.tema);

  const salvo = r.estado;
  if (salvo?.abas?.length) {
    estado = { abas: salvo.abas.filter((a) => a.arvore), abaAtiva: salvo.abaAtiva, paineis: salvo.paineis || {} };
    for (const aba of estado.abas) {
      for (const id of idsDe(aba.arvore)) {
        estado.paineis[id] ||= { nome: '', cor: '', pasta: '~', comando: '' };
        criarVivo(id);
      }
      if (!idsDe(aba.arvore).includes(aba.focado)) aba.focado = idsDe(aba.arvore)[0];
    }
    for (const id of Object.keys(estado.paineis)) if (!vivos.has(id)) delete estado.paineis[id];
    if (!estado.abas.some((a) => a.id === estado.abaAtiva)) estado.abaAtiva = estado.abas[0]?.id;
  }
  if (!estado.abas.length) novaAba();
  else render();
  abertura();

  await atualizarInfo();
  setInterval(atualizarInfo, 2000);
  contarServidores();
  setInterval(() => { if (gavetaAberta !== 'servidores' && !document.hidden) contarServidores(); }, 15000);

  const soltas = (await plexi.sessoes()).filter((s) => !estado.paineis[s.id]);
  chamar(extras.aoIniciar);
  if (soltas.length) avisoRapido(`${soltas.length} terminal(is) solto(s) ainda rodando no tmux.`, { ms: 8000, acao: { rotulo: 'Ver', fazer: abrirPaleta } });
}

function abertura() {
  const a = cfg.tema.ascii || {};
  if (a.abertura === false || !a.entrada || a.entrada === 'nenhuma') return;
  const tela = el('div', 'abertura');
  document.body.append(tela);
  ASCII.entrada(tela, {
    modo: a.entrada, grande: true, duracaoMs: Math.max(900, (a.duracaoMs || 1300) * 0.9),
    linhas: ASCII.letreiro(a.textoAbertura || 'PLEXI', a.estilo || 'bloco'),
    sub: a.frase ?? 'vários terminais, nenhum cai',
    aoTerminar: () => tela.remove(),
  });
}

iniciar();
