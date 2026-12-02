'use strict';
// Plexi: Estúdio de personalização. Tudo aqui mexe no tema.json (ou config.json) e aparece na hora.

let abaEstudio = 'visual';

// ---------- utilidades ----------
const ler = (p, padrao) => { const v = p.split('.').reduce((o, k) => o?.[k], cfg.tema); return v === undefined ? padrao : v; };
function definir(p, valor, { gravar = true } = {}) {
  const ks = p.split('.');
  let o = cfg.tema;
  for (const k of ks.slice(0, -1)) { if (typeof o[k] !== 'object' || o[k] === null) o[k] = {}; o = o[k]; }
  o[ks.at(-1)] = valor;
  aplicarTema(cfg.tema);
  if (gravar) gravarTema();
}
function hexDe(v) {
  v = String(v || '#000000').trim();
  const m = v.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('');
  if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + [...v.slice(1)].map((c) => c + c).join('');
  return v.slice(0, 7);
}
function manterAlfa(hex, original) {
  const o = String(original || '');
  const m = o.match(/rgba\([^)]*,\s*([\d.]+)\s*\)/);
  const a = m ? m[1] : o.length === 9 && o.startsWith('#') ? (parseInt(o.slice(7), 16) / 255).toFixed(2) : null;
  if (a === null) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
