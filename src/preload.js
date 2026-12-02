const { contextBridge, ipcRenderer, webUtils } = require('electron');

const ouvir = (canal) => (fn) => {
  const h = (_e, ...args) => fn(...args);
  ipcRenderer.on(canal, h);
  return () => ipcRenderer.removeListener(canal, h);
};

contextBridge.exposeInMainWorld('plexi', {
  // terminais
  abrir: (opcoes) => ipcRenderer.invoke('pty:abrir', opcoes),
  escrever: (id, dados) => ipcRenderer.send('pty:escrever', id, dados),
  redimensionar: (id, cols, rows) => ipcRenderer.send('pty:redimensionar', id, cols, rows),
  fechar: (id, matar) => ipcRenderer.invoke('pty:fechar', id, matar),
  limpar: (id) => ipcRenderer.invoke('tmux:limpar', id),
  info: () => ipcRenderer.invoke('tmux:info'),
  sessoes: () => ipcRenderer.invoke('tmux:sessoes'),
  comandos: () => ipcRenderer.invoke('tmux:comandos'),
  aoReceber: ouvir('pty:dados'),
  aoSair: ouvir('pty:saiu'),
  // configuração
  ler: () => ipcRenderer.invoke('config:ler'),
  gravar: (nome, conteudo) => ipcRenderer.invoke('config:gravar', nome, conteudo),
  aplicarTema: (arquivo) => ipcRenderer.invoke('tema:aplicar', arquivo),
  salvarTemaComo: (nome) => ipcRenderer.invoke('tema:salvarComo', nome),
  temaPadrao: () => ipcRenderer.invoke('tema:padrao'),
  desfazerTema: () => ipcRenderer.invoke('tema:desfazer'),
  aoMudarConfig: ouvir('config:mudou'),
  aoMudarTemas: ouvir('temas:mudou'),
  // servidores
  servidores: () => ipcRenderer.invoke('servidores:listar'),
  desligarServidor: (pid) => ipcRenderer.invoke('servidores:desligar', pid),
  // IA
  pedirIA: (pedido) => ipcRenderer.invoke('ia:pedir', pedido),
  cancelarIA: () => ipcRenderer.invoke('ia:cancelar'),
  aoSaidaIA: ouvir('ia:saida'),
  aoFimIA: ouvir('ia:fim'),
  // sistema
  vibrancia: (ligada, material) => ipcRenderer.send('janela:vibrancia', ligada, material),
  escolherFundo: () => ipcRenderer.invoke('fundo:escolher'),
  listarFundos: () => ipcRenderer.invoke('fundo:lista'),
  copiar: (texto) => ipcRenderer.send('sistema:copiar', texto),
  abrirLink: (url) => ipcRenderer.send('sistema:abrirLink', url),
  abrirArquivo: (nome) => ipcRenderer.send('sistema:abrirArquivo', nome),
  notificar: (titulo, corpo) => ipcRenderer.send('sistema:notificar', titulo, corpo),
  contador: (n) => ipcRenderer.send('sistema:contador', n),
  aoAcao: ouvir('acao'),
  aoAviso: ouvir('aviso'),
  aoFocoJanela: ouvir('janela:foco'),
  // git, busca, IDE
  git: (pastas) => ipcRenderer.invoke('git:info', pastas),
  gitRaiz: (pasta) => ipcRenderer.invoke('git:raiz', pasta),
  capturar: (ids) => ipcRenderer.invoke('tmux:capturar', ids),
  procurar: (id, termo) => ipcRenderer.invoke('tmux:procurar', id, termo),
  listarPasta: (pasta) => ipcRenderer.invoke('arquivo:listar', pasta),
  lerArquivo: (caminho) => ipcRenderer.invoke('arquivo:ler', caminho),
  gravarArquivo: (caminho, texto) => ipcRenderer.invoke('arquivo:gravar', caminho, texto),
  existeArquivo: (caminho) => ipcRenderer.invoke('arquivo:existe', caminho),
  abrirNoVSCode: (caminho, linha) => ipcRenderer.send('sistema:abrirNoVSCode', caminho, linha),
  caminhoDoArquivo: (arquivo) => { try { return webUtils.getPathForFile(arquivo); } catch { return ''; } },
  // sistema
  abrirComOMac: (ligar) => ipcRenderer.invoke('sistema:abrirComOMac', ligar),
  shells: () => ipcRenderer.invoke('sistema:shells'),
  versaoNova: () => ipcRenderer.invoke('sistema:versaoNova'),
  // celular
  celularLigar: () => ipcRenderer.invoke('celular:ligar'),
  celularDesligar: () => ipcRenderer.invoke('celular:desligar'),
  celularEstado: () => ipcRenderer.invoke('celular:estado'),
  celularRede: (rede) => ipcRenderer.invoke('celular:rede', rede),
  celularNovoToken: () => ipcRenderer.invoke('celular:novoToken'),
  celularPublicar: (snap) => ipcRenderer.send('celular:estado', snap),
  celularDesconectar: (id) => ipcRenderer.invoke('celular:desconectar', id),
  celularOpcoes: (opcoes) => ipcRenderer.invoke('celular:opcoes', opcoes),
  aoConectarCelular: ouvir('celular:conectou'),
  aoAlertaCelular: ouvir('celular:alerta'),
  // app do celular e conta
  aparelhosListar: () => ipcRenderer.invoke('aparelhos:listar'),
  aparelhosRemover: (chave) => ipcRenderer.invoke('aparelhos:remover', chave),
  aparelhosResponder: (chave, sim) => ipcRenderer.invoke('aparelhos:responder', chave, sim),
  aparelhosParear: () => ipcRenderer.invoke('aparelhos:parear'),
  aoPedidoAparelho: ouvir('aparelhos:pedido'),
  aoAparelhosMudou: ouvir('aparelhos:mudou'),
  contaEstado: () => ipcRenderer.invoke('conta:estado'),
  contaEntrar: () => ipcRenderer.invoke('conta:entrar'),
  contaSair: () => ipcRenderer.invoke('conta:sair'),
  contaConfigurar: (opcoes) => ipcRenderer.invoke('conta:configurar', opcoes),
  aoContaMudou: ouvir('conta:mudou'),
  aoClientesCelular: ouvir('celular:clientes'),
});
