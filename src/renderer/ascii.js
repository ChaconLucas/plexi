'use strict';
// Plexi: tudo que é ASCII. Letreiro (fonte de blocos), animações de entrada e fundos animados.

window.ASCII = (() => {
  // ---------- fonte de blocos (5 linhas) ----------
  const F = {
    A: [' ### ', '#   #', '#####', '#   #', '#   #'], B: ['#### ', '#   #', '#### ', '#   #', '#### '],
    C: [' ####', '#    ', '#    ', '#    ', ' ####'], D: ['#### ', '#   #', '#   #', '#   #', '#### '],
    E: ['#####', '#    ', '#### ', '#    ', '#####'], F: ['#####', '#    ', '#### ', '#    ', '#    '],
    G: [' ####', '#    ', '#  ##', '#   #', ' ####'], H: ['#   #', '#   #', '#####', '#   #', '#   #'],
    I: ['###', ' # ', ' # ', ' # ', '###'], J: ['  ###', '    #', '    #', '#   #', ' ### '],
    K: ['#   #', '#  # ', '###  ', '#  # ', '#   #'], L: ['#    ', '#    ', '#    ', '#    ', '#####'],
    M: ['#   #', '## ##', '# # #', '#   #', '#   #'], N: ['#   #', '##  #', '# # #', '#  ##', '#   #'],
    O: [' ### ', '#   #', '#   #', '#   #', ' ### '], P: ['#### ', '#   #', '#### ', '#    ', '#    '],
    Q: [' ### ', '#   #', '# # #', '#  # ', ' ## #'], R: ['#### ', '#   #', '#### ', '#  # ', '#   #'],
    S: [' ####', '#    ', ' ### ', '    #', '#### '], T: ['#####', '  #  ', '  #  ', '  #  ', '  #  '],
    U: ['#   #', '#   #', '#   #', '#   #', ' ### '], V: ['#   #', '#   #', '#   #', ' # # ', '  #  '],
    W: ['#   #', '#   #', '# # #', '## ##', '#   #'], X: ['#   #', ' # # ', '  #  ', ' # # ', '#   #'],
    Y: ['#   #', ' # # ', '  #  ', '  #  ', '  #  '], Z: ['#####', '   # ', '  #  ', ' #   ', '#####'],
    0: [' ### ', '#  ##', '# # #', '##  #', ' ### '], 1: [' # ', '## ', ' # ', ' # ', '###'],
    2: [' ### ', '#   #', '  ## ', ' #   ', '#####'], 3: ['#### ', '    #', ' ### ', '    #', '#### '],
    4: ['#   #', '#   #', '#####', '    #', '    #'], 5: ['#####', '#    ', '#### ', '    #', '#### '],
    6: [' ### ', '#    ', '#### ', '#   #', ' ### '], 7: ['#####', '    #', '   # ', '  #  ', '  #  '],
    8: [' ### ', '#   #', ' ### ', '#   #', ' ### '], 9: [' ### ', '#   #', ' ####', '    #', ' ### '],
    ' ': ['  ', '  ', '  ', '  ', '  '], '-': ['   ', '   ', '###', '   ', '   '], '.': [' ', ' ', ' ', ' ', '#'],
    '!': ['#', '#', '#', ' ', '#'], '?': ['### ', '   #', ' ## ', '    ', ' #  '], ':': [' ', '#', ' ', '#', ' '],
    '/': ['    #', '   # ', '  #  ', ' #   ', '#    '], '_': ['    ', '    ', '    ', '    ', '####'],
    '+': ['   ', ' # ', '###', ' # ', '   '], '<': ['  #', ' # ', '#  ', ' # ', '  #'], '>': ['#  ', ' # ', '  #', ' # ', '#  '],
    '*': ['     ', '# # #', ' ### ', '# # #', '     '], '#': [' # # ', '#####', ' # # ', '#####', ' # # '],
    '@': [' ### ', '# ###', '# # #', '# ###', ' ### '], '&': [' ##  ', '#  # ', ' ## #', '#  # ', ' ## #'],
  };

  const ESTILOS = {
    bloco: { nome: 'Bloco', cheio: '█' },
    sombra: { nome: 'Sombra', cheio: '█', sombra: '░' },
    compacto: { nome: 'Compacto', meio: true },
    blocoClaro: { nome: 'Vazado', cheio: '▒' },
    hash: { nome: 'Hash', cheio: '#' },
    pontos: { nome: 'Pontos', cheio: '●' },
    estrelas: { nome: 'Estrelas', cheio: '*' },
    sombreado: { nome: 'Sombreado', cheio: '▓', sombra: '▒' },
  };

  const semAcento = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');

  function letreiro(texto, estilo = 'bloco') {
    const e = ESTILOS[estilo] || ESTILOS.bloco;
    const chars = [...semAcento(String(texto)).toUpperCase().slice(0, 24)];
    // monta a grade 0/1
    let grade = Array.from({ length: 5 }, () => '');
    chars.forEach((c, i) => {
      const g = F[c] || F[' '];
      for (let r = 0; r < 5; r++) grade[r] += g[r] + (i < chars.length - 1 ? ' ' : '');
    });
    if (e.sombra) {
      grade = grade.map((l) => l + ' ');
      grade.push(' '.repeat(grade[0].length));
      return grade.map((linha, r) => [...linha].map((ch, c) => {
        if (ch === '#') return e.cheio;
        const cima = r > 0 && grade[r - 1][c - 1] === '#';
        return cima ? e.sombra : ' ';
      }).join(''));
    }
    if (e.meio) {
      grade.push(' '.repeat(grade[0].length));
      const saida = [];
      for (let r = 0; r < grade.length; r += 2) {
        saida.push([...grade[r]].map((a, c) => {
          const b = grade[r + 1]?.[c] === '#';
          return a === '#' && b ? '█' : a === '#' ? '▀' : b ? '▄' : ' ';
        }).join(''));
      }
      return saida;
    }
    return grade.map((l) => l.replace(/#/g, e.cheio));
  }

  // ---------- animações de entrada ----------
  const RUIDO = '!<>-_\\/[]{}=+*^?#%&$@01';
  const KANA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789';
  const sortear = (s) => s[(Math.random() * s.length) | 0];
  const ENTRADAS = { nenhuma: 'Nenhuma', decodificar: 'Decodificar', digitando: 'Digitando', matrix: 'Matrix', boot: 'Boot', brilho: 'Brilho', explosao: 'Explosão' };

  function entrada(alvo, { modo = 'decodificar', linhas = [], sub = '', duracaoMs = 1400, grande = false, aoTerminar } = {}) {
    if (!modo || modo === 'nenhuma' || !linhas.length) return aoTerminar?.();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) modo = 'brilho';
    const caixa = document.createElement('div');
    caixa.className = `entrada-ascii modo-${modo}${grande ? ' grande' : ''}`;
    const pre = document.createElement('pre');
    pre.className = 'letreiro';
    const legenda = document.createElement('div');
    legenda.className = 'legenda';
    caixa.append(pre, legenda);
    alvo.append(caixa);

    const largura = Math.max(...linhas.map((l) => l.length));
    const alvoTexto = linhas.map((l) => l.padEnd(largura));
    // cabe na largura: ajusta o tamanho da letra
    const ajustar = () => {
      const w = alvo.clientWidth * (grande ? 0.8 : 0.86);
      const h = alvo.clientHeight * (grande ? 0.4 : 0.5);
      const porLargura = w / (largura * 0.62);
      const porAltura = h / (linhas.length * 1.05);
      pre.style.fontSize = `${Math.max(4, Math.min(grande ? 34 : 16, porLargura, porAltura))}px`;
    };
    ajustar();

    const inicio = performance.now();
    const sementes = alvoTexto.map((l) => [...l].map(() => Math.random()));
    const colunas = Array.from({ length: largura }, () => Math.random() * 0.55);
    const boot = [
      `PLEXI BIOS v0.2 · ${new Date().toLocaleDateString('pt-BR')}`,
      'verificando memória ......... ok',
      'subindo tmux ................ ok',
      'carregando tema ............. ok',
      'abrindo terminal ............ ok',
    ];
    let quadro;
    const passo = (agora) => {
      const t = Math.min(1, (agora - inicio) / duracaoMs);
      let texto = '';
      if (modo === 'decodificar') {
        texto = alvoTexto.map((l, r) => [...l].map((ch, c) => {
          if (ch === ' ') return ' ';
          const limite = (c / largura) * 0.7 + sementes[r][c] * 0.3;
          return t * 1.15 > limite ? ch : sortear(RUIDO);
        }).join('')).join('\n');
      } else if (modo === 'digitando') {
        const total = alvoTexto.reduce((s, l) => s + l.length, 0);
        let resta = Math.floor(t * 1.1 * total);
        texto = alvoTexto.map((l) => { const parte = l.slice(0, Math.max(0, resta)); resta -= l.length; return parte + (resta < 0 && resta > -l.length ? '▌' : ''); }).join('\n');
      } else if (modo === 'matrix') {
        texto = alvoTexto.map((l, r) => [...l].map((ch, c) => {
          const assenta = colunas[c] + (r / linhas.length) * 0.35;
          if (t >= assenta) return ch;
          const cabeca = (t / assenta) * linhas.length;
          return Math.abs(cabeca - r) < 2.2 ? sortear(KANA) : ' ';
        }).join('')).join('\n');
      } else if (modo === 'boot') {
        const fase = Math.min(1, t / 0.5);
        const n = Math.floor(fase * boot.length);
        if (t < 0.5) texto = boot.slice(0, n + 1).map((l, i) => (i === n ? l.slice(0, Math.floor((fase * boot.length - n) * l.length)) + '▌' : l)).join('\n');
        else {
          const vis = Math.floor(((t - 0.5) / 0.4) * alvoTexto.length);
          texto = alvoTexto.map((l, i) => (i <= vis ? (Math.random() < 0.04 ? l.replace(/\S/g, () => sortear('▓▒░')) : l) : '')).join('\n');
        }
      } else if (modo === 'explosao') {
        const e = 1 - Math.pow(1 - Math.min(1, t * 1.2), 3);
        texto = alvoTexto.map((l, r) => [...l].map((ch, c) => (ch !== ' ' && sementes[r][c] < e ? ch : ch !== ' ' && sementes[r][c] < e + 0.15 ? sortear('·∙•*+') : ' ')).join('')).join('\n');
      } else {
        texto = alvoTexto.join('\n');
      }
      pre.textContent = texto;
      if (t < 1) quadro = requestAnimationFrame(passo);
      else {
        pre.textContent = alvoTexto.join('\n');
        legenda.textContent = sub;
        legenda.classList.add('visivel');
        setTimeout(sair, grande ? 700 : 900);
      }
    };
    const sair = () => {
      cancelAnimationFrame(quadro);
      caixa.classList.add('saindo');
      setTimeout(() => { caixa.remove(); aoTerminar?.(); }, 420);
    };
    caixa.addEventListener('mousedown', sair);
    quadro = requestAnimationFrame(passo);
    return sair;
  }

  // ---------- fundos animados (canvas) ----------
  const FUNDOS = {
    nenhum: 'Nenhum', estrelas: 'Estrelas', matrix: 'Matrix', ondas: 'Ondas', chuva: 'Chuva', neve: 'Neve',
    pontos: 'Pontos (mouse)', fogo: 'Fogo', vida: 'Jogo da vida', constelacao: 'Constelação',
  };

  class Fundo {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.modo = 'nenhum';
      this.mouse = { x: -1e4, y: -1e4 };
      window.addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
      window.addEventListener('resize', () => this.medir());
      // Sem foco, o fundo anda bem devagar (gasta quase nada).
      window.addEventListener('blur', () => { this.semFoco = true; });
      window.addEventListener('focus', () => { this.semFoco = false; });
      document.addEventListener('visibilitychange', () => this.loop());
      this.medir();
    }
    configurar({ modo = 'nenhum', velocidade = 1, tamanho = 14, cor1 = '#C084FC', cor2 = '#F472B6', caracteres = '' } = {}) {
      const mudou = modo !== this.modo || tamanho !== this.tamanho;
      Object.assign(this, { modo, velocidade: Math.max(0.1, velocidade), tamanho: Math.max(8, tamanho), cor1, cor2, caracteres });
      if (mudou) { this.medir(); this.iniciar(); }
      this.loop();
    }
    medir() {
      const dpr = window.devicePixelRatio || 1;
      this.w = window.innerWidth; this.h = window.innerHeight;
      this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.cw = (this.tamanho || 14) * 0.62; this.ch = (this.tamanho || 14) * 1.15;
      this.cols = Math.ceil(this.w / this.cw); this.rows = Math.ceil(this.h / this.ch);
      if (this.modo) this.iniciar();
    }
    iniciar() {
      const { cols, rows } = this;
      const n = (k) => Array.from({ length: k });
      this.t = 0;
      if (this.modo === 'estrelas') this.p = n(260).map(() => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }));
      if (this.modo === 'matrix') { this.gotas = n(cols).map(() => Math.random() * -rows); this.grade = n(cols * rows).map(() => sortear(this.caracteres || KANA)); this.rastro = n(cols).map(() => 8 + Math.random() * 18); }
      if (this.modo === 'chuva') this.p = n(180).map(() => ({ x: Math.random() * this.w, y: Math.random() * this.h, v: 0.6 + Math.random() }));
      if (this.modo === 'neve') this.p = n(160).map(() => ({ x: Math.random() * this.w, y: Math.random() * this.h, v: 0.3 + Math.random() * 0.7, f: Math.random() * 6 }));
      if (this.modo === 'fogo') { this.fw = Math.min(cols, 220); this.fh = Math.ceil(rows / 3); this.calor = new Float32Array(this.fw * this.fh); }
      if (this.modo === 'vida') { this.vw = Math.ceil(cols / 2); this.vh = rows; this.vida = Uint8Array.from(n(this.vw * this.vh), () => (Math.random() < 0.22 ? 1 : 0)); }
      if (this.modo === 'constelacao') this.p = n(70).map(() => ({ x: Math.random() * this.w, y: Math.random() * this.h, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3 }));
    }
    loop() {
      cancelAnimationFrame(this.quadro);
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);
      if (this.modo === 'nenhum' || document.hidden) return;
      const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const intervalo = this.modo === 'vida' ? 120 : this.modo === 'ondas' || this.modo === 'fogo' ? 50 : 33;
      let ultimo = 0;
      const tick = (agora) => {
        if (agora - ultimo >= (this.semFoco ? 250 : intervalo)) { ultimo = agora; this.desenhar(); }
        if (!parado) this.quadro = requestAnimationFrame(tick);
      };
      this.quadro = requestAnimationFrame(tick);
    }
    cor(t, a = 1) {
      // mistura cor1→cor2
      const p = (c) => { const m = String(c).match(/[\d.]+/g); if (String(c).startsWith('#')) { const h = c.slice(1, 7); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; } return m ? m.slice(0, 3).map(Number) : [255, 255, 255]; };
      this._c1 ||= {}; this._c2 ||= {};
      const a1 = this._c1[this.cor1] ||= p(this.cor1), a2 = this._c2[this.cor2] ||= p(this.cor2);
      t = Math.min(1, Math.max(0, t));
      return `rgba(${a1.map((v, i) => Math.round(v + (a2[i] - v) * t)).join(',')},${Math.min(1, Math.max(0, a))})`;
    }
    desenhar() {
      const { ctx, w, h, cw, ch, cols, rows } = this;
      const v = this.velocidade;
      this.t += 0.016 * v;
      ctx.clearRect(0, 0, w, h);
      ctx.font = `${this.tamanho}px ui-monospace, 'SF Mono', Menlo, monospace`;
      ctx.textBaseline = 'top';
      const chars = this.caracteres;
      if (this.modo === 'estrelas') {
        for (const s of this.p) {
          s.z -= 0.004 * v;
          if (s.z <= 0.02) { s.x = Math.random() * 2 - 1; s.y = Math.random() * 2 - 1; s.z = 1; }
          const x = w / 2 + (s.x / s.z) * w * 0.5, y = h / 2 + (s.y / s.z) * h * 0.5;
          if (x < 0 || x > w || y < 0 || y > h) continue;
          const perto = 1 - s.z;
          ctx.fillStyle = this.cor(s.x * 0.5 + 0.5, 0.25 + perto * 0.75);
          ctx.fillText(chars ? chars[Math.floor(perto * chars.length) % chars.length] : perto > 0.85 ? '✦' : perto > 0.6 ? '*' : perto > 0.35 ? '+' : '·', x, y);
        }
      } else if (this.modo === 'matrix') {
        for (let c = 0; c < cols; c++) {
          this.gotas[c] += 0.35 * v;
          const cab = Math.floor(this.gotas[c]);
          const L = this.rastro[c];
          for (let k = 0; k < L; k++) {
            const r = cab - k;
            if (r < 0 || r >= rows) continue;
            if (Math.random() < 0.02) this.grade[c * rows + r] = sortear(chars || KANA);
            ctx.fillStyle = k === 0 ? 'rgba(255,255,255,0.95)' : this.cor(c / cols, (1 - k / L) * 0.9);
            ctx.fillText(this.grade[c * rows + r], c * cw, r * ch);
          }
          if (cab - L > rows) { this.gotas[c] = Math.random() * -20; this.rastro[c] = 8 + Math.random() * 18; }
        }
      } else if (this.modo === 'ondas') {
        const rampa = chars || ' .:-=+*#%@';
        const t = this.t * 2;
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            const x = c / cols, y = r / rows;
            const val = (Math.sin(x * 9 + t) + Math.sin(y * 7 - t * 1.3) + Math.sin((x + y) * 6 + t * 0.7)) / 3;
            const i = Math.floor(((val + 1) / 2) * (rampa.length - 1));
            if (i < 2) continue;
            ctx.fillStyle = this.cor((val + 1) / 2, 0.15 + (i / rampa.length) * 0.75);
            ctx.fillText(rampa[i], c * cw, r * ch);
          }
        }
      } else if (this.modo === 'chuva') {
        for (const p of this.p) {
          p.y += 9 * p.v * v; p.x -= 2.2 * p.v * v;
          if (p.y > h) { p.y = -20; p.x = Math.random() * (w + 200); }
          ctx.fillStyle = this.cor(p.v - 0.6, 0.25 + p.v * 0.4);
          ctx.fillText(chars ? chars[0] : '/', p.x, p.y);
        }
      } else if (this.modo === 'neve') {
        for (const p of this.p) {
          p.y += 1.3 * p.v * v; p.f += 0.02 * v; p.x += Math.sin(p.f) * 0.6;
          if (p.y > h) { p.y = -10; p.x = Math.random() * w; }
          ctx.fillStyle = this.cor(p.v, 0.3 + p.v * 0.6);
          ctx.fillText(chars ? chars[Math.floor(p.v * chars.length) % chars.length] : p.v > 0.8 ? '❄' : p.v > 0.5 ? '*' : '·', p.x, p.y);
        }
      } else if (this.modo === 'pontos') {
        const passo = 2;
        const rampa = chars || '·+*#@';
        for (let r = 0; r < rows; r += passo) {
          for (let c = 0; c < cols; c += passo * 2) {
            const x = c * cw, y = r * ch;
            const d = Math.hypot(x - this.mouse.x, y - this.mouse.y);
            const perto = Math.max(0, 1 - d / 220);
            const pulso = (Math.sin(this.t * 2 + c * 0.15 + r * 0.2) + 1) / 2;
            const i = Math.min(rampa.length - 1, Math.floor(perto * rampa.length));
            ctx.fillStyle = this.cor(perto || pulso * 0.3, 0.18 + perto * 0.8 + pulso * 0.1);
            ctx.fillText(rampa[i], x + Math.sin(this.t + r) * perto * 6, y);
          }
        }
      } else if (this.modo === 'fogo') {
        const { fw, fh, calor } = this;
        for (let c = 0; c < fw; c++) calor[(fh - 1) * fw + c] = Math.random() < 0.6 ? 1 : 0.4;
        for (let r = 0; r < fh - 1; r++) {
          for (let c = 0; c < fw; c++) {
            const s = (calor[(r + 1) * fw + c] + calor[(r + 1) * fw + Math.max(0, c - 1)] + calor[(r + 1) * fw + Math.min(fw - 1, c + 1)] + (calor[Math.min(fh - 1, r + 2) * fw + c] || 0)) / 4.05;
            calor[r * fw + c] = Math.max(0, s - Math.random() * 0.045 * v);
          }
        }
        const rampa = chars || ' .:-=+*#%@';
        const base = h - fh * ch;
        const escala = w / (fw * cw);
        for (let r = 0; r < fh; r++) {
          for (let c = 0; c < fw; c++) {
            const q = calor[r * fw + c];
            if (q < 0.08) continue;
            ctx.fillStyle = this.cor(1 - q, Math.min(1, q * 1.3));
            ctx.fillText(rampa[Math.min(rampa.length - 1, Math.floor(q * rampa.length))], c * cw * escala, base + r * ch);
          }
        }
      } else if (this.modo === 'vida') {
        const { vw, vh, vida } = this;
        const nova = new Uint8Array(vw * vh);
        let vivos = 0;
        for (let r = 0; r < vh; r++) {
          for (let c = 0; c < vw; c++) {
            let n = 0;
            for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) n += vida[((r + dr + vh) % vh) * vw + ((c + dc + vw) % vw)];
            const vivo = vida[r * vw + c];
            nova[r * vw + c] = n === 3 || (vivo && n === 2) ? 1 : 0;
            if (nova[r * vw + c]) {
              vivos++;
              ctx.fillStyle = this.cor(c / vw, vivo ? 0.75 : 0.4);
              ctx.fillText(chars ? chars[0] : '■', c * cw * 2, r * ch);
            }
          }
        }
        this.vida = vivos < vw * vh * 0.03 ? Uint8Array.from(nova, () => (Math.random() < 0.2 ? 1 : 0)) : nova;
      } else if (this.modo === 'constelacao') {
        ctx.lineWidth = 0.6;
        for (const p of this.p) {
          p.x += p.vx * v; p.y += p.vy * v;
          if (p.x < 0 || p.x > w) p.vx *= -1;
          if (p.y < 0 || p.y > h) p.vy *= -1;
        }
        for (let i = 0; i < this.p.length; i++) {
          const a = this.p[i];
          for (let j = i + 1; j < this.p.length; j++) {
            const b = this.p[j];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d < 170) { ctx.strokeStyle = this.cor(a.x / w, (1 - d / 170) * 0.35); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
          }
          const dm = Math.hypot(a.x - this.mouse.x, a.y - this.mouse.y);
          ctx.fillStyle = this.cor(a.y / h, dm < 150 ? 1 : 0.7);
          ctx.fillText(chars ? chars[0] : dm < 150 ? '✦' : '+', a.x - 4, a.y - 8);
        }
      }
    }
  }

  return { letreiro, entrada, Fundo, ESTILOS, ENTRADAS, FUNDOS };
})();