function hsl(h, s, l, a = 1) {
  s /= 100; l /= 100; h = ((h % 360) + 360) % 360;
  const k = (n) => (n + h / 30) % 12;
  const f = (n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const rgb = [f(0), f(8), f(4)].map((x) => Math.round(x * 255));
  return a >= 1 ? '#' + rgb.map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase() : `rgba(${rgb.join(', ')}, ${a})`;
}

// ---------- controles ----------
function slider(rotulo, p, min, max, passo, padrao, sufixo = '') {
  const v = ler(p, padrao);
  const num = el('span', 'num', { texto: `${v}${sufixo}` });
  const r = el('input', '', { type: 'range', min, max, step: passo, value: v });
  r.addEventListener('input', () => { num.textContent = `${r.value}${sufixo}`; definir(p, Number(r.value)); });
  return el('div', 'controle', {}, el('label', '', { texto: rotulo }), r, num);
}
function cor(rotulo, p, padrao = '#C084FC') {
  const original = ler(p, padrao);
  const i = el('input', '', { type: 'color', value: hexDe(original) });
  i.addEventListener('input', () => definir(p, manterAlfa(i.value, ler(p, padrao))));
  return el('div', 'controle', {}, el('label', '', { texto: rotulo }), i, el('span'));
}
function alternarTema(rotulo, p, padrao = false, aoMudar) {
  return el('label', 'alternar', { style: { margin: '7px 0' } },
    el('input', '', { type: 'checkbox', checked: !!ler(p, padrao), onchange: (e) => { definir(p, e.target.checked); aoMudar?.(e.target.checked); } }), rotulo);
}
function chips(p, opcoes, padrao, aoMudar) {
  const atual = ler(p, padrao);
  const caixa = el('div', 'chips');
  for (const [valor, rotulo] of opcoes) {
    caixa.append(el('button', `chip${valor === atual ? ' ativo' : ''}`, { texto: rotulo, onclick: () => {
      caixa.querySelectorAll('.chip').forEach((c) => c.classList.remove('ativo'));
      caixa.querySelector(`[data-v="${CSS.escape(String(valor))}"]`)?.classList.add('ativo');
      definir(p, valor);
      aoMudar?.(valor);
    }, 'data-v': String(valor) }));
  }
  return caixa;
}
function texto(rotulo, p, padrao = '', placeholder = '', aoMudar) {
  const i = el('input', '', { type: 'text', value: ler(p, padrao), placeholder, spellcheck: 'false' });
  i.addEventListener('input', () => { definir(p, i.value); aoMudar?.(i.value); });
  i.addEventListener('keydown', (e) => e.stopPropagation());
  return el('div', 'controle', {}, el('label', '', { texto: rotulo }), i, el('span'));
}
function selecao(rotulo, p, opcoes, padrao) {
  const atual = ler(p, padrao);
  const s = el('select', '', { onchange: (e) => definir(p, e.target.value) },
    ...opcoes.map(([v, r]) => el('option', '', { value: v, texto: r, selected: v === atual })));
  return el('div', 'controle', {}, el('label', '', { texto: rotulo }), s, el('span'));
}
const h3 = (t) => el('h3', '', { texto: t });
const dica = (t) => el('p', 'dica', { texto: t });

// ---------- a gaveta ----------
function gavetaPersonalizar() {
  const corpo = $('#gaveta-corpo');
  const abas = [['visual', 'Visual'], ['fundo', 'Fundo'], ['movimento', 'Movimento'], ['ascii', 'ASCII'], ['terminal', 'Terminal'], ['mais', 'Mais']];
  const barra = el('div', 'abas-estudio', {}, ...abas.map(([id, r]) => el('button', id === abaEstudio ? 'ativa' : '', { texto: r, onclick: () => { abaEstudio = id; gavetaPersonalizar(); } })));
  const conteudo = { visual: estudioVisual, fundo: estudioFundo, movimento: estudioMovimento, ascii: estudioAscii, terminal: estudioTerminal, mais: estudioMais }[abaEstudio]();
  const rolagem = corpo.scrollTop;
  corpo.replaceChildren(...[conteudo].flat());
  $('#gaveta').querySelector('.abas-estudio')?.remove();
  $('#gaveta .gaveta-topo').after(barra);
  corpo.scrollTop = rolagem;
}

// ---------- Visual ----------
function estudioVisual() {
  const pedido = el('textarea', 'campo', { placeholder: 'Ex.: "fundo de estrelas, rosa neon, cantos bem redondos e entrada estilo matrix"' });
  pedido.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) enviar(); });
  const saida = el('div', 'saida-ia');
  const botaoPedir = el('button', 'botao primario', { texto: iaRodando ? 'Trabalhando…' : 'Pedir para a IA', disabled: iaRodando });
  const botaoCancelar = el('button', 'botao', { texto: 'Cancelar', hidden: !iaRodando, onclick: () => plexi.cancelarIA() });
  const enviar = async () => {
    const t = pedido.value.trim();
    if (!t) return;
    saida.textContent = '';
    const r = await plexi.pedirIA(t);
    if (r?.erro) return avisoRapido(r.erro, { erro: true });
    iaRodando = true;
    botaoPedir.disabled = true; botaoPedir.textContent = 'Trabalhando…'; botaoCancelar.hidden = false;
  };
  botaoPedir.addEventListener('click', enviar);
  iaUI = { saida, botaoPedir, botaoCancelar };

  const modelos = el('div', 'modelos', {}, ...cfg.temas.map((t) => {
    const letras = ASCII.letreiro('PLEXI', 'compacto').join('\n');
    return el('button', `modelo${t.nome === cfg.tema.nome ? ' atual' : ''}`, {
      title: t.nome,
      style: { background: `radial-gradient(circle at 85% 10%, ${t.destaque2 || '#f0f'}aa 0, transparent 55%), linear-gradient(135deg, ${hexDe(t.fundo || '#111')}, ${hexDe(t.fundo || '#111')} 40%, ${t.destaque || '#80f'})` },
      onclick: () => plexi.aplicarTema(t.arquivo),
    }, el('pre', '', { texto: letras, style: { color: t.destaque || '#fff' } }), el('span', 'rotulo', { texto: t.nome }), el('span', 'detalhes', { texto: [t.fundoAscii, t.movimento].filter((x) => x && x !== 'nenhum').join(' · ') }));
  }));

  const cores = el('div', 'cores-rapidas', {}, ...[['cores.destaque', 'Destaque'], ['cores.destaque2', 'Destaque 2'], ['cores.fundo', 'Fundo'], ['cores.texto', 'Texto']].map(([p, r]) => {
    const i = el('input', '', { type: 'color', value: hexDe(ler(p, '#000')) });
    i.addEventListener('input', () => {
      definir(p, manterAlfa(i.value, ler(p)));
      if (p === 'cores.destaque2') definir('cores.foco', i.value);
    });
    return el('label', 'cor-rapida', {}, i, r);
  }));

  return [
    h3('Pedir para a IA'),
    dica('Descreva do seu jeito. A IA mexe nos arquivos do Plexi e você vê na hora.'),
    pedido,
    el('div', 'linha', { style: { marginTop: '8px' } }, botaoPedir, botaoCancelar, el('span', 'dica', { texto: '⌘↩ envia', style: { margin: 0 } })),
    saida,
    h3('Modelos prontos'),
    dica('Um clique troca tudo: cores, fundo, movimento e ASCII.'),
    modelos,
    el('div', 'linha', { style: { marginTop: '10px', flexWrap: 'wrap' } },
      el('button', 'botao contorno', { texto: '🎲 Sortear um visual', onclick: sortearVisual }),
      el('button', 'botao contorno', { texto: 'Desfazer troca', onclick: async () => { if (!(await plexi.desfazerTema())) avisoRapido('Nada para desfazer'); } }),
      el('button', 'botao contorno', { texto: 'Salvar como modelo', onclick: () => salvarModelo(modelos) }),
    ),
    h3('Cores'),
    cores,
    h3('Vidro e transparência'),
    slider('Transparência da janela', 'vidro.opacidade', 0, 1, 0.01, 1),
    slider('Transparência dos painéis', 'vidro.opacidadePaineis', 0, 1, 0.01, 1),
    slider('Desfoque dos painéis', 'vidro.desfoquePaineis', 0, 40, 1, 0, 'px'),
    alternarTema('Desfocar o que está atrás da janela (macOS)', 'vidro.desfoqueDoMac', false),
    selecao('Tipo de vidro', 'vidro.material', [['under-window', 'Janela'], ['hud', 'HUD (escuro)'], ['fullscreen-ui', 'Tela cheia'], ['sidebar', 'Barra lateral'], ['popover', 'Popover'], ['menu', 'Menu'], ['sheet', 'Folha']], 'under-window'),
    slider('Brilho no topo', 'vidro.brilho', 0, 0.3, 0.01, 0.08),
    h3('Forma'),
    slider('Cantos', 'forma.raio', 0, 28, 1, 12, 'px'),
    slider('Espaço entre painéis', 'forma.espaco', 0, 24, 1, 8, 'px'),
    slider('Cabeçalho do painel', 'forma.alturaCabecalho', 22, 48, 1, 30, 'px'),
    slider('Barra de abas', 'forma.alturaAbas', 32, 60, 1, 40, 'px'),
    slider('Borda do foco', 'forma.bordaFoco', 1, 4, 0.5, 1.5, 'px'),
    slider('Letra da interface', 'fonte.tamanhoInterface', 10, 16, 0.5, 12.5, 'px'),
  ];
}

