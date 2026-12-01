// Plexi: uma sessão de celular (página web, app direto ou app pela conta). Abre terminais e repassa a saída.
function criarSessao({ mandar, TMUX, tmuxArgs, pty, ambiente, idsConhecidos, somenteLeitura, aoPush, aoUso }) {
  const terminais = new Map(); // id -> pty
  const idValido = (id) => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);

  function receber(m) {
    if (!m || typeof m !== 'object') return;
    aoUso?.();
    if (m.tipo === 'abrir' && idValido(m.id) && idsConhecidos().has(m.id)) {
      terminais.get(m.id)?.kill();
      const flags = [...(somenteLeitura ? ['read-only'] : []), ...(m.ajustar && !somenteLeitura ? [] : ['ignore-size'])];
      const args = [...tmuxArgs, 'attach-session', ...(flags.length ? ['-f', flags.join(',')] : []), '-t', `=${m.id}`];
      const p = pty.spawn(TMUX, args, { name: 'xterm-256color', cols: Math.max(20, Math.min(400, m.cols || 80)), rows: Math.max(5, Math.min(200, m.rows || 30)), env: ambiente() });
      terminais.set(m.id, p);
      // Junta a saída em blocos (menos mensagens, menos bateria no celular).
      let fila = '';
      let agendado = null;
      p.onData((d) => {
        fila += d;
        if (!agendado) agendado = setTimeout(() => { agendado = null; const x = fila; fila = ''; mandar({ tipo: 'dados', id: m.id, d: x }); }, 16);
      });
      p.onExit(() => { if (terminais.get(m.id) === p) { terminais.delete(m.id); mandar({ tipo: 'saiu', id: m.id }); } });
    } else if (m.tipo === 'escrever') {
      if (!somenteLeitura && typeof m.d === 'string' && m.d.length <= 64 * 1024) terminais.get(m.id)?.write(m.d);
    } else if (m.tipo === 'tamanho') {
      try { terminais.get(m.id)?.resize(Math.max(20, Math.min(400, m.cols)), Math.max(5, Math.min(200, m.rows))); } catch {}
    } else if (m.tipo === 'fechar') {
      const p = terminais.get(m.id); terminais.delete(m.id); try { p?.kill(); } catch {}
    } else if (m.tipo === 'push') {
      aoPush?.(m.token);
    }
  }

  function fechar() {
    for (const p of terminais.values()) { try { p.kill(); } catch {} }
    terminais.clear();
  }

  return { receber, fechar };
}

module.exports = { criarSessao };
