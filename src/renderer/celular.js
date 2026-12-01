'use strict';
// Plexi no celular: gaveta para ligar o servidor, QR code e o retrato dos painéis que o celular recebe.

let celular = { ligado: false, clientes: 0 };

function retratoParaCelular() {
  const paineis = [];
  for (const aba of estado.abas) {
    for (const id of idsDe(aba.arvore)) {
      const v = vivos.get(id);
      const info = infoTmux[id] || {};
      const a = agentes.get(id);
      const g = gitDe[info.pasta];
      paineis.push({
        id, nome: nomeDoPainel(id), cor: estado.paineis[id]?.cor || '', aba: aba.nome || nomeDoPainel(aba.focado), abaId: aba.id,
        comando: v?.ia ? 'Claude' : SHELLS.test(info.comando || '') ? '' : info.comando || '', pasta: encurtar(info.pasta || ''),
        agente: a ? { estado: a.estado, desde: a.desde, mensagem: a.mensagem || '', pedido: a.pedido || '' } : null,
        git: g ? { branch: g.branch, mudancas: g.mudancas } : null, aviso: v?.aviso?.rotulo || '', cols: v?.cols || 0, rows: v?.rows || 0,
      });
    }
  }
  const c = cfg.tema.cores || {};
  const t = cfg.tema.terminal || {};
  return {
    paineis,
    tema: { fundo: opaca(c.fundo), superficie: c.superficieForte, borda: c.borda, texto: c.texto, textoSuave: c.textoSuave, destaque: c.destaque, destaque2: c.destaque2, alerta: c.alerta, sucesso: c.sucesso,
      terminal: { ...temaXterm(cfg.tema), background: opaca(t.cores?.fundo || '#000') }, fonte: t.fonte },
  };
}

let esperaPublicar;
window.publicarCelular = () => {
  if (!celular.ligado) return;
  clearTimeout(esperaPublicar);
  esperaPublicar = setTimeout(() => plexi.celularPublicar(retratoParaCelular()), 150);
};
setInterval(() => window.publicarCelular(), 3000);
extras.aoInfo.push(() => window.publicarCelular());
plexi.aoConectarCelular((c) => {
  const texto = `Um ${c.aparelho} conectou ao Plexi (${c.ip})`;
  avisoRapido(texto, { ms: 6000, acao: { rotulo: 'Ver', fazer: () => abrirGaveta('celular') } });
  plexi.notificar('Plexi no celular', texto);
});
plexi.aoAlertaCelular((texto) => { avisoRapido(texto, { erro: true, ms: 8000 }); plexi.notificar('Plexi no celular', texto); celular.ligado && plexi.celularEstado().then((r) => { celular = r; atualizarBotaoCelular(); }); });
plexi.aoClientesCelular((n) => { celular.clientes = n; if (gavetaAberta === 'celular') gavetaCelular(); atualizarBotaoCelular(); });

function atualizarBotaoCelular() {
  const b = $('[data-gaveta="celular"]');
  b?.classList.toggle('ligado', !!celular.ligado);
  const c = $('#contagem-celular');
  if (c) c.textContent = celular.ligado && celular.clientes ? celular.clientes : '';
}

