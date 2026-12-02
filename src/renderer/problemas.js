'use strict';
// Plexi: acha erros e avisos (tsc, eslint, Next, Node e afins) no texto de um terminal.
// Função pura: roda na janela (global) e nos testes (require).
(function (raiz) {
  const EXT = 'tsx?|jsx?|mjs|cjs|mts|cts|json|css|scss|less|html|vue|svelte|py|go|rs|rb|java|kt|swift|php|sh|ya?ml|sql|prisma|graphql|dart|c|cpp|h|cs|lua|md';
  const RE_TSC = new RegExp(`^(\\S.*?\\.(?:${EXT}))\\((\\d+),(\\d+)\\):\\s*(error|warning)\\s*(TS\\d+)?:?\\s*(.*)$`);
  const RE_TSC2 = new RegExp(`^(\\S.*?\\.(?:${EXT})):(\\d+):(\\d+)\\s+-\\s+(error|warning)\\s*(TS\\d+)?:?\\s*(.*)$`);
  const RE_ESLINT_ARQ = new RegExp(`^(\\/\\S.*\\.(?:${EXT}))$`);
  const RE_ESLINT_LINHA = /^\s+(\d+):(\d+)\s+(error|warning)\s+(.+?)(?:\s{2,}(\S+))?$/;
  const RE_GERAL = new RegExp(`((?:\\/|\\.\\.?\\/|[\\w@-]+\\/)[\\w@.+\\-\\/\\[\\]]*\\.(?:${EXT})):(\\d+)(?::(\\d+))?`);
  const RE_PROMPT = /^\S+@\S+ .*[%$#] |^[❯›➜λ] |^\$ /;
  const RE_RUIM = /\b(error|erro|failed|falhou|exception|cannot|não foi possível|unexpected|undefined is not|is not defined|warning|warn)\b|✖|×|⨯/i;

  function resolverCaminho(caminho, pasta) {
    if (caminho.startsWith('/')) return caminho;
    return (pasta || '').replace(/\/+$/, '') + '/' + caminho.replace(/^\.\//, '');
  }

  function analisarProblemas(texto, pasta) {
    const linhas = String(texto).split('\n');
    const achados = [];
    let arquivoEslint = null;
    for (let i = 0; i < linhas.length; i++) {
      const l = linhas[i].replace(/\s+$/, '');
      if (RE_PROMPT.test(l)) continue; // linha do prompt (o comando digitado), não é saída
      let m;
      if ((m = l.match(RE_TSC) || l.match(RE_TSC2))) {
        achados.push({ arquivo: resolverCaminho(m[1], pasta), linha: +m[2], coluna: +m[3], nivel: m[4], msg: `${m[5] ? m[5] + ': ' : ''}${m[6]}`, origem: 'tsc' });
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
        achados.push({ arquivo: resolverCaminho(m[1], pasta), linha: +m[2], coluna: +m[3] || 1, nivel: /warn/i.test(contexto) && !/error|erro/i.test(contexto) ? 'warning' : 'error', msg: msgLinha.slice(0, 300), origem: 'terminal' });
      }
    }
    return achados;
  }

  const api = { EXT, analisarProblemas, resolverCaminho };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(raiz, api);
})(typeof window !== 'undefined' ? window : globalThis);
