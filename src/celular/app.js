'use strict';
// Plexi no celular: lista de painéis e agentes, e o terminal de cada um.
const $ = (s) => document.querySelector(s);
const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const ROTULO = { trabalhando: 'trabalhando', pede: 'pede você', pronto: 'terminou', esperando: 'esperando' };
const quanto = (ms) => { const s = Math.round(ms / 1000); if (s < 60) return `${s}s`; const m = Math.floor(s / 60); return m < 60 ? `${m}min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };

let ws = null;
let estado = { paineis: [], tema: {} };
let aberto = null; // id do painel aberto
let term = null, fit = null;
let ajustar = localStorage.getItem('plexi-ajustar') !== 'nao';
const anteriores = new Map(); // id -> estado do agente (para avisar quando muda)

function conectar() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { $('#conexao').textContent = 'conectado'; $('#conexao').classList.add('ok'); if (aberto) abrirTerminal(aberto); };
  ws.onclose = () => { $('#conexao').textContent = 'reconectando…'; $('#conexao').classList.remove('ok'); setTimeout(conectar, 1500); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.tipo === 'estado') { estado = m; aplicarTema(); avisarMudancas(); desenharLista(); atualizarTitulo(); aplicarSomenteLeitura(); }
    else if (m.tipo === 'dados' && m.id === aberto) term?.write(m.d);
    else if (m.tipo === 'saiu' && m.id === aberto) term?.write('\r\n\x1b[2m[terminal fechado]\x1b[0m\r\n');
  };
}
const mandar = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));

function aplicarTema() {
  const t = estado.tema || {};
  const r = document.documentElement.style;
  for (const [k, v] of [['--fundo', t.fundo], ['--superficie', t.superficie], ['--borda', t.borda], ['--texto', t.texto], ['--suave', t.textoSuave], ['--destaque', t.destaque], ['--alerta', t.alerta], ['--sucesso', t.sucesso]]) if (v) r.setProperty(k, v);
  if (t.fundo) document.querySelector('meta[name=theme-color]').content = t.fundo;
  if (term && t.terminal) term.options.theme = t.terminal;
}

function avisarMudancas() {
  for (const p of estado.paineis) {
    const antes = anteriores.get(p.id);
    const agora = p.agente?.estado;
    if (antes && agora && antes !== agora && (agora === 'pede' || agora === 'pronto') && p.id !== aberto) {
      const caixa = h('div', 'aviso-topo', `${p.nome}: ${ROTULO[agora]}${p.agente.mensagem ? ' · ' + p.agente.mensagem : ''}`);
      caixa.onclick = () => { caixa.remove(); abrirTerminal(p.id); };
      document.body.append(caixa);
      setTimeout(() => caixa.remove(), 6000);
      navigator.vibrate?.([60, 40, 60]);
    }
    anteriores.set(p.id, agora);
  }
}

function aplicarSomenteLeitura() {
  const so = !!estado.somenteLeitura;
  $('#teclas').hidden = so;
  $('#enviar').hidden = so;
  $('#conexao').textContent = ws?.readyState === 1 ? (so ? 'conectado · só olhar' : 'conectado') : $('#conexao').textContent;
}

function desenharLista() {
  const ps = estado.paineis || [];
  const conta = (e) => ps.filter((p) => p.agente?.estado === e).length;
  const resumo = $('#resumo');
  resumo.replaceChildren();
  for (const [e, r] of [['pede', 'pedem você'], ['pronto', 'terminaram'], ['trabalhando', 'trabalhando']]) {
    const d = h('div', e); d.append(h('strong', '', conta(e)), r); resumo.append(d);
  }
  const lista = $('#paineis');
  lista.replaceChildren();
  if (!ps.length) { lista.append(h('div', 'vazio', 'Nenhum painel aberto no Plexi.')); return; }
  let abaAtual = null;
  for (const p of ps) {
    if (p.abaId !== abaAtual) { abaAtual = p.abaId; lista.append(h('div', 'grupo', p.aba)); }
    const c = h('button', `cartao ${p.agente?.estado || ''}`);
    c.style.setProperty('--cor', p.cor || 'var(--destaque)');
    const l1 = h('div', 'linha1');
    l1.append(h('span', 'ponto'), h('span', 'nome', p.nome));
    if (p.agente) l1.append(h('span', `estado ${p.agente.estado}`, `${ROTULO[p.agente.estado]}${p.agente.estado === 'trabalhando' ? ' · ' + quanto(Date.now() - p.agente.desde) : ''}`));
    else if (p.comando) l1.append(h('span', 'estado', p.comando));
    c.append(l1, h('div', 'sub', [p.pasta, p.git ? `⎇ ${p.git.branch}${p.git.mudancas ? ' ●' + p.git.mudancas : ''}` : ''].filter(Boolean).join('   ')));
    if (p.agente?.mensagem) c.append(h('div', 'msg', p.agente.mensagem));
    c.onclick = () => abrirTerminal(p.id);
    lista.append(c);
  }
}

function atualizarTitulo() {
  if (!aberto) return;
  const p = estado.paineis.find((x) => x.id === aberto);
  if (!p) return;
  $('#t-nome').textContent = p.nome;
  $('#t-detalhe').textContent = [p.agente ? ROTULO[p.agente.estado] : p.comando, p.pasta].filter(Boolean).join(' · ');
  $('#t-ponto').style.setProperty('--cor', p.cor || 'var(--destaque)');
}

function abrirTerminal(id) {
  if (aberto && aberto !== id) mandar({ tipo: 'fechar', id: aberto });
  aberto = id;
  $('#lista').hidden = true;
  $('#terminal').hidden = false;
  atualizarTitulo();
  if (!term) {
    term = new Terminal({ fontSize: 12, fontFamily: 'ui-monospace, Menlo, monospace', theme: estado.tema?.terminal, scrollback: 3000, allowProposedApi: true, cursorBlink: false });
    fit = new FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open($('#xterm'));
    term.onData((d) => mandar({ tipo: 'escrever', id: aberto, d }));
    new ResizeObserver(() => redimensionar()).observe($('#xterm'));
  }
  term.reset();
  $('#tamanho').textContent = ajustar ? 'Celular' : 'Mac';
  $('#xterm').classList.toggle('mac', !ajustar);
  const p = estado.paineis.find((x) => x.id === id);
  term.options.fontSize = ajustar ? 12 : 10;
  if (ajustar) { try { fit.fit(); } catch {} }
  else term.resize(p?.cols || 120, p?.rows || 40);
  mandar({ tipo: 'abrir', id, cols: term.cols, rows: term.rows, ajustar });
  history.pushState({ id }, '');
}

let esperaTamanho;
function redimensionar() {
  if (!term || !aberto || !ajustar) return;
  clearTimeout(esperaTamanho);
  esperaTamanho = setTimeout(() => { try { fit.fit(); } catch {} mandar({ tipo: 'tamanho', id: aberto, cols: term.cols, rows: term.rows }); }, 120);
}

function voltar() {
  if (aberto) mandar({ tipo: 'fechar', id: aberto });
  aberto = null;
  $('#terminal').hidden = true;
  $('#lista').hidden = false;
  desenharLista();
}

const TECLAS = [['Esc', '\x1b'], ['Tab', '\t'], ['^C', '\x03'], ['↑', '\x1b[A'], ['↓', '\x1b[B'], ['←', '\x1b[D'], ['→', '\x1b[C'], ['Enter', '\r'], ['1', '1'], ['2', '2'], ['3', '3'], ['⇧Tab', '\x1b[Z'], ['^R', '\x12'], ['^D', '\x04']];
for (const [r, seq] of TECLAS) {
  const b = h('button', '', r);
  b.type = 'button';
  b.onclick = () => { mandar({ tipo: 'escrever', id: aberto, d: seq }); navigator.vibrate?.(8); };
  $('#teclas').append(b);
}
$('#enviar').onsubmit = (e) => {
  e.preventDefault();
  const t = $('#texto').value;
  mandar({ tipo: 'escrever', id: aberto, d: t });
  setTimeout(() => mandar({ tipo: 'escrever', id: aberto, d: '\r' }), 40);
  $('#texto').value = '';
};
$('#voltar').onclick = () => history.back();
window.onpopstate = () => { if (aberto) voltar(); };
$('#tamanho').onclick = () => { ajustar = !ajustar; localStorage.setItem('plexi-ajustar', ajustar ? 'sim' : 'nao'); if (aberto) abrirTerminal(aberto); };
setInterval(() => { if (!aberto) desenharLista(); }, 5000);
conectar();
