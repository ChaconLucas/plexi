'use strict';
// Plexi: agentes, git no cabeçalho, busca, mandar para vários, favoritos, sons, modo foco e cliques no terminal.

const ICONE = {
  antena: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="1.6" class="cheio"/><path d="M6.5 13.5a5 5 0 010-7M13.5 6.5a5 5 0 010 7M4 16a8.5 8.5 0 010-12M16 4a8.5 8.5 0 010 12"/></svg>',
  ramo: '<svg viewBox="0 0 20 20"><circle cx="6" cy="5" r="1.8"/><circle cx="6" cy="15" r="1.8"/><circle cx="14" cy="8" r="1.8"/><path d="M6 6.8v6.4M14 9.8c0 2.5-3 3-6.2 4"/></svg>',
};
const quanto = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 5) return 'agora';
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}min`;
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
};
const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// =====================================================================
// Agentes (Claude Code e outras IAs de terminal)
// =====================================================================
const agentes = new Map(); // id do painel -> { estado, desde, mensagem, pedido }
const ROTULO_AGENTE = { trabalhando: 'trabalhando', pede: 'pede você', pronto: 'terminou', esperando: 'esperando' };

function agenteDe(v) {
  if (!agentes.has(v.id)) agentes.set(v.id, { estado: 'esperando', desde: Date.now() });
  return agentes.get(v.id);
}
function mudarAgente(v, estado, extra = {}) {
  const a = agenteDe(v);
  if (a.estado !== estado) { a.estado = estado; a.desde = Date.now(); }
  Object.assign(a, extra);
  desenharExtras(v);
  if (gavetaAberta === 'agentes') gavetaAgentes();
  contarAgentes();
  window.publicarCelular?.();
}

extras.aoAviso.push((v, a) => {
  const d = a.dados || {};
  if (a.tipo === 'inicio') mudarAgente(v, 'esperando', { mensagem: '', pedido: '' });
  else if (a.tipo === 'trabalhando') mudarAgente(v, 'trabalhando', { pedido: String(d.prompt || '').slice(0, 300), mensagem: '' });
  else if (a.tipo === 'pede') mudarAgente(v, 'pede', { mensagem: String(d.message || '') });
  else if (a.tipo === 'pronto') mudarAgente(v, 'pronto', { mensagem: '' });
});

// Sem os hooks, adivinha pelo movimento do terminal.
extras.aoDados.push((v) => {
  if (!v.ia || v.viaHook) return;
  const agora = Date.now();
  if (!v._rajada || agora - (v._ultimoDado || 0) > 600) v._rajada = agora;
  v._ultimoDado = agora;
  const a = agenteDe(v);
  if (a.estado !== 'trabalhando' && agora - v._rajada > 1500 && !painelVisivelEFocado(v)) mudarAgente(v, 'trabalhando');
});
setInterval(() => {
  const agora = Date.now();
  for (const v of vivos.values()) {
    const a = agentes.get(v.id);
    if (!a) continue;
    if (!v.viaHook && a.estado === 'trabalhando' && agora - (v._ultimoDado || 0) > (cfg.config.avisos?.silencioMs || 3500)) mudarAgente(v, 'pronto');
    else if (a.estado === 'trabalhando' || gavetaAberta === 'agentes') desenharExtras(v);
  }
  if (gavetaAberta === 'agentes') atualizarTemposAgentes();
}, 1000);

function contarAgentes() {
  const n = [...agentes.entries()].filter(([id, a]) => (a.estado === 'pede' || a.estado === 'pronto') && vivos.get(id)?.aviso).length;
  const trabalhando = [...agentes.values()].filter((a) => a.estado === 'trabalhando').length;
  const b = $('#contagem-agentes');
  if (b) { b.textContent = n || ''; b.classList.toggle('alerta', n > 0); }
  $('[data-gaveta="agentes"]')?.classList.toggle('girando', trabalhando > 0);
}

function gavetaAgentes() {
  const corpo = $('#gaveta-corpo');
  const lista = [...vivos.values()].filter((v) => v.ia || agentes.has(v.id));
  const por = (e) => lista.filter((v) => agenteDe(v).estado === e).length;
  const ordem = { pede: 0, pronto: 1, trabalhando: 2, esperando: 3 };
  lista.sort((a, b) => ordem[agenteDe(a).estado] - ordem[agenteDe(b).estado] || agenteDe(b).desde - agenteDe(a).desde);
  const cartoes = lista.map((v) => {
    const a = agenteDe(v);
    const meta = estado.paineis[v.id] || {};
    const info = infoTmux[v.id] || {};
    const g = gitDe[info.pasta];
    const campo = el('input', 'campo', { placeholder: 'Responder (Enter envia)', spellcheck: 'false' });
    campo.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && campo.value.trim()) { plexi.escrever(v.id, campo.value); setTimeout(() => plexi.escrever(v.id, '\r'), 40); campo.value = ''; avisoRapido(`Enviado para ${nomeDoPainel(v.id)}`); }
    });
    return el('div', `cartao agente estado-${a.estado}`, { style: meta.cor ? { '--cor-painel': meta.cor } : {} },
      el('div', 'titulo', {},
        el('span', 'ponto-agente'),
        el('span', '', { texto: nomeDoPainel(v.id) }),
        el('span', `etiqueta estado`, { texto: ROTULO_AGENTE[a.estado] }),
        el('span', 'tempo', { 'data-desde': a.desde, texto: quanto(Date.now() - a.desde) }),
      ),
      el('div', 'sub', { texto: [encurtar(info.pasta), g ? `⎇ ${g.branch}${g.mudancas ? ` · ${g.mudancas} mudança(s)` : ''}` : ''].filter(Boolean).join('   ') }),
      a.mensagem ? el('div', 'mensagem', { texto: a.mensagem }) : null,
      a.pedido ? el('div', 'pedido', { texto: `“${a.pedido}”` }) : null,
      el('div', 'acoes', {},
        el('button', 'botao contorno', { texto: 'Ir para o painel', onclick: () => { fecharGaveta(); focar(v.id); } }),
        el('button', 'botao contorno', { texto: 'Esc', title: 'Interromper (manda Esc)', onclick: () => plexi.escrever(v.id, '\x1b') }),
        a.estado === 'pede' ? el('button', 'botao contorno', { texto: 'Sim (1)', title: 'Responde a primeira opção', onclick: () => plexi.escrever(v.id, '1') }) : null,
      ),
      campo,
    );
  });
  corpo.replaceChildren(
    el('div', 'resumo-agentes', {},
      ...[['pede', 'pedem você'], ['pronto', 'terminaram'], ['trabalhando', 'trabalhando'], ['esperando', 'esperando']].map(([e, r]) => el('div', `resumo estado-${e}`, {}, el('strong', '', { texto: por(e) }), el('span', '', { texto: r })))),
    ...(cartoes.length ? cartoes : [el('div', 'vazio', { texto: 'Nenhum agente aberto. Rode o Claude Code num painel e ele aparece aqui.' })]),
    el('p', 'dica', { texto: 'Os avisos exatos vêm dos hooks do Claude Code (bin/plexi-avisar). Sem eles, o Plexi adivinha pelo movimento do terminal.' }),
  );
}
function atualizarTemposAgentes() {
  document.querySelectorAll('#gaveta-corpo .tempo[data-desde]').forEach((t) => { t.textContent = quanto(Date.now() - Number(t.dataset.desde)); });
}
extras.gavetas.agentes = { titulo: 'Agentes', desenhar: gavetaAgentes };
extras.acoes.agentes = () => abrirGaveta('agentes');
extras.rotulos.agentes = 'Agentes';

// =====================================================================
// Git no cabeçalho
// =====================================================================
const gitDe = {};
async function atualizarGit() {
  if (document.hidden) return;
  const pastas = [...new Set([...vivos.values()].map((v) => infoTmux[v.id]?.pasta).filter(Boolean))];
  if (!pastas.length) return;
  Object.assign(gitDe, await plexi.git(pastas));
  for (const v of vivos.values()) desenharExtras(v);
}
setInterval(atualizarGit, 5000);
extras.aoIniciar.push(() => setTimeout(atualizarGit, 800));

// Selos do cabeçalho: agente, git e "mandando para vários".
function desenharExtras(v) {
  const info = infoTmux[v.id] || {};
  const partes = [];
  if (v.ia) {
    const a = agenteDe(v);
    partes.push(el('span', `chip-agente estado-${a.estado}`, { title: a.mensagem || a.pedido || '' }, el('i'), `${ROTULO_AGENTE[a.estado]}${a.estado === 'trabalhando' ? ' · ' + quanto(Date.now() - a.desde) : ''}`));
  } else if (agentes.has(v.id)) {
    agentes.delete(v.id);
    contarAgentes();
  }
  const g = gitDe[info.pasta];
  if (g?.branch) {
    partes.push(el('span', 'chip-git', { title: 'Abrir a pasta no editor', onclick: (e) => { e.stopPropagation(); window.abrirEditorEm?.(info.pasta); } },
      el('span', '', { html: ICONE.ramo }), g.branch,
      g.mudancas ? el('b', 'sujo', { texto: `●${g.mudancas}` }) : null,
      g.ahead ? el('b', '', { texto: `↑${g.ahead}` }) : null,
      g.behind ? el('b', '', { texto: `↓${g.behind}` }) : null,
      g.conflitos ? el('b', 'conflito', { texto: `⚠${g.conflitos}` }) : null));
  }
  if (v.transmitir) partes.push(el('span', 'chip-transmitir', { html: ICONE.antena + '<span>mandando</span>' }));
  v.extrasEl.replaceChildren(...partes);
}
extras.aoCabecalho.push((v) => desenharExtras(v));

// =====================================================================
// Buscar em todos os terminais (Cmd+Shift+F)
// =====================================================================
async function abrirBusca() {
  let fundo = $('#busca');
  if (!fundo) {
    fundo = el('div', 'paleta-fundo', { id: 'busca' },
      el('div', 'paleta busca', {},
        el('input', '', { id: 'busca-texto', placeholder: 'Buscar em todos os terminais (erros, URLs, comandos…)', autocomplete: 'off', spellcheck: 'false' }),
        el('div', 'busca-info', { id: 'busca-info' }),
        el('ul', '', { id: 'busca-lista' })));
    document.body.append(fundo);
  }
  fundo.hidden = false;
  animarEntrada(fundo.firstChild);
  const campo = $('#busca-texto');
  const lista = $('#busca-lista');
  const infoEl = $('#busca-info');
  const ids = [...vivos.keys()];
  infoEl.textContent = 'Lendo os terminais…';
  const textos = await plexi.capturar(ids);
  infoEl.textContent = `${Object.keys(textos).length} terminais · até 5.000 linhas de cada`;
  let resultados = [];
  let sel = 0;
  const desenhar = () => {
    const termo = campo.value;
    if (termo.length < 2) { lista.replaceChildren(); resultados = []; return; }
    const t = termo.toLowerCase();
    resultados = [];
    for (const [id, texto] of Object.entries(textos)) {
      const linhas = texto.split('\n');
      for (let i = linhas.length - 1; i >= 0 && resultados.length < 300; i--) {
        if (linhas[i].toLowerCase().includes(t)) resultados.push({ id, linha: linhas[i].trim(), n: i });
      }
    }
    sel = Math.min(sel, Math.max(0, resultados.length - 1));
    const re = new RegExp(termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    lista.replaceChildren(...resultados.slice(0, 150).map((r, n) => {
      const meta = estado.paineis[r.id] || {};
      const li = el('li', n === sel ? 'sel' : '', { onclick: () => escolher(r), onmousemove: () => { if (sel !== n) { sel = n; marcar(); } } },
        el('span', 'grupo', { texto: nomeDoPainel(r.id), style: meta.cor ? { color: meta.cor } : {} }),
        el('span', 'linha-busca', { html: escapar(r.linha.slice(0, 220)).replace(re, (m) => `<mark>${m}</mark>`) }));
      return li;
    }));
    infoEl.textContent = resultados.length ? `${resultados.length >= 300 ? '300+' : resultados.length} resultado(s)` : 'Nada encontrado';
  };
  const marcar = () => { [...lista.children].forEach((li, i) => li.classList.toggle('sel', i === sel)); lista.children[sel]?.scrollIntoView({ block: 'nearest' }); };
  const fechar = () => { fundo.hidden = true; campo.oninput = campo.onkeydown = null; vivos.get(abaAtiva()?.focado)?.term.focus(); };
  const escolher = (r) => { fechar(); focar(r.id); plexi.procurar(r.id, campo.value); };
  campo.value = '';
  campo.oninput = () => { sel = 0; desenhar(); };
  campo.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(resultados.length - 1, sel + 1); marcar(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); marcar(); e.preventDefault(); }
    else if (e.key === 'Enter' && resultados[sel]) escolher(resultados[sel]);
    else if (e.key === 'Escape') fechar();
  };
  fundo.onmousedown = (e) => { if (e.target === fundo) fechar(); };
  campo.focus();
}
extras.acoes.buscar = abrirBusca;
extras.rotulos.buscar = 'Buscar em todos os terminais';

// =====================================================================
// Mandar para vários painéis (Cmd+Alt+I)
// =====================================================================
function transmitindo() { return [...vivos.values()].filter((v) => v.transmitir); }
function atualizarFaixaTransmitir() {
  const n = transmitindo().length;
  let faixa = $('#faixa-transmitir');
  if (!n) { faixa?.remove(); return; }
  if (!faixa) { faixa = el('div', 'faixa-transmitir', { id: 'faixa-transmitir' }); document.body.append(faixa); }
  faixa.replaceChildren(el('span', '', { html: ICONE.antena }), `O que você digitar vai para ${n} painéis`,
    el('button', 'botao contorno', { texto: 'Parar', onclick: () => { for (const v of vivos.values()) v.transmitir = false; atualizarTransmitir(); } }));
}
function atualizarTransmitir() {
  for (const v of vivos.values()) { v.el.classList.toggle('transmitindo', !!v.transmitir); desenharExtras(v); }
  atualizarFaixaTransmitir();
}
extras.aoEscrever.push((id, d) => {
  const v = vivos.get(id);
  if (!v?.transmitir) return;
  const aba = abaDoPainel(id);
  for (const outro of vivos.values()) if (outro !== v && outro.transmitir && abaDoPainel(outro.id) === aba) plexi.escrever(outro.id, d);
});
extras.acoes.transmitir = () => {
  const ids = idsDe(abaAtiva().arvore);
  const ligar = ids.some((id) => !vivos.get(id).transmitir);
  for (const id of ids) vivos.get(id).transmitir = ligar;
  atualizarTransmitir();
  avisoRapido(ligar ? 'Mandando para todos os painéis desta aba' : 'Parou de mandar para vários');
};
extras.rotulos.transmitir = 'Mandar para todos os painéis da aba';
extras.aoPainel.push((v) => {
  v.acoesEl.prepend(el('button', 'botao', { title: 'Incluir este painel no "mandar para vários" (⌥⌘I liga em todos)', html: ICONE.antena,
    onclick: (e) => { e.stopPropagation(); v.transmitir = !v.transmitir; atualizarTransmitir(); } }));
});

// =====================================================================
// Comandos favoritos
// =====================================================================
function rodarFavorito(f, onde = f.onde) {
  if (onde === 'novo') { dividir('h', { comando: f.comando, nome: f.nome }); return; }
  const id = abaAtiva()?.focado;
  if (!id) return;
  plexi.escrever(id, f.comando + '\r');
  focar(id);
}
function gravarFavoritos() { plexi.gravar('favoritos.json', cfg.favoritos); }
function gavetaFavoritos(editando = null) {
  const corpo = $('#gaveta-corpo');
  const form = () => {
    const f = editando === 'novo' ? { nome: '', comando: '', onde: 'atual' } : { ...cfg.favoritos[editando] };
    const nome = el('input', 'campo', { value: f.nome, placeholder: 'Nome (ex.: Subir a API)' });
    const comando = el('textarea', 'campo mono', { placeholder: 'Comando (ex.: pnpm --filter api dev)' });
    comando.value = f.comando;
    const onde = el('select', 'campo', {}, el('option', '', { value: 'atual', texto: 'No painel atual', selected: f.onde !== 'novo' }), el('option', '', { value: 'novo', texto: 'Num painel novo ao lado', selected: f.onde === 'novo' }));
    [nome, comando].forEach((c) => c.addEventListener('keydown', (e) => e.stopPropagation()));
    return el('div', 'cartao', {}, nome, el('div', '', { style: { height: '6px' } }), comando, el('div', '', { style: { height: '6px' } }), onde,
      el('div', 'acoes', {},
        el('button', 'botao primario', { texto: 'Salvar', onclick: () => {
          if (!comando.value.trim()) return;
          const novo = { nome: nome.value.trim() || comando.value.trim().slice(0, 40), comando: comando.value.trim(), onde: onde.value };
          if (editando === 'novo') cfg.favoritos.push(novo); else cfg.favoritos[editando] = novo;
          gravarFavoritos(); gavetaFavoritos();
        } }),
        el('button', 'botao', { texto: 'Cancelar', onclick: () => gavetaFavoritos() })));
  };
  corpo.replaceChildren(
    el('p', 'dica', { texto: 'Os comandos que você mais usa, a um clique. Também aparecem na paleta (⌘K).' }),
    editando !== null ? form() : el('button', 'botao primario', { texto: 'Novo comando', onclick: () => gavetaFavoritos('novo') }),
    el('h3', '', { texto: 'Salvos' }),
    ...(cfg.favoritos.length ? cfg.favoritos.map((f, i) => editando === i ? null : el('div', 'cartao favorito', {},
      el('div', 'titulo', {}, f.nome, el('span', 'etiqueta', { texto: f.onde === 'novo' ? 'painel novo' : 'painel atual' })),
      el('code', 'comando', { texto: f.comando }),
      el('div', 'acoes', {},
        el('button', 'botao primario', { texto: 'Rodar', onclick: () => { fecharGaveta(); rodarFavorito(f); } }),
        el('button', 'botao contorno', { texto: f.onde === 'novo' ? 'No painel atual' : 'Em painel novo', onclick: () => { fecharGaveta(); rodarFavorito(f, f.onde === 'novo' ? 'atual' : 'novo'); } }),
        el('button', 'botao', { texto: 'Editar', onclick: () => gavetaFavoritos(i) }),
        el('button', 'botao perigo', { texto: 'Apagar', onclick: (e) => {
          if (e.currentTarget.dataset.certeza) { cfg.favoritos.splice(i, 1); gravarFavoritos(); gavetaFavoritos(); }
          else { e.currentTarget.dataset.certeza = '1'; e.currentTarget.textContent = 'Apagar mesmo?'; }
        } })))) : [el('div', 'vazio', { texto: 'Nenhum comando salvo.' })]),
  );
}
extras.gavetas.favoritos = { titulo: 'Comandos favoritos', desenhar: () => gavetaFavoritos() };
extras.acoes.favoritos = () => abrirGaveta('favoritos');
extras.rotulos.favoritos = 'Comandos favoritos';
extras.itensPaleta.push(() => cfg.favoritos.map((f) => ({ grupo: 'Rodar', texto: f.nome, fazer: () => rodarFavorito(f) })));
extras.aoConfig.push((qual, conteudo) => {
  if (qual === 'favoritos') { cfg.favoritos = Array.isArray(conteudo) ? conteudo : []; if (gavetaAberta === 'favoritos' && !$('#gaveta-corpo input')) gavetaFavoritos(); }
});

// =====================================================================
// Sons (sintetizados, sem arquivos)
// =====================================================================
let audio = null;
const SONS = {
  sino: 'Sino', gota: 'Gota', moeda: 'Moeda', acorde: 'Acorde', oitoBits: '8 bits', suave: 'Suave', clique: 'Clique',
};
function tocarSom(estilo = cfg.config.sons?.estilo || 'sino', volume = cfg.config.sons?.volume ?? 0.5) {
  try {
    audio ||= new AudioContext();
    const t0 = audio.currentTime + 0.01;
    const saida = audio.createGain();
    saida.gain.value = Math.max(0, Math.min(1, volume)) * 0.6;
    saida.connect(audio.destination);
    const nota = (freq, ini, dur, tipo = 'sine', pico = 0.8, freqFim) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = tipo;
      o.frequency.setValueAtTime(freq, t0 + ini);
      if (freqFim) o.frequency.exponentialRampToValueAtTime(freqFim, t0 + ini + dur);
      g.gain.setValueAtTime(0.0001, t0 + ini);
      g.gain.exponentialRampToValueAtTime(pico, t0 + ini + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + ini + dur);
      o.connect(g); g.connect(saida);
      o.start(t0 + ini); o.stop(t0 + ini + dur + 0.05);
    };
    ({
      sino: () => { nota(880, 0, 1.2, 'sine', 0.7); nota(1320, 0, 0.9, 'sine', 0.25); nota(1760, 0.12, 0.8, 'sine', 0.2); },
      gota: () => nota(1400, 0, 0.25, 'sine', 0.8, 380),
      moeda: () => { nota(988, 0, 0.09, 'square', 0.25); nota(1319, 0.08, 0.45, 'square', 0.25); },
      acorde: () => { [523, 659, 784, 1047].forEach((f, i) => nota(f, i * 0.07, 0.9, 'triangle', 0.45)); },
      oitoBits: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => nota(f, i * 0.06, 0.08, 'square', 0.2)); },
      suave: () => { nota(440, 0, 1.6, 'sine', 0.35); nota(554, 0.05, 1.6, 'sine', 0.25); nota(659, 0.1, 1.6, 'sine', 0.2); },
      clique: () => nota(2000, 0, 0.04, 'triangle', 0.5, 800),
    }[estilo] || (() => {}))();
  } catch {}
}
extras.aoMarcar.push((_v, tipo) => {
  const s = cfg.config.sons || {};
  if (!s.ligado) return;
  if ((tipo === 'terminou' && s.terminou !== false) || (tipo === 'pede' && s.pede !== false) || tipo === 'sino') tocarSom();
});

// =====================================================================
// Modo foco (Cmd+Alt+Enter)
// =====================================================================
let focoAnterior = null;
extras.acoes.modoFoco = () => {
  const aba = abaAtiva();
  const ligar = !document.body.classList.contains('modo-foco');
  document.body.classList.toggle('modo-foco', ligar);
  if (ligar) { focoAnterior = aba.maximizado; aba.maximizado = aba.focado; avisoRapido('Modo foco · ⌥⌘↩ para sair'); }
  else aba.maximizado = focoAnterior;
  render();
};
extras.rotulos.modoFoco = 'Modo foco';

// =====================================================================
// Arrastar arquivo para o terminal cola o caminho
// =====================================================================
const aspas = (p) => (/^[\w@%+=:,./-]+$/.test(p) ? p : `'${p.replace(/'/g, `'\\''`)}'`);
window.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
window.addEventListener('drop', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
extras.aoPainel.push((v) => {
  v.corpo.addEventListener('drop', (e) => {
    const arquivos = [...(e.dataTransfer?.files || [])].map((f) => plexi.caminhoDoArquivo(f)).filter(Boolean);
    if (!arquivos.length) return;
    e.preventDefault();
    plexi.escrever(v.id, arquivos.map(aspas).join(' ') + ' ');
    focar(v.id);
  });
});

// =====================================================================
// Shells: abrir um painel em bash, zsh, fish, nushell, PowerShell…
// =====================================================================
let shellsDoMac = { lista: [] };
extras.aoIniciar.push(async () => { shellsDoMac = await plexi.shells(); });
extras.itensPaleta.push(() => shellsDoMac.lista.flatMap((s) => [
  { grupo: 'Shell', texto: `Novo painel com ${s.rotulo} (${s.caminho})`, fazer: () => dividir('h', { shell: s.caminho }) },
  { grupo: 'Shell', texto: `Nova aba com ${s.rotulo}`, fazer: () => novaAbaComShell(s.caminho) },
]));
function novaAbaComShell(caminho) {
  const anterior = cfg.config.terminal?.shellPadrao;
  cfg.config.terminal ||= {};
  cfg.config.terminal.shellPadrao = caminho;
  novaAba();
  cfg.config.terminal.shellPadrao = anterior;
}

// =====================================================================
// Versão nova na Release do GitHub
// =====================================================================
let versaoAvisada = '';
async function procurarVersaoNova(manual = false) {
  if (!manual && cfg.config.atualizacoes?.procurar === false) return;
  const r = await plexi.versaoNova();
  if (!r) { if (manual) avisoRapido('Você já está na versão mais nova'); return; }
  if (r.versao === versaoAvisada && !manual) return;
  versaoAvisada = r.versao;
  avisoRapido(`Plexi ${r.versao} disponível`, { ms: 12000, acao: { rotulo: 'Ver', fazer: () => plexi.abrirLink(r.url) } });
}
extras.aoIniciar.push(() => { setTimeout(procurarVersaoNova, 15000); setInterval(procurarVersaoNova, 12 * 60 * 60 * 1000); });
extras.itensPaleta.push(() => [{ grupo: 'Plexi', texto: 'Procurar versão nova', fazer: () => procurarVersaoNova(true) }]);
