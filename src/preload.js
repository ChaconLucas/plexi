const { contextBridge, ipcRenderer } = require('electron');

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
});