function salvarModelo(ancora) {
  if ($('#gaveta-corpo .novo-tema')) return;
  const campo = el('input', 'campo', { placeholder: 'Nome do modelo' });
  const salvarTema = async () => {
    if (!campo.value.trim()) return;
    definir('nome', campo.value.trim());
    await plexi.salvarTemaComo(campo.value.trim());
    avisoRapido('Modelo salvo');
  };
  campo.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') salvarTema(); });
  ancora.after(el('div', 'linha novo-tema', { style: { marginTop: '8px' } }, campo, el('button', 'botao primario', { texto: 'Salvar', onclick: salvarTema })));
  campo.focus();
}

// Monta as cores de um tema inteiro a partir de dois tons (h, h2) e de quanto cor (sat 0–100).
function aplicarPaleta(t, h, h2, sat = 85, alfa = 0.62) {
  const s1 = Math.max(12, Math.min(95, sat));
  Object.assign(t.cores ||= {}, {
    fundo: hsl(h, s1 * 0.6, 9, alfa), superficie: hsl(h, s1 * 0.55, 20, 0.45), superficieForte: hsl(h, s1 * 0.5, 15, 0.95), borda: hsl(h, s1, 75, 0.16),
    texto: hsl(h, Math.min(100, s1), 97), textoSuave: hsl(h, s1 * 0.4, 72), destaque: hsl(h, s1, 70), destaque2: hsl(h2, s1, 68), foco: hsl(h2, s1, 68),
  });
  t.paineis = [0, 40, 80, 140, 200, 260, 300, 330].map((d) => hsl(h + d, Math.max(55, s1), 70));
  t.terminal ||= {};
  Object.assign(t.terminal.cores ||= {}, { fundo: hsl(h, s1 * 0.7, 6, alfa < 1 ? 0.55 : 1), texto: hsl(h, s1 * 0.7, 93), cursor: hsl(h2, s1, 68), selecao: hsl(h, s1, 70, 0.35) });
  t.fundo ||= {};
  t.fundo.gradienteCores = [hsl(h, s1, 35), hsl(h2, s1, 45), hsl(h, s1 * 0.6, 8)];
  return t;
}

