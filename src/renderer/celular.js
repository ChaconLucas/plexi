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
// Publica sempre: o Mac só repassa se houver um celular conectado (página, app direto ou pela conta).
window.publicarCelular = () => {
  if (document.hidden && !celular.ligado && !conta?.entrou) return;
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
  const app = await secaoApp();
  corpo.replaceChildren(
    ...app,
    el('h3', '', { texto: 'Pelo navegador (sem app)' }),
    el('p', 'dica', { texto: 'Também dá para abrir no navegador do celular. O app usa esta mesma conexão para o modo pela rede.' }),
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
      celular.avisoHttps ? el('p', 'dica', { texto: celular.avisoHttps }) : null,
      el('div', 'linha', {},
        celular.seguro ? el('span', 'etiqueta cor', { texto: 'HTTPS' }) : null,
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
extras.gavetas.celular = { titulo: 'Celular', desenhar: gavetaCelular };
extras.acoes.celular = () => abrirGaveta('celular');
extras.rotulos.celular = 'Ver no celular';
extras.aoIniciar.push(async () => { celular = await plexi.celularEstado(); atualizarBotaoCelular(); });

// =====================================================================
// App do celular (pareamento por QR) e conta do GitHub (relay)
// =====================================================================
let conta = { entrou: false };
let pareando = null; // { qr, link, ate }
let loginGithub = null; // { codigo, endereco }

plexi.aoContaMudou((c) => { conta = c; if (c.entrou) loginGithub = null; if (gavetaAberta === 'celular') gavetaCelular(); });
plexi.aoAparelhosMudou(() => { pareando = null; if (gavetaAberta === 'celular') gavetaCelular(); });
extras.aoIniciar.push(async () => { conta = await plexi.contaEstado(); });

// Aparelho novo pela conta: o Mac pergunta, mostrando o código que aparece igual no celular.
plexi.aoPedidoAparelho((p) => {
  document.querySelector('#pedido-aparelho')?.remove();
  if (!p) return;
  const caixa = el('div', 'paleta-fundo', { id: 'pedido-aparelho' },
    el('div', 'paleta pedido-aparelho', {},
      el('h2', '', { texto: 'Novo aparelho quer entrar' }),
      el('p', '', { texto: `"${p.nome}" entrou com a sua conta do GitHub e quer ver seus terminais.` }),
      el('p', 'dica', { texto: 'Confira se o código abaixo é o mesmo que aparece no celular:' }),
      el('div', 'codigo-grande', { texto: `${p.codigo.slice(0, 3)} ${p.codigo.slice(3)}` }),
      el('div', 'linha', { style: { justifyContent: 'flex-end', marginTop: '14px' } },
        el('button', 'botao contorno', { texto: 'Recusar', onclick: () => { plexi.aparelhosResponder(p.chave, false); caixa.remove(); } }),
        el('button', 'botao primario', { texto: 'Permitir', onclick: () => { plexi.aparelhosResponder(p.chave, true); caixa.remove(); avisoRapido(`${p.nome} autorizado`); } }))));
  document.body.append(caixa);
  plexi.notificar('Plexi', `${p.nome} quer entrar. Código ${p.codigo}`);
});

async function secaoApp() {
  const lista = await plexi.aparelhosListar();
  conta = await plexi.contaEstado();
  const quando = (t) => (t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca');
  return [
    el('h3', '', { texto: 'App do celular' }),
    el('p', 'dica', { texto: 'O app do Plexi (Android e iPhone) conversa com este Mac cifrado de ponta a ponta, pela rede (Tailscale/Wi-Fi) ou pela sua conta do GitHub.' }),
    pareando
      ? el('div', '', {},
        el('div', 'qr', {}, el('img', '', { src: pareando.qr, alt: 'QR code para parear o app' })),
        el('p', 'dica', { texto: `No app, toque em "Parear com um Mac" e aponte para o QR. Vale por 10 minutos e só uma vez.` }),
        el('button', 'botao contorno', { texto: 'Cancelar', onclick: () => { pareando = null; gavetaCelular(); } }))
      : el('button', 'botao primario', { texto: 'Parear um celular', onclick: async () => {
        const r = await plexi.aparelhosParear();
        if (r.erro) return avisoRapido(r.erro, { erro: true, ms: 6000 });
        pareando = r; gavetaCelular();
      } }),
    el('h3', '', { texto: `Aparelhos autorizados (${lista.length})` }),
    ...(lista.length ? lista.map((a) => el('div', 'cartao', {},
      el('div', 'titulo', {}, a.nome, el('span', 'etiqueta', { texto: a.via === 'conta' ? 'pela conta' : 'pelo QR' }), a.temPush ? el('span', 'etiqueta', { texto: 'notificações' }) : null),
      el('div', 'sub', { texto: `autorizado ${quando(a.desde)} · visto ${quando(a.visto)}` }),
      el('div', 'acoes', {}, el('button', 'botao contorno perigo', { texto: 'Tirar acesso', onclick: async (e) => {
        if (!e.currentTarget.dataset.certeza) { e.currentTarget.dataset.certeza = '1'; e.currentTarget.textContent = 'Tirar mesmo?'; return; }
        await plexi.aparelhosRemover(a.chave); gavetaCelular();
      } })))) : [el('p', 'dica', { texto: 'Nenhum aparelho ainda.' })]),

    el('h3', '', { texto: 'Conta (para usar de qualquer lugar)' }),
    conta.entrou
      ? el('div', 'cartao', {},
        el('div', 'titulo', {}, `GitHub: ${conta.login || 'conectado'}`, el('span', `etiqueta ${conta.estado === 'conectado' ? 'cor' : ''}`, { texto: { conectado: 'online', conectando: 'conectando…', erro: 'erro', desligado: 'sem relay' }[conta.estado] || conta.estado })),
        conta.erro ? el('div', 'sub', { texto: conta.erro, style: { color: 'var(--cores-perigo)' } }) : null,
        el('div', 'sub', { texto: conta.relay ? `Relay: ${conta.relay}` : 'Falta o endereço do relay (abaixo).' }),
        el('div', 'acoes', {}, el('button', 'botao contorno', { texto: 'Sair', onclick: async () => { conta = await plexi.contaSair(); gavetaCelular(); } })))
      : loginGithub
        ? el('div', 'cartao', {},
          el('p', '', { texto: 'Abra o endereço abaixo e digite o código:' }),
          el('div', 'codigo-grande', { texto: loginGithub.codigo }),
          el('div', 'acoes', {},
            el('button', 'botao primario', { texto: 'Abrir github.com/login/device', onclick: () => plexi.abrirLink(loginGithub.endereco) }),
            el('button', 'botao contorno', { texto: 'Copiar código', onclick: () => { plexi.copiar(loginGithub.codigo); avisoRapido('Código copiado'); } })),
          el('p', 'dica', { texto: 'Esperando você confirmar no GitHub…' }))
        : el('button', 'botao primario', { texto: 'Entrar com o GitHub', onclick: async () => {
          const r = await plexi.contaEntrar();
          if (r.erro) return avisoRapido(r.erro, { erro: true, ms: 8000 });
          loginGithub = r; plexi.copiar(r.codigo); plexi.abrirLink(r.endereco); gavetaCelular();
        } }),
    el('p', 'dica', { texto: 'O relay só junta aparelhos da mesma conta do GitHub e repassa mensagens que ele não consegue ler. Aparelho novo pela conta precisa da sua aprovação aqui no Mac.' }),
    campoConta('Relay', 'relay', conta.relay, 'wss://seu-relay.exemplo.com/ws'),
    campoConta('GitHub Client ID', 'githubClientId', '', conta.clientId ? '(configurado)' : 'Client ID do OAuth App'),
  ];
}

function campoConta(rotulo, chave, valor, placeholder) {
  const i = el('input', '', { type: 'text', value: valor || '', placeholder, spellcheck: 'false' });
  i.addEventListener('keydown', (e) => e.stopPropagation());
  i.addEventListener('change', async () => { conta = await plexi.contaConfigurar({ [chave]: i.value }); avisoRapido(`${rotulo} salvo`); gavetaCelular(); });
  return el('div', 'controle', {}, el('label', '', { texto: rotulo }), i, el('span'));
}