async function gavetaCelular() {
  const corpo = $('#gaveta-corpo');
  celular = await plexi.celularEstado();
  atualizarBotaoCelular();
  const rede = celular.rede || 'tailscale';
  const temTailscale = !!celular.enderecos?.tailscale;
  const escolherRede = (r) => async () => { await plexi.celularRede(r); if (celular.ligado) { await plexi.celularDesligar(); await ligar(); } else gavetaCelular(); };
  const ligar = async () => {
    const r = await plexi.celularLigar();
    if (r?.erro) avisoRapido(r.erro, { erro: true, ms: 6000 });
    celular = r?.erro ? celular : r;
    window.publicarCelular();
    gavetaCelular();
  };
  corpo.replaceChildren(
    el('p', 'dica', { texto: 'Acompanhe os terminais e os agentes pelo navegador do celular: veja a saída, digite e responda o Claude de qualquer lugar.' }),
    el('div', 'linha', {},
      celular.ligado
        ? el('button', 'botao contorno perigo', { texto: 'Desligar', onclick: async () => { celular = await plexi.celularDesligar(); gavetaCelular(); } })
        : el('button', 'botao primario', { texto: 'Ligar', onclick: ligar }),
      el('span', 'dica', { style: { margin: 0 }, texto: celular.ligado ? `Ligado · ${celular.clientes || 0} celular(es) conectado(s)` : 'Desligado' })),
    el('h3', '', { texto: 'Por onde o celular entra' }),
    el('div', 'chips', {},
      el('button', `chip${rede === 'tailscale' ? ' ativo' : ''}`, { texto: `Tailscale${temTailscale ? '' : ' (não achei)'}`, onclick: escolherRede('tailscale') }),
      el('button', `chip${rede === 'local' ? ' ativo' : ''}`, { texto: 'Rede de casa (Wi-Fi)', onclick: escolherRede('local') })),
    el('p', 'dica', { texto: rede === 'tailscale'
      ? 'Pelo Tailscale funciona de qualquer lugar e a conexão já vai cifrada. O celular precisa estar no mesmo Tailscale.'
      : 'Só funciona com o celular no mesmo Wi-Fi, e a conexão não é cifrada. Prefira o Tailscale fora de casa.' }),
    ...(celular.ligado ? [
      el('h3', '', { texto: 'Abra no celular' }),
      el('div', 'qr', {}, el('img', '', { src: celular.qr, alt: 'QR code para abrir o Plexi no celular' })),
      el('p', 'dica', { texto: 'Aponte a câmera para o QR code. O link já leva a chave secreta e o celular fica lembrado.' }),
      el('div', 'linha', {},
        el('code', 'url-celular', { texto: celular.urlCurta }),
        el('button', 'botao contorno', { texto: 'Copiar link', onclick: () => { plexi.copiar(celular.url); avisoRapido('Link copiado (com a chave)'); } })),
      el('h3', '', { texto: `Conectados agora (${(celular.aparelhos || []).length})` }),
      ...((celular.aparelhos || []).length ? celular.aparelhos.map((a) => el('div', 'cartao', {},
        el('div', 'titulo', {}, a.aparelho, el('span', 'etiqueta', { texto: a.ip })),
        el('div', 'sub', { texto: `desde ${new Date(a.desde).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` }),
        el('div', 'acoes', {}, el('button', 'botao contorno perigo', { texto: 'Desconectar', onclick: async () => { await plexi.celularDesconectar(a.id); setTimeout(gavetaCelular, 300); } })),
      )) : [el('p', 'dica', { texto: 'Nenhum celular conectado.' })]),
    ] : []),
    el('h3', '', { texto: 'Segurança' }),
    el('label', 'alternar', { style: { margin: '6px 0' } },
      el('input', '', { type: 'checkbox', checked: !!celular.somenteLeitura, onchange: async (e) => { celular = await plexi.celularOpcoes({ somenteLeitura: e.target.checked }); window.publicarCelular(); gavetaCelular(); } }),
      'Só olhar: o celular vê os terminais mas não digita'),
    el('div', 'controle', {}, el('label', '', { texto: 'Desligar sozinho' }),
      el('select', '', { onchange: async (e) => { celular = await plexi.celularOpcoes({ desligarSemUsoMin: Number(e.target.value) }); gavetaCelular(); } },
        ...[[15, 'após 15 min sem uso'], [60, 'após 1 hora sem uso'], [240, 'após 4 horas sem uso'], [0, 'nunca']].map(([v, r]) => el('option', '', { value: v, texto: r, selected: (celular.desligarSemUsoMin ?? 60) === v }))),
      el('span')),
    el('p', 'dica', { texto: 'Quem tiver o link consegue ver (e, sem o "só olhar", digitar) nos seus terminais. Você recebe um aviso a cada celular que conecta. Se o link vazar, gere uma chave nova: todos desconectam.' }),
    el('button', 'botao contorno', { texto: 'Gerar chave nova', onclick: async () => { celular = await plexi.celularNovoToken(); avisoRapido('Chave nova. Escaneie o QR de novo.'); gavetaCelular(); } }),
  );
}
extras.gavetas.celular = { titulo: 'Ver no celular', desenhar: gavetaCelular };
extras.acoes.celular = () => abrirGaveta('celular');
extras.rotulos.celular = 'Ver no celular';
extras.aoIniciar.push(async () => { celular = await plexi.celularEstado(); atualizarBotaoCelular(); });