function sortearVisual() {
  const h = Math.floor(Math.random() * 360);
  const h2 = h + 30 + Math.floor(Math.random() * 60);
  const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
  const t = structuredClone(cfg.tema);
  t.nome = 'Sorteado';
  aplicarPaleta(t, h, h2, 88);
  t.fundo = { ...(t.fundo || {}), ascii: sortear(['estrelas', 'matrix', 'ondas', 'chuva', 'neve', 'pontos', 'fogo', 'constelacao']), asciiOpacidade: 0.3 + Math.random() * 0.25, gradiente: Math.random() < 0.5 };
  t.movimento = { ...(t.movimento || {}), modelo: sortear(['suave', 'mola', 'deslizar', 'zoom', 'elastico', 'retro', 'glitch']) };
  t.ascii = { ...(t.ascii || {}), entrada: sortear(['decodificar', 'digitando', 'matrix', 'boot', 'explosao']), estilo: sortear(Object.keys(ASCII.ESTILOS)) };
  aplicarTema(t);
  gravarTema();
  gavetaPersonalizar();
  avisoRapido(`Sorteado: ${t.fundo.ascii}, ${t.movimento.modelo}, entrada ${t.ascii.entrada}`);
}

// Lê as cores da imagem de fundo e monta um tema com elas.
async function temaDaImagem(caminho = ler('fundo.imagem', '')) {
  if (!caminho) return avisoRapido('Escolha uma imagem primeiro');
  const img = new Image();
  img.src = encodeURI('file://' + caminho);
  try { await img.decode(); } catch { return avisoRapido('Não consegui ler a imagem', { erro: true }); }
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 64, 64);
  const px = ctx.getImageData(0, 0, 64, 64).data;
  const bins = new Array(36).fill(0);
  let somaSat = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255];
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    if (d < 0.06) continue;
    const s = d / (1 - Math.abs(2 * l - 1));
    let hh = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh = (hh * 60 + 360) % 360;
    const peso = s * (l > 0.15 && l < 0.85 ? 1 : 0.25);
    bins[Math.floor(hh / 10)] += peso;
    somaSat += s; n++;
  }
  if (!n) return avisoRapido('A imagem é quase sem cor: usei tons neutros');
  const ordem = bins.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
  const h1 = ordem[0][1] * 10 + 5;
  const segundo = ordem.find(([v, i]) => v > 0 && Math.min(Math.abs(i * 10 - h1), 360 - Math.abs(i * 10 - h1)) >= 30);
  const h2 = segundo ? segundo[1] * 10 + 5 : h1 + 40;
  const t = structuredClone(cfg.tema);
  t.nome = 'Da imagem';
  aplicarPaleta(t, h1, h2, Math.round((somaSat / n) * 100) + 15, ler('vidro.opacidade', 1) < 1 ? 0.62 : 0.88);
  aplicarTema(t);
  gravarTema();
  gavetaPersonalizar();
  avisoRapido('Tema montado com as cores da imagem');
}

