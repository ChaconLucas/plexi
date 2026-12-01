'use strict';
// Plexi: IDE leve. Árvore de arquivos + editor (Monaco, carregado só quando abre) + Problemas tirados dos terminais.

const IDE = {
  aberta: false, raiz: '', monaco: null, editor: null,
  arquivos: new Map(), // caminho -> { model, salvo, vista }
  atual: null, problemas: [], expandidas: new Set(), ignorados: new Set(),
};

// ---------- Monaco sob demanda ----------
let carregandoMonaco = null;
function carregarMonaco() {
  if (carregandoMonaco) return carregandoMonaco;
  carregandoMonaco = new Promise((resolver, falhar) => {
    const base = new URL('../../node_modules/monaco-editor/min/', location.href).href;
    window.MonacoEnvironment = {
      getWorkerUrl: () => URL.createObjectURL(new Blob([`self.MonacoEnvironment={baseUrl:'${base}'};importScripts('${base}vs/base/worker/workerMain.js');`], { type: 'text/javascript' })),
    };
    const s = document.createElement('script');
    s.src = base + 'vs/loader.js';
    s.onload = () => {
      window.require.config({ paths: { vs: base + 'vs' } });
      window.require(['vs/editor/editor.main'], () => resolver(window.monaco), falhar);
    };
    s.onerror = falhar;
    document.head.append(s);
  });
  return carregandoMonaco;
}

const LINGUAGENS = {
  ts: 'typescript', tsx: 'typescript', mts: 'typescript', cts: 'typescript', js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  json: 'json', jsonc: 'json', css: 'css', scss: 'scss', less: 'less', html: 'html', vue: 'html', svelte: 'html', md: 'markdown', mdx: 'markdown',
  py: 'python', go: 'go', rs: 'rust', rb: 'ruby', java: 'java', kt: 'kotlin', swift: 'swift', php: 'php', sh: 'shell', zsh: 'shell', bash: 'shell',
  yml: 'yaml', yaml: 'yaml', sql: 'sql', xml: 'xml', svg: 'xml', toml: 'ini', ini: 'ini', env: 'ini', graphql: 'graphql', prisma: 'typescript', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp', dart: 'dart', lua: 'lua',
};
const linguagemDe = (caminho) => {
  const nome = caminho.split('/').pop();
  if (/^Dockerfile/i.test(nome)) return 'dockerfile';
  if (/^\.env/.test(nome)) return 'ini';
  return LINGUAGENS[nome.split('.').pop().toLowerCase()] || 'plaintext';
};

function temaMonaco(tema) {
  const m = IDE.monaco;
  if (!m) return;
  const c = tema.cores || {};
  const t = tema.terminal?.cores || {};
  const h = (v, a) => { const x = hexDe(v || '#888888').slice(1); return a ? x + a : x; };
  const claro = (() => { const x = parseInt(h(t.fundo || c.fundo), 16); return ((x >> 16) * 0.299 + ((x >> 8) & 255) * 0.587 + (x & 255) * 0.114) > 150; })();
  m.editor.defineTheme('plexi', {
    base: claro ? 'vs' : 'vs-dark', inherit: true,
    rules: [
      { token: 'comment', foreground: h(c.textoSuave), fontStyle: 'italic' },
      { token: 'keyword', foreground: h(t.magenta || c.destaque) },
      { token: 'string', foreground: h(t.verde || c.sucesso) },
      { token: 'number', foreground: h(t.amarelo || c.alerta) },
      { token: 'type', foreground: h(t.ciano || c.destaque) },
      { token: 'delimiter', foreground: h(c.textoSuave) },
    ],
    colors: {
      'editor.background': '#' + h(t.fundo || c.fundo),
      'editor.foreground': '#' + h(t.texto || c.texto),
      'editorLineNumber.foreground': '#' + h(c.textoSuave, '88'),
      'editorLineNumber.activeForeground': '#' + h(c.texto),
      'editor.lineHighlightBackground': '#' + h(c.texto, '0A'),
      'editor.selectionBackground': '#' + h(c.destaque, '44'),
      'editorCursor.foreground': '#' + h(t.cursor || c.destaque),
      'editorWidget.background': '#' + h(c.superficieForte),
      'editorGutter.background': '#' + h(t.fundo || c.fundo),
      'scrollbarSlider.background': '#' + h(c.texto, '22'),
    },
  });
  m.editor.setTheme('plexi');
}
extras.aoTema.push((tema) => temaMonaco(tema));

