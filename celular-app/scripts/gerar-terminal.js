// Gera src/lib/terminal-html.js: uma página com o xterm.js embutido, que o app abre numa WebView.
const fs = require('fs');
const path = require('path');
const nm = (p) => fs.readFileSync(require.resolve(p), 'utf8');
const xterm = nm('@xterm/xterm/lib/xterm.js');
const fit = nm('@xterm/addon-fit/lib/addon-fit.js');
const css = nm('@xterm/xterm/css/xterm.css');
const ponte = `
(function () {
  var post = function (m) { window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
  var term = new Terminal({ fontSize: 12, fontFamily: 'Menlo, monospace', scrollback: 3000, cursorBlink: false, allowProposedApi: true, theme: { background: '#0F1012', foreground: '#D7D8DC' } });
  var fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(document.getElementById('t'));
  var ajustar = true;
  var medir = function () { if (!ajustar) return; try { fit.fit(); } catch (e) {} post({ tipo: 'tamanho', cols: term.cols, rows: term.rows }); };
  term.onData(function (d) { post({ tipo: 'entrada', d: d }); });
  new ResizeObserver(function () { clearTimeout(window.__t); window.__t = setTimeout(medir, 80); }).observe(document.getElementById('t'));
  var receber = function (e) {
    var m; try { m = JSON.parse(e.data); } catch (x) { return; }
    if (m.tipo === 'dados') term.write(m.d);
    else if (m.tipo === 'reset') term.reset();
    else if (m.tipo === 'tema' && m.tema) { term.options.theme = m.tema; document.body.style.background = m.tema.background || '#0F1012'; }
    else if (m.tipo === 'fonte') { term.options.fontSize = m.tamanho; medir(); }
    else if (m.tipo === 'modo') { ajustar = !!m.ajustar; if (!ajustar && m.cols) { term.resize(m.cols, m.rows); post({ tipo: 'tamanho', cols: m.cols, rows: m.rows }); } else medir(); }
    else if (m.tipo === 'focar') term.focus();
  };
  window.addEventListener('message', receber);
  document.addEventListener('message', receber);
  setTimeout(function () { medir(); post({ tipo: 'pronto' }); }, 50);
})();`;
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>${css}
html,body{margin:0;height:100%;background:#0F1012;overflow:hidden}#t{position:absolute;inset:4px 2px 0 6px}.xterm .xterm-viewport{background:transparent!important}</style>
</head><body><div id="t"></div><script>${xterm}</script><script>${fit}</script><script>${ponte}</script></body></html>`;
const destino = path.join(__dirname, '..', 'src', 'lib', 'terminal-html.js');
fs.writeFileSync(destino, `// Gerado por scripts/gerar-terminal.js. Não edite.\nexport default ${JSON.stringify(html)};\n`);
console.log(`terminal-html.js: ${(html.length / 1024).toFixed(0)} KB`);