// ---------- Fundo ----------
function estudioFundo() {
  const imagem = ler('fundo.imagem', '');
  const lista = el('div', 'imagens');
  plexi.listarFundos().then((imgs) => lista.replaceChildren(...imgs.map((f) => el('button', f === imagem ? 'atual' : '', {
    title: f.split('/').pop(), style: { backgroundImage: `url("${encodeURI('file://' + f)}")` },
    onclick: () => { definir('fundo.imagem', f); gavetaPersonalizar(); },
  }))));
  return [
    h3('Imagem'),
    el('div', 'linha', {},
      el('button', 'botao primario', { texto: imagem ? 'Trocar imagem' : 'Escolher imagem', onclick: async () => {
        const f = await plexi.escolherFundo();
        if (f) { definir('fundo.imagem', f); if (ler('fundo.imagemOpacidade') === undefined) definir('fundo.imagemOpacidade', 0.45); gavetaPersonalizar(); avisoRapido('Imagem aplicada', { ms: 6000, acao: { rotulo: 'Usar as cores dela no tema', fazer: () => temaDaImagem(f) } }); }
      } }),
      imagem ? el('button', 'botao contorno', { texto: 'Tirar', onclick: () => { definir('fundo.imagem', ''); gavetaPersonalizar(); } }) : null,
    ),
    imagem ? el('button', 'botao contorno', { texto: 'Montar o tema com as cores da imagem', style: { marginTop: '8px' }, onclick: () => temaDaImagem() }) : null,
    lista,
    slider('Opacidade', 'fundo.imagemOpacidade', 0, 1, 0.01, 0.4),
    slider('Desfoque', 'fundo.imagemDesfoque', 0, 40, 1, 0, 'px'),
    slider('Brilho', 'fundo.imagemBrilho', 0.2, 1.6, 0.05, 1),
    slider('Saturação', 'fundo.imagemSaturacao', 0, 2, 0.05, 1),
    dica('Ajuste'),
    chips('fundo.imagemAjuste', [['cover', 'Cobrir'], ['contain', 'Inteira'], ['repeat', 'Repetir']], 'cover'),
    dica('Movimento da imagem'),
    chips('fundo.imagemMovimento', [['parado', 'Parada'], ['kenburns', 'Zoom lento'], ['flutuar', 'Flutuar'], ['respirar', 'Respirar']], 'parado'),

    h3('Animação em ASCII'),
    chips('fundo.ascii', Object.entries(ASCII.FUNDOS), 'nenhum'),
    slider('Opacidade', 'fundo.asciiOpacidade', 0, 1, 0.01, 0.35),
    slider('Velocidade', 'fundo.asciiVelocidade', 0.1, 4, 0.1, 1, '×'),
    slider('Tamanho', 'fundo.asciiTamanho', 8, 28, 1, 14, 'px'),
    texto('Caracteres', 'fundo.asciiCaracteres', '', 'vazio = padrão (ex.: 01, ♥*·, ░▒▓█)'),

    h3('Gradiente animado'),
    alternarTema('Ligar gradiente', 'fundo.gradiente', false),
    cor('Cor 1', 'fundo.gradienteCores.0', '#5B21B6'),
    cor('Cor 2', 'fundo.gradienteCores.1', '#F472B6'),
    cor('Cor 3', 'fundo.gradienteCores.2', '#1A0B2E'),
    slider('Opacidade', 'fundo.gradienteOpacidade', 0, 1, 0.01, 0.5),
    slider('Duração do ciclo', 'fundo.gradienteVelocidade', 3, 60, 1, 18, 's'),

    h3('Efeitos'),
    alternarTema('Linhas de TV antiga (scanlines)', 'efeitos.scanlines', false),
    slider('Vinheta', 'efeitos.vinheta', 0, 0.9, 0.01, 0),
    slider('Granulado', 'efeitos.granulado', 0, 0.4, 0.01, 0),
    slider('Brilho no texto', 'efeitos.brilhoTexto', 0, 8, 0.5, 0, 'px'),
  ];
}

// ---------- Movimento ----------
function estudioMovimento() {
  const palco = el('div', 'palco', {}, el('div', 'demo', { texto: '▌ terminal' }));
  const demo = () => animarEntrada(palco.querySelector('.demo'));
  setTimeout(demo, 50);
  return [
    h3('Estilo de movimento'),
    dica('Vale para painéis novos, troca de aba, gavetas, paleta e avisos. Clique para ver.'),
    chips('movimento.modelo', [['nenhum', 'Nenhum'], ['suave', 'Suave'], ['mola', 'Mola'], ['deslizar', 'Deslizar'], ['zoom', 'Zoom'], ['elastico', 'Elástico'], ['retro', 'Retrô'], ['glitch', 'Glitch']], 'suave', () => setTimeout(demo, 30)),
    palco,
    el('button', 'botao contorno', { texto: 'Ver de novo', onclick: demo }),
    h3('Ritmo'),
    slider('Velocidade', 'movimento.velocidade', 0.25, 3, 0.05, 1, '×'),
    slider('Transições (ms)', 'animacao.duracaoMs', 0, 600, 10, 160),
  ];
}

