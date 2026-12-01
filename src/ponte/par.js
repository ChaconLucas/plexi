// Plexi: conversa com um celular (seja direto pela rede, seja pelo relay da conta).
// Primeiro o "olá" (aberto, mas com prova cifrada); depois tudo vai cifrado pelo Canal.
function criarPar({ aparelhos, via, enviarBruto, novaSessao, nomeDoMac, aoFim }) {
  let canal = null;
  let sessao = null;
  let tratando = false;

  async function receber(texto) {
    if (typeof texto !== 'string' || texto.length > 512 * 1024) return;
    if (!canal) {
      if (tratando) return;
      let ola;
      try { ola = JSON.parse(texto); } catch { return; }
      if (ola?.tipo !== 'ola') return;
      tratando = true;
      const aviso = setTimeout(() => enviarBruto(JSON.stringify({ tipo: 'aguardando' })), 300); // aparelho novo: Mac precisa aprovar
      const r = await aparelhos.aceitarOla(ola, via);
      clearTimeout(aviso);
      tratando = false;
      if (!r.ok) { enviarBruto(JSON.stringify({ tipo: 'recusado', motivo: r.erro })); aoFim?.(); return; }
      canal = r.canal;
      const mandar = (m) => enviarBruto(canal.fechar(m));
      sessao = novaSessao({ mandar, aparelho: r.aparelho });
      mandar({ tipo: 'bemvindo', mac: nomeDoMac(), chave: aparelhos.identidade().pub });
      sessao.inicio?.();
      return;
    }
    const m = canal.abrir(texto);
    if (m) sessao.receber(m);
  }

  function fechar() { try { sessao?.fechar(); } catch {} sessao = null; canal = null; }
  return { receber, fechar, pronto: () => !!canal };
}

module.exports = { criarPar };