// ---------- painel da IDE ----------
function montarIDE() {
  if ($('#ide')) return;
  const ide = el('aside', 'ide', { id: 'ide', hidden: true },
    el('div', 'ide-alca', { id: 'ide-alca', title: 'Arraste para mudar a largura' }),
    el('div', 'ide-topo', {},
      el('div', 'ide-abas', { id: 'ide-abas' }),
      el('div', 'ide-acoes', {},
        el('button', 'botao', { texto: 'VS Code', title: 'Abrir este arquivo no VS Code', onclick: () => IDE.atual && plexi.abrirNoVSCode(IDE.atual, IDE.editor?.getPosition()?.lineNumber) }),
        el('button', 'botao', { texto: 'Salvar', title: '⌘S', onclick: () => salvarArquivo() }),
        el('button', 'botao', { html: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>', title: 'Fechar o editor (⌘E)', onclick: () => fecharIDE() }))),
    el('div', 'ide-meio', {},
      el('div', 'ide-arvore', { id: 'ide-arvore' }),
      el('div', 'ide-editor', { id: 'ide-editor' }, el('div', 'ide-vazio', { id: 'ide-vazio' }, el('p', '', { texto: 'Escolha um arquivo à esquerda, clique num problema abaixo ou ⌘-clique num arquivo:linha no terminal.' })))),
    el('div', 'ide-problemas', { id: 'ide-problemas' },
      el('div', 'ide-problemas-topo', {},
        el('button', 'botao', { id: 'ide-problemas-titulo', onclick: () => $('#ide').classList.toggle('problemas-fechados') }),
        el('span', 'espaco'),
        el('button', 'botao', { texto: 'Atualizar', onclick: () => atualizarProblemas(true) }),
        el('button', 'botao', { texto: 'Limpar', onclick: () => { for (const p of IDE.problemas) IDE.ignorados.add(chaveProblema(p)); IDE.problemas = []; desenharProblemas(); } })),
      el('ul', '', { id: 'ide-problemas-lista' })));
  document.body.append(ide);

  // largura arrastável
  const alca = $('#ide-alca');
  alca.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    alca.setPointerCapture(e.pointerId);
    const mover = (ev) => {
      const frac = Math.min(0.85, Math.max(0.25, (window.innerWidth - ev.clientX) / window.innerWidth));
      document.body.style.setProperty('--largura-ide', `${frac * 100}vw`);
      cfg.config.editor ||= {};
      cfg.config.editor.largura = Math.round(frac * 100) / 100;
      IDE.editor?.layout();
    };
    const soltar = () => { alca.removeEventListener('pointermove', mover); alca.removeEventListener('pointerup', soltar); plexi.gravar('config.json', cfg.config); };
    alca.addEventListener('pointermove', mover);
    alca.addEventListener('pointerup', soltar);
  });
}

async function abrirIDE(pasta) {
  montarIDE();
  const ide = $('#ide');
  document.body.style.setProperty('--largura-ide', `${(cfg.config.editor?.largura || 0.55) * 100}vw`);
  document.body.classList.add('com-ide');
  ide.hidden = false;
  IDE.aberta = true;
  if (!IDE.vistaAnimada) { animarEntrada(ide); IDE.vistaAnimada = true; }
  const base = pasta || infoTmux[abaAtiva()?.focado]?.pasta || estado.paineis[abaAtiva()?.focado]?.pasta;
  if (base && (pasta || !IDE.raiz)) await mudarRaiz(await plexi.gitRaiz(base));
  atualizarProblemas(true);
  try {
    await iniciarEditor();
  } catch (e) {
    $('#ide-vazio').replaceChildren(el('p', '', { texto: `O editor não carregou: ${e?.message || e}` }));
  }
}
window.abrirEditorEm = (pasta) => abrirIDE(pasta);

function fecharIDE() {
  $('#ide')?.setAttribute('hidden', '');
  document.body.classList.remove('com-ide');
  IDE.aberta = false;
  vivos.get(abaAtiva()?.focado)?.term.focus();
}

async function iniciarEditor() {
  if (IDE.editor) { IDE.editor.layout(); return; }
  const monaco = await carregarMonaco();
  IDE.monaco = monaco;
  // Leve: só erros de sintaxe (sem projeto não há como checar tipos de verdade).
  for (const d of [monaco.languages.typescript.typescriptDefaults, monaco.languages.typescript.javascriptDefaults]) {
    d.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
    d.setCompilerOptions({ jsx: monaco.languages.typescript.JsxEmit.Preserve, allowJs: true, target: monaco.languages.typescript.ScriptTarget.ESNext, allowNonTsExtensions: true });
  }
  temaMonaco(cfg.tema);
  IDE.editor = monaco.editor.create($('#ide-editor'), {
    theme: 'plexi', automaticLayout: true, minimap: { enabled: false }, fontSize: cfg.config.editor?.fonteTamanho || 13,
    fontFamily: cfg.tema.terminal?.fonte || 'SF Mono, Menlo, monospace', scrollBeyondLastLine: false, smoothScrolling: false,
    renderWhitespace: 'none', occurrencesHighlight: 'off', codeLens: false, folding: true, stickyScroll: { enabled: false },
    lightbulb: { enabled: 'off' }, padding: { top: 8 }, model: null, fixedOverflowWidgets: true,
  });
  IDE.editor.onDidChangeModelContent(() => desenharAbasIDE());
}

// ---------- árvore de arquivos ----------
async function mudarRaiz(pasta) {
  IDE.raiz = pasta;
  IDE.expandidas = new Set([pasta]);
  await desenharArvore();
}
async function desenharArvore() {
  const arvore = $('#ide-arvore');
  const ramo = async (pasta, nivel) => {
    const itens = await plexi.listarPasta(pasta);
    if (itens?.erro) return [el('li', 'erro', { texto: itens.erro })];
    const saida = [];
    for (const i of itens) {
      const li = el('li', `${i.pasta ? 'pasta' : 'arquivo'}${i.caminho === IDE.atual ? ' atual' : ''}${IDE.expandidas.has(i.caminho) ? ' aberta' : ''}`, {
        style: { paddingLeft: `${8 + nivel * 12}px` }, title: i.caminho,
        onclick: async () => {
          if (i.pasta) { IDE.expandidas.has(i.caminho) ? IDE.expandidas.delete(i.caminho) : IDE.expandidas.add(i.caminho); desenharArvore(); }
          else abrirArquivoNoEditor(i.caminho);
        },
      }, el('span', 'seta', { texto: i.pasta ? (IDE.expandidas.has(i.caminho) ? '▾' : '▸') : '' }), i.nome);
      saida.push(li);
      if (i.pasta && IDE.expandidas.has(i.caminho)) saida.push(...await ramo(i.caminho, nivel + 1));
    }
    return saida;
  };
  const rolagem = arvore.scrollTop;
  arvore.replaceChildren(
    el('div', 'ide-raiz', { title: IDE.raiz }, el('span', '', { texto: nomeBase(IDE.raiz) }), el('button', 'botao', { texto: '↻', title: 'Recarregar', onclick: () => desenharArvore() })),
    el('ul', '', {}, ...(IDE.raiz ? await ramo(IDE.raiz, 0) : [])));
  arvore.scrollTop = rolagem;
}

// ---------- arquivos abertos ----------
async function abrirArquivoNoEditor(caminho, linha, coluna) {
  if (!IDE.aberta) await abrirIDE();
  await iniciarEditor().catch(() => {});
  const monaco = IDE.monaco;
  if (!monaco) return;
  let f = IDE.arquivos.get(caminho);
  if (!f) {
    const r = await plexi.lerArquivo(caminho);
    if (r.erro) return avisoRapido(`${nomeBase(caminho)}: ${r.erro}`, { erro: true });
    const uri = monaco.Uri.file(caminho);
    const model = monaco.editor.getModel(uri) || monaco.editor.createModel(r.texto, linguagemDe(caminho), uri);
    f = { model, salvo: model.getAlternativeVersionId(), vista: null, mtime: r.mtime };
    IDE.arquivos.set(caminho, f);
  }
  if (IDE.atual && IDE.arquivos.get(IDE.atual)) IDE.arquivos.get(IDE.atual).vista = IDE.editor.saveViewState();
  IDE.atual = caminho;
  $('#ide-vazio')?.remove();
  IDE.editor.setModel(f.model);
  if (f.vista && !linha) IDE.editor.restoreViewState(f.vista);
  if (linha) {
    const pos = { lineNumber: Number(linha), column: Number(coluna) || 1 };
    IDE.editor.revealPositionInCenter(pos);
    IDE.editor.setPosition(pos);
    const deco = IDE.editor.createDecorationsCollection([{ range: new monaco.Range(pos.lineNumber, 1, pos.lineNumber, 1), options: { isWholeLine: true, className: 'linha-destacada' } }]);
    setTimeout(() => deco.clear(), 1800);
  }
  IDE.editor.focus();
  marcarProblemasNoArquivo(caminho);
  desenharAbasIDE();
  if (!caminho.startsWith(IDE.raiz + '/') || /^\/Users\/[^/]+$/.test(IDE.raiz)) mudarRaiz(await plexi.gitRaiz(caminho.split('/').slice(0, -1).join('/')));
  else desenharArvore();
}
window.abrirArquivoNoEditor = abrirArquivoNoEditor;

function desenharAbasIDE() {
  const abas = $('#ide-abas');
  if (!abas) return;
  abas.replaceChildren(...[...IDE.arquivos.entries()].map(([caminho, f]) => {
    const sujo = f.model.getAlternativeVersionId() !== f.salvo;
    return el('div', `ide-aba${caminho === IDE.atual ? ' atual' : ''}${sujo ? ' sujo' : ''}`, { title: caminho, onclick: () => abrirArquivoNoEditor(caminho) },
      el('span', '', { texto: nomeBase(caminho) }),
      el('button', 'x', { texto: sujo ? '●' : '×', title: 'Fechar', onclick: (e) => { e.stopPropagation(); fecharArquivo(caminho); } }));
  }));
}

async function salvarArquivo(caminho = IDE.atual) {
  const f = IDE.arquivos.get(caminho);
  if (!f) return;
  const r = await plexi.gravarArquivo(caminho, f.model.getValue());
  if (r.erro) return avisoRapido(`Não salvou: ${r.erro}`, { erro: true });
  f.salvo = f.model.getAlternativeVersionId();
  f.mtime = r.mtime;
  desenharAbasIDE();
  avisoRapido(`${nomeBase(caminho)} salvo`);
}

function fecharArquivo(caminho = IDE.atual, forcar = false) {
  const f = IDE.arquivos.get(caminho);
  if (!f) return;
  if (!forcar && f.model.getAlternativeVersionId() !== f.salvo && !(f.confirmar && Date.now() - f.confirmar < 3000)) {
    f.confirmar = Date.now();
    return avisoRapido(`${nomeBase(caminho)} tem mudanças não salvas. Feche de novo para descartar.`);
  }
  f.model.dispose();
  IDE.arquivos.delete(caminho);
  if (IDE.atual === caminho) {
    const outro = [...IDE.arquivos.keys()].pop();
    IDE.atual = null;
    if (outro) abrirArquivoNoEditor(outro); else IDE.editor?.setModel(null);
  }
  desenharAbasIDE();
}

// ⌘S salva e ⌘W fecha o arquivo quando o foco está no editor.
const focoNaIDE = () => IDE.aberta && $('#ide')?.contains(document.activeElement);
extras.interceptar.push((acao) => {
  if (!focoNaIDE()) return false;
  if (acao === 'salvarLayout') { salvarArquivo(); return true; }
  if (acao === 'fecharPainel') { IDE.atual ? fecharArquivo() : fecharIDE(); return true; }
  return false;
});
extras.acoes.editor = () => (IDE.aberta ? fecharIDE() : abrirIDE());
extras.acoes.problemas = () => { abrirIDE(); $('#ide')?.classList.remove('problemas-fechados'); };
extras.rotulos.editor = 'Editor';
extras.rotulos.problemas = 'Problemas';

// =====================================================================
// Problemas: erros e avisos que apareceram nos terminais
// =====================================================================
const EXT = 'tsx?|jsx?|mjs|cjs|mts|cts|json|css|scss|less|html|vue|svelte|py|go|rs|rb|java|kt|swift|php|sh|ya?ml|sql|prisma|graphql|dart|c|cpp|h|cs|lua|md';
const RE_TSC = new RegExp(`^(\\S.*?\\.(?:${EXT}))\\((\\d+),(\\d+)\\):\\s*(error|warning)\\s*(TS\\d+)?:?\\s*(.*)$`);
const RE_TSC2 = new RegExp(`^(\\S.*?\\.(?:${EXT})):(\\d+):(\\d+)\\s+-\\s+(error|warning)\\s*(TS\\d+)?:?\\s*(.*)$`);
const RE_ESLINT_ARQ = new RegExp(`^(\\/\\S.*\\.(?:${EXT}))$`);
const RE_ESLINT_LINHA = /^\s+(\d+):(\d+)\s+(error|warning)\s+(.+?)(?:\s{2,}(\S+))?$/;
const RE_GERAL = new RegExp(`((?:\\/|\\.\\.?\\/|[\\w@-]+\\/)[\\w@.+\\-\\/\\[\\]]*\\.(?:${EXT})):(\\d+)(?::(\\d+))?`);
const RE_PROMPT = /^\S+@\S+ .*[%$#] |^[❯›➜λ] |^\$ /;
const RE_RUIM = /\b(error|erro|failed|falhou|exception|cannot|não foi possível|unexpected|undefined is not|is not defined|warning|warn)\b|✖|×|⨯/i;

const chaveProblema = (p) => `${p.painel}|${p.arquivo}:${p.linha}:${p.coluna}:${p.msg}`;

function resolver(caminho, pasta) {
  if (caminho.startsWith('/')) return caminho;
  return (pasta || '').replace(/\/+$/, '') + '/' + caminho.replace(/^\.\//, '');
}

function extrairProblemas(texto, id) {
  const pasta = infoTmux[id]?.pasta || '';
  const linhas = texto.split('\n');
  const achados = [];
  let arquivoEslint = null;
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i].replace(/\s+$/, '');
    if (RE_PROMPT.test(l)) continue; // linha do prompt (o comando que a pessoa digitou), não é saída
    let m;
    if ((m = l.match(RE_TSC) || l.match(RE_TSC2))) {
      achados.push({ arquivo: resolver(m[1], pasta), linha: +m[2], coluna: +m[3], nivel: m[4], msg: `${m[5] ? m[5] + ': ' : ''}${m[6]}`, origem: 'tsc' });
      continue;
    }
    if ((m = l.match(RE_ESLINT_ARQ))) { arquivoEslint = m[1]; continue; }
    if (arquivoEslint && (m = l.match(RE_ESLINT_LINHA))) {
      achados.push({ arquivo: arquivoEslint, linha: +m[1], coluna: +m[2], nivel: m[3], msg: `${m[4]}${m[5] ? ` (${m[5]})` : ''}`, origem: 'eslint' });
      continue;
    }
    if (!l.trim()) arquivoEslint = null;
    if ((m = l.match(RE_GERAL)) && !/node_modules|node:internal/.test(m[1])) {
      const contexto = [linhas[i - 1] || '', l, linhas[i + 1] || ''].join(' ');
      if (!RE_RUIM.test(contexto)) continue;
      const msgLinha = l.replace(m[0], '').replace(/^\s*(at\s+\S+\s*)?[(:\-–\s]*/, '').trim() || (linhas[i - 1] || '').trim();
      achados.push({ arquivo: resolver(m[1], pasta), linha: +m[2], coluna: +m[3] || 1, nivel: /warn/i.test(contexto) && !/error|erro/i.test(contexto) ? 'warning' : 'error', msg: msgLinha.slice(0, 300), origem: 'terminal' });
    }
  }
  return achados.map((p) => ({ ...p, painel: id }));
}

async function atualizarProblemas(agora = false) {
  if (!IDE.aberta && !agora) return;
  if (document.hidden) return;
  const ids = [...vivos.keys()];
  const textos = await plexi.capturar(ids);
  const vistos = new Set();
  const lista = [];
  for (const [id, texto] of Object.entries(textos)) {
    for (const p of extrairProblemas(texto, id)) {
      const chave = chaveProblema(p);
      if (vistos.has(chave) || IDE.ignorados.has(chave)) continue;
      vistos.add(chave);
      lista.push(p);
    }
  }
  IDE.problemas = lista.slice(-300).reverse();
  desenharProblemas();
  if (IDE.atual) marcarProblemasNoArquivo(IDE.atual);
}
setInterval(() => atualizarProblemas(), 5000);

function desenharProblemas() {
  const n = IDE.problemas.length;
  const erros = IDE.problemas.filter((p) => p.nivel === 'error').length;
  const b = $('#contagem-problemas');
  if (b) b.textContent = erros || '';
  const titulo = $('#ide-problemas-titulo');
  if (!titulo) return;
  titulo.textContent = `Problemas  ${erros} erro(s) · ${n - erros} aviso(s)`;
  $('#ide-problemas-lista').replaceChildren(...(n ? IDE.problemas.map((p) => el('li', `problema ${p.nivel}`, {
    title: `${p.arquivo}:${p.linha}:${p.coluna}`,
    onclick: () => abrirArquivoNoEditor(p.arquivo, p.linha, p.coluna),
  },
  el('span', 'nivel', { texto: p.nivel === 'error' ? '✕' : '!' }),
  el('span', 'msg', { texto: p.msg || '(sem mensagem)' }),
  el('span', 'onde', { texto: `${nomeBase(p.arquivo)}:${p.linha}` }),
  el('span', 'qual-painel', { texto: nomeDoPainel(p.painel) }))) : [el('li', 'vazio', { texto: 'Nenhum erro nos terminais. Os erros de tsc, eslint, Next, Node e afins aparecem aqui sozinhos.' })]));
}

function marcarProblemasNoArquivo(caminho) {
  const f = IDE.arquivos.get(caminho);
  if (!f || !IDE.monaco) return;
  const m = IDE.monaco;
  m.editor.setModelMarkers(f.model, 'plexi', IDE.problemas.filter((p) => p.arquivo === caminho).map((p) => ({
    startLineNumber: p.linha, startColumn: p.coluna || 1, endLineNumber: p.linha, endColumn: (p.coluna || 1) + 200,
    message: `${p.msg}  (${nomeDoPainel(p.painel)})`, severity: p.nivel === 'error' ? m.MarkerSeverity.Error : m.MarkerSeverity.Warning,
  })));
}

// =====================================================================
// ⌘-clique em arquivo:linha no terminal abre no editor
// =====================================================================
const RE_LINK = new RegExp(`((?:\\/|\\.\\.?\\/|~\\/|[\\w@-]+\\/)[\\w@.+\\-\\/\\[\\]]*\\.(?:${EXT}))(?::(\\d+))?(?::(\\d+))?|\\b([\\w@.+\\-]+\\.(?:${EXT})):(\\d+)(?::(\\d+))?`, 'g');
extras.aoPainel.push((v) => {
  v.term.registerLinkProvider({
    provideLinks(y, callback) {
      const linha = v.term.buffer.active.getLine(y - 1)?.translateToString(true) || '';
      const links = [];
      for (const m of linha.matchAll(RE_LINK)) {
        const arquivo = m[1] || m[4];
        const n = m[2] || m[5];
        const col = m[3] || m[6];
        if (!arquivo || /^https?:/.test(arquivo)) continue;
        links.push({
          text: m[0], range: { start: { x: m.index + 1, y }, end: { x: m.index + m[0].length, y } },
          decorations: { underline: true, pointerCursor: true },
          activate: async (ev) => {
            if (!ev.metaKey) return;
            const pasta = infoTmux[v.id]?.pasta || '';
            const caminho = arquivo.startsWith('~/') ? arquivo.replace('~', pasta.match(/^\/Users\/[^/]+/)?.[0] || '') : resolver(arquivo, pasta);
            if (!(await plexi.existeArquivo(caminho))) return avisoRapido(`Não achei ${caminho}`, { erro: true });
            if (cfg.config.editor?.abrirNoVSCode) plexi.abrirNoVSCode(caminho, n);
            else abrirArquivoNoEditor(caminho, n, col);
          },
        });
      }
      callback(links);
    },
  });
});