// ---------- ASCII ----------
function estudioAscii() {
  const previa = el('pre');
  const legenda = el('div', 'dica', { style: { margin: '6px 0 0' } });
  const atualizarPrevia = () => {
    const v = vivos.get(abaAtiva()?.focado);
    previa.textContent = ASCII.letreiro(v ? textoDoLetreiro(v.id, ler('ascii.texto', '{nome}')) : 'PLEXI', ler('ascii.estilo', 'bloco')).join('\n');
    legenda.textContent = v ? textoDoLetreiro(v.id, ler('ascii.subtitulo', '{pasta} · {hora}')) : '';
  };
  atualizarPrevia();
  const testar = () => { const v = vivos.get(abaAtiva()?.focado); if (v) mostrarEntrada(v, true); };
  return [
    h3('Entrada do terminal'),
    dica('A animação que toca quando um terminal novo abre.'),
    chips('ascii.entrada', Object.entries(ASCII.ENTRADAS), 'decodificar'),
    el('div', 'linha', { style: { marginTop: '8px' } }, el('button', 'botao primario', { texto: 'Testar no painel', onclick: testar })),
    h3('Letreiro'),
    el('div', 'previa-ascii', {}, previa, legenda),
    chips('ascii.estilo', Object.entries(ASCII.ESTILOS).map(([k, e]) => [k, e.nome]), 'bloco', atualizarPrevia),
    texto('Texto', 'ascii.texto', '{nome}', '{nome} {pasta} {hora} {aba}', atualizarPrevia),
    texto('Legenda', 'ascii.subtitulo', '{pasta} · {hora}', 'linha pequena embaixo', atualizarPrevia),
    slider('Duração', 'ascii.duracaoMs', 400, 4000, 100, 1300, 'ms'),
    h3('Abertura do app'),
    alternarTema('Mostrar ao abrir o Plexi', 'ascii.abertura', true),
    texto('Texto', 'ascii.textoAbertura', 'PLEXI', 'ex.: SEU NOME'),
    texto('Frase', 'ascii.frase', 'vários terminais, nenhum cai', ''),
    el('button', 'botao contorno', { texto: 'Ver a abertura', onclick: () => abertura() }),
  ];
}

