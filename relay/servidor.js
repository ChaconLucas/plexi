// Plexi Relay: liga o celular ao Mac quando eles não estão na mesma rede.
// Cada um entra com a própria conta do GitHub; o relay só junta aparelhos da MESMA conta
// e repassa mensagens cifradas de ponta a ponta (ele não consegue ler nada).
//
//   PORT=8787 node relay/servidor.js
//   RELAY_DEV=1 aceita "dev:<id>" no lugar do token do GitHub (só para testes locais).
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORTA = Number(process.env.PORT) || 8787;
const DEV = process.env.RELAY_DEV === '1';
const MAX_MSG = 256 * 1024;
const MAX_CONEXOES_POR_CONTA = 20;
const MAX_MSGS_POR_MINUTO = 6000;

const salas = new Map(); // conta -> Map(chave -> { ws, papel, nome })
const cacheGithub = new Map(); // sha256(token) -> { conta, login, ate }

async function quemE(token) {
  if (typeof token !== 'string' || token.length > 400) return null;
  if (DEV && token.startsWith('dev:')) return { conta: `dev-${token.slice(4, 40)}`, login: token.slice(4, 40) };
  const chave = crypto.createHash('sha256').update(token).digest('hex');
  const c = cacheGithub.get(chave);
  if (c && c.ate > Date.now()) return c;
  try {
    const r = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'plexi-relay', Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const u = await r.json();
    const v = { conta: `gh-${u.id}`, login: u.login, ate: Date.now() + 10 * 60 * 1000 };
    cacheGithub.set(chave, v);
    return v;
  } catch { return null; }
}

const presenca = (conta) => [...(salas.get(conta) || new Map()).entries()].map(([chave, c]) => ({ chave, papel: c.papel, nome: c.nome }));
function avisarPresenca(conta) {
  const sala = salas.get(conta);
  if (!sala) return;
  const lista = presenca(conta);
  for (const c of sala.values()) mandar(c.ws, { tipo: 'presenca', aparelhos: lista });
}
const mandar = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };

const servidor = http.createServer((req, res) => {
  if (req.url === '/saude') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server: servidor, path: '/ws', maxPayload: MAX_MSG });

wss.on('connection', (ws) => {
  let eu = null; // { conta, chave }
  let contador = 0;
  let janela = Date.now();
  const expira = setTimeout(() => { if (!eu) ws.close(4001, 'sem login'); }, 10000);
  const vivo = setInterval(() => { if (ws.readyState === 1) ws.ping(); }, 25000);

  ws.on('message', async (bruto, binario) => {
    if (binario) return ws.close(4002, 'só texto');
    if (Date.now() - janela > 60000) { janela = Date.now(); contador = 0; }
    if (++contador > MAX_MSGS_POR_MINUTO) return ws.close(4029, 'devagar');
    let m;
    try { m = JSON.parse(bruto); } catch { return; }

    if (!eu) {
      if (m.tipo !== 'entrar') return ws.close(4001, 'sem login');
      const quem = await quemE(m.token);
      if (!quem) return ws.close(4003, 'login inválido');
      if (typeof m.chave !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(m.chave)) return ws.close(4004, 'chave inválida');
      const sala = salas.get(quem.conta) || new Map();
      if (sala.size >= MAX_CONEXOES_POR_CONTA && !sala.has(m.chave)) return ws.close(4005, 'aparelhos demais');
      sala.get(m.chave)?.ws.close(4006, 'entrou de novo');
      sala.set(m.chave, { ws, papel: m.papel === 'mac' ? 'mac' : 'celular', nome: String(m.nome || '').slice(0, 60) });
      salas.set(quem.conta, sala);
      eu = { conta: quem.conta, chave: m.chave };
      clearTimeout(expira);
      mandar(ws, { tipo: 'entrou', login: quem.login });
      return avisarPresenca(quem.conta);
    }

    if (m.tipo === 'para' && typeof m.destino === 'string' && typeof m.dados === 'string') {
      const alvo = salas.get(eu.conta)?.get(m.destino); // só dentro da mesma conta
      if (alvo) mandar(alvo.ws, { tipo: 'de', origem: eu.chave, dados: m.dados });
      else mandar(ws, { tipo: 'sumiu', chave: m.destino });
    }
  });

  ws.on('close', () => {
    clearTimeout(expira);
    clearInterval(vivo);
    if (!eu) return;
    const sala = salas.get(eu.conta);
    if (sala?.get(eu.chave)?.ws === ws) sala.delete(eu.chave);
    if (sala && !sala.size) salas.delete(eu.conta);
    avisarPresenca(eu.conta);
  });
  ws.on('error', () => {});
});

servidor.listen(PORTA, () => console.log(`Plexi Relay na porta ${PORTA}${DEV ? ' (modo de teste)' : ''}`));