// ---------- Terminal ----------
function estudioTerminal() {
  const candidatas = ['SF Mono', 'Menlo', 'Monaco', 'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'IBM Plex Mono', 'Source Code Pro', 'Hack', 'Iosevka', 'Victor Mono', 'Courier New', 'Andale Mono', 'PT Mono'];
  const existentes = candidatas.filter((f) => f === 'SF Mono' || document.fonts.check(`12px "${f}"`));
  const atual = ler('terminal.fonte', '');
  const sel = el('select', '', { onchange: (e) => definir('terminal.fonte', `'${e.target.value}', Menlo, monospace`) },
    ...existentes.map((f) => el('option', '', { value: f, texto: f, selected: atual.includes(f) })));
  const ansi = [['preto', 'Preto'], ['vermelho', 'Vermelho'], ['verde', 'Verde'], ['amarelo', 'Amarelo'], ['azul', 'Azul'], ['magenta', 'Magenta'], ['ciano', 'Ciano'], ['branco', 'Branco']];
  const grade = el('div', 'ansi', {}, ...[...ansi, ...ansi.map(([k, r]) => [`${k}Claro`, `${r} claro`])].map(([k, r]) => {
    const i = el('input', '', { type: 'color', title: r, value: hexDe(ler(`terminal.cores.${k}`, '#888888')) });
    i.addEventListener('input', () => definir(`terminal.cores.${k}`, i.value));
    return i;
  }));
  const mudarConfig = (fn) => { fn(cfg.config); plexi.gravar('config.json', cfg.config); setTimeout(gavetaPersonalizar, 60); };
  return [
    h3('Shell'),
    dica('Qual shell abre nos painéis novos. Para um painel só, use a paleta (⌘K → "Novo painel com…").'),
    el('div', 'chips', {},
      el('button', `chip${!cfg.config.terminal?.shellPadrao ? ' ativo' : ''}`, { texto: `Padrão do Mac (${(shellsDoMac.padrao || '').split('/').pop()})`, onclick: () => mudarConfig((c) => { c.terminal.shellPadrao = ''; }) }),
      ...shellsDoMac.lista.map((s) => el('button', `chip${cfg.config.terminal?.shellPadrao === s.caminho ? ' ativo' : ''}`, { texto: s.rotulo, title: s.caminho, onclick: () => mudarConfig((c) => { c.terminal.shellPadrao = s.caminho; }) }))),
    h3('Letra'),
    el('div', 'controle', {}, el('label', '', { texto: 'Fonte' }), sel, el('span')),
    slider('Tamanho', 'terminal.tamanho', 9, 24, 0.5, 13, 'px'),
    slider('Altura da linha', 'terminal.alturaLinha', 0.9, 1.8, 0.05, 1.15),
    slider('Espaço entre letras', 'terminal.espacoLetras', 0, 4, 0.5, 0, 'px'),
    h3('Cursor'),
    chips('terminal.cursor', [['bar', '▏ Barra'], ['block', '█ Bloco'], ['underline', '▁ Sublinhado']], 'bar'),
    alternarTema('Piscar', 'terminal.cursorPisca', true),
    h3('Cores do terminal'),
    cor('Fundo', 'terminal.cores.fundo'),
    cor('Texto', 'terminal.cores.texto'),
    cor('Cursor', 'terminal.cores.cursor'),
    cor('Seleção', 'terminal.cores.selecao'),
    dica('As 16 cores dos programas (normais em cima, claras embaixo):'),
    grade,
    h3('Painéis sem foco'),
    slider('Opacidade', 'terminal.opacidadeInativo', 0.3, 1, 0.01, 0.8),
    h3('Teclado'),
    el('label', 'alternar', { style: { margin: '6px 0' } },
      el('input', '', { type: 'checkbox', checked: !!cfg.config.terminal?.opcaoComoMeta, onchange: (e) => mudarConfig((c) => { c.terminal.opcaoComoMeta = e.target.checked; }) }),
      'Option funciona como Meta (Alt)'),
  ];
}

// ---------- Mais ----------
function estudioMais() {
  const mudarConfig = (fn) => { fn(cfg.config); plexi.gravar('config.json', cfg.config); };
  const alt = (rotulo, ligado, fn) => el('label', 'alternar', { style: { margin: '6px 0' } }, el('input', '', { type: 'checkbox', checked: ligado, onchange: (e) => fn(e.target.checked) }), rotulo);
  const s = cfg.config.sons || {};
  const mudarSom = (fn) => mudarConfig((c) => { c.sons ||= {}; fn(c.sons); });
  const volume = el('input', '', { type: 'range', min: 0, max: 1, step: 0.05, value: s.volume ?? 0.5 });
  volume.addEventListener('change', () => mudarSom((x) => { x.volume = Number(volume.value); tocarSom(x.estilo, x.volume); }));
  const j = cfg.config.janela || {};
  const atalho = el('input', '', { type: 'text', value: j.atalhoGlobal || '', placeholder: 'ex.: Ctrl+Alt+Space', spellcheck: 'false' });
  atalho.addEventListener('keydown', (e) => e.stopPropagation());
  atalho.addEventListener('change', () => mudarConfig((c) => { c.janela ||= {}; c.janela.atalhoGlobal = atalho.value.trim(); }));
  const comOMac = el('input', '', { type: 'checkbox' });
  plexi.abrirComOMac().then((r) => { comOMac.checked = r.ligado; if (!r.empacotado) comOMac.title = 'Vale quando o Plexi estiver instalado como app'; });
  comOMac.addEventListener('change', async () => { const r = await plexi.abrirComOMac(comOMac.checked); comOMac.checked = r.ligado; });
  const placa = cfg.config.terminal?.placaDeVideo ?? 'auto';
  return [
    h3('Sons'),
    alt('Tocar um som quando o Claude termina ou pede você', !!s.ligado, (v) => mudarSom((x) => { x.ligado = v; })),
    el('div', 'chips', {}, ...Object.entries(SONS).map(([k, r]) => el('button', `chip${(s.estilo || 'sino') === k ? ' ativo' : ''}`, { texto: r, onclick: (e) => {
      e.currentTarget.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.remove('ativo'));
      e.currentTarget.classList.add('ativo');
      tocarSom(k, s.volume ?? 0.5);
      mudarSom((x) => { x.estilo = k; });
    } }))),
    el('div', 'controle', {}, el('label', '', { texto: 'Volume' }), volume, el('span')),
    alt('Quando termina', s.terminou !== false, (v) => mudarSom((x) => { x.terminou = v; })),
    alt('Quando pede permissão', s.pede !== false, (v) => mudarSom((x) => { x.pede = v; })),
    h3('Janela'),
    el('label', 'alternar', { style: { margin: '6px 0' } }, comOMac, 'Abrir junto com o Mac'),
    el('div', 'controle', {}, el('label', '', { texto: 'Atalho global' }), atalho, el('span')),
    dica('Chama ou esconde o Plexi de qualquer app. Deixe vazio para desligar.'),
    alt('Descer do topo da tela (estilo Quake)', !!j.estiloQuake, (v) => mudarConfig((c) => { c.janela ||= {}; c.janela.estiloQuake = v; })),
    h3('Editor'),
    alt('⌘-clique em arquivo:linha abre no VS Code (em vez do editor do Plexi)', !!cfg.config.editor?.abrirNoVSCode, (v) => mudarConfig((c) => { c.editor ||= {}; c.editor.abrirNoVSCode = v; })),
    h3('Desempenho'),
    dica('Placa de vídeo nos terminais: bem mais leve com muita saída. No automático, liga quando o fundo do terminal é opaco.'),
    el('div', 'chips', {}, ...[['auto', 'Automático'], [true, 'Sempre'], [false, 'Nunca']].map(([v, r]) => el('button', `chip${placa === v ? ' ativo' : ''}`, { texto: r, onclick: () => { mudarConfig((c) => { c.terminal.placaDeVideo = v; }); setTimeout(() => { for (const x of vivos.values()) ajustarRenderizador(x); gavetaPersonalizar(); }, 50); } }))),
    h3('Atualizações'),
    alt('Avisar quando sair uma versão nova (consulta a Release no GitHub)', cfg.config.atualizacoes?.procurar !== false, (v) => mudarConfig((c) => { c.atualizacoes ||= {}; c.atualizacoes.procurar = v; })),
    el('button', 'botao contorno', { texto: 'Procurar agora', onclick: () => procurarVersaoNova(true) }),
    h3('Avisos'),
    alt('Notificação do Mac quando o Claude termina', cfg.config.avisos?.notificacaoDoMac !== false, (v) => mudarConfig((c) => { c.avisos.notificacaoDoMac = v; })),
    alt('Contador de avisos no Dock', cfg.config.avisos?.contadorNoDock !== false, (v) => mudarConfig((c) => { c.avisos.contadorNoDock = v; contarAvisos(); })),
    h3('Todos os tokens'),
    dica('Cada token vira uma variável CSS (cores.destaque → --cores-destaque) para usar no estilo.css.'),
    editorDeTokens(),
    h3('Arquivos'),
    el('div', 'linha', { style: { flexWrap: 'wrap' } },
      ...['tema.json', 'estilo.css', 'config.json', 'layouts.json', 'LEIA-ME-IA.md'].map((f) => el('button', 'botao contorno', { texto: f, onclick: () => plexi.abrirArquivo(f) })),
      el('button', 'botao contorno', { texto: 'Abrir a pasta', onclick: () => plexi.abrirArquivo('') }),
    ),
    el('div', 'linha', { style: { marginTop: '14px' } },
      el('button', 'botao contorno perigo', { texto: 'Voltar ao visual padrão', onclick: (e) => {
        if (e.currentTarget.dataset.certeza) { plexi.temaPadrao(); avisoRapido('Visual padrão de volta (dá para desfazer)'); }
        else { e.currentTarget.dataset.certeza = '1'; e.currentTarget.textContent = 'Clique de novo para confirmar'; }
      } }),
    ),
  ];
}
