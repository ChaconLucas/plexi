// Conexão cifrada com um Mac: direta (Tailscale/Wi-Fi) ou pelo relay da conta do GitHub.
import { Canal, selar, codigoDeConfirmacao } from './cripto';
import { identidade, contaSalva, configuracao, salvarMac } from './armazem';
import * as Device from 'expo-device';

const nomeDoAparelho = () => Device.deviceName || Device.modelName || 'Celular';

// ---------- relay (uma conexão só, compartilhada) ----------
const relay = { ws: null, estado: 'desligado', presenca: [], ouvintes: new Set(), rotas: new Map(), login: '' };
const avisarRelay = () => relay.ouvintes.forEach((f) => f({ estado: relay.estado, presenca: relay.presenca, login: relay.login }));
export function ouvirRelay(f) { relay.ouvintes.add(f); f({ estado: relay.estado, presenca: relay.presenca, login: relay.login }); return () => relay.ouvintes.delete(f); }

let religar = null;
export async function ligarRelay() {
  const conta = await contaSalva();
  const { relay: url } = await configuracao();
  if (!conta?.token || !url) { relay.estado = 'desligado'; avisarRelay(); return; }
  if (relay.ws && relay.ws.readyState <= 1) return;
  const eu = await identidade();
  relay.estado = 'conectando'; avisarRelay();
  const ws = new WebSocket(url);
  relay.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify({ tipo: 'entrar', token: conta.token, chave: eu.pub, papel: 'celular', nome: nomeDoAparelho() }));
  ws.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.tipo === 'entrou') { relay.estado = 'conectado'; relay.login = m.login; avisarRelay(); }
    else if (m.tipo === 'presenca') { relay.presenca = m.aparelhos || []; avisarRelay(); }
    else if (m.tipo === 'de') relay.rotas.get(m.origem)?.(m.dados);
  };
  ws.onclose = (e) => {
    if (relay.ws !== ws) return;
    relay.ws = null;
    relay.estado = e.code === 4003 ? 'login inválido' : 'conectando';
    relay.presenca = [];
    avisarRelay();
    if (e.code !== 4003) { clearTimeout(religar); religar = setTimeout(ligarRelay, 3000); }
  };
}
export function desligarRelay() { clearTimeout(religar); const ws = relay.ws; relay.ws = null; relay.estado = 'desligado'; relay.presenca = []; try { ws?.close(); } catch {} avisarRelay(); }

// ---------- conexão com um Mac ----------
const conexoes = new Map(); // chave do Mac -> conexão
export const conexaoDe = (chave) => conexoes.get(chave);

export function conectarMac(mac) {
  const existente = conexoes.get(mac.chave);
  if (existente && existente.status !== 'recusado' && existente.status !== 'caiu') return existente;
  const c = {
    mac, status: 'conectando', via: null, codigo: null, motivo: '', estado: { paineis: [] }, ouvintes: new Set(), terminais: new Map(),
    avisar() { this.ouvintes.forEach((f) => f(this)); },
    ouvir(f) { this.ouvintes.add(f); f(this); return () => this.ouvintes.delete(f); },
    mandar() {}, fechar() {},
  };
  conexoes.set(mac.chave, c);
  iniciar(c);
  return c;
}

async function iniciar(c) {
  const eu = await identidade();
  c.codigo = codigoDeConfirmacao(c.mac.chave, eu.pub);
  let canal = null;

  const ola = () => JSON.stringify({ tipo: 'ola', chave: eu.pub, prova: selar({ ts: Date.now(), nome: nomeDoAparelho(), ...(c.mac.token ? { token: c.mac.token } : {}) }, eu.sec, c.mac.chave) });
  const receber = async (texto) => {
    if (!canal) {
      let m;
      try { m = JSON.parse(texto); } catch { return; }
      if (m.tipo === 'aguardando') { c.status = 'aguardando'; c.avisar(); return; }
      if (m.tipo === 'recusado') { c.status = 'recusado'; c.motivo = m.motivo; c.avisar(); return; }
      canal = new Canal(eu.sec, c.mac.chave);
    }
    const m = canal.abrir(texto);
    if (!m) return;
    if (m.tipo === 'bemvindo') {
      c.status = 'conectado';
      if (c.mac.token) { delete c.mac.token; await salvarMac({ ...c.mac, nome: m.mac || c.mac.nome }); } // a chave do QR é de uso único
      c.avisar();
      c.aoConectar?.();
    } else if (m.tipo === 'estado') { c.estado = m; c.avisar(); }
    else if (m.tipo === 'dados' || m.tipo === 'saiu') c.terminais.get(m.id)?.(m);
  };

  // 1) direto pela rede, se o QR trouxe endereço
  if (c.mac.host && c.mac.porta) {
    const ok = await new Promise((resolver) => {
      const ws = new WebSocket(`${c.mac.tls ? 'wss' : 'ws'}://${c.mac.host}:${c.mac.porta}/app`);
      const tempo = setTimeout(() => { try { ws.close(); } catch {} resolver(false); }, 4000);
      ws.onopen = () => { clearTimeout(tempo); c.via = 'rede'; ws.send(ola()); resolver(true); };
      ws.onerror = () => { clearTimeout(tempo); resolver(false); };
      ws.onmessage = (e) => receber(String(e.data));
      ws.onclose = () => { if (c.via === 'rede' && c.status !== 'recusado') { c.status = 'caiu'; c.avisar(); } };
      c.mandar = (o) => { if (canal && ws.readyState === 1) ws.send(canal.fechar(o)); };
      c.fechar = () => { c.via = null; try { ws.close(); } catch {} conexoes.delete(c.mac.chave); };
    });
    if (ok) return;
  }

  // 2) pelo relay da conta
  await ligarRelay();
  const tentar = () => {
    if (relay.estado !== 'conectado') return false;
    if (!relay.presenca.some((a) => a.chave === c.mac.chave)) { c.status = 'fora do ar'; c.avisar(); return false; }
    c.via = 'conta';
    const enviar = (dados) => relay.ws?.readyState === 1 && relay.ws.send(JSON.stringify({ tipo: 'para', destino: c.mac.chave, dados }));
    relay.rotas.set(c.mac.chave, (dados) => receber(dados));
    c.mandar = (o) => { if (canal) enviar(canal.fechar(o)); };
    c.fechar = () => { relay.rotas.delete(c.mac.chave); conexoes.delete(c.mac.chave); };
    enviar(ola());
    return true;
  };
  if (tentar()) return;
  const parar = ouvirRelay(() => { if (c.via) return; if (tentar()) parar(); });
  if (!c.mac.host && relay.estado === 'desligado') { c.status = 'sem caminho'; c.motivo = 'Entre com o GitHub ou pareie pelo QR na mesma rede.'; c.avisar(); }
  else if (c.mac.host) { c.status = 'fora do ar'; c.motivo = 'O Mac não respondeu pela rede. Confira o Wi-Fi/Tailscale e se o "Celular" está ligado no Plexi.'; c.avisar(); }
}

// ---------- login do GitHub (Device Flow) ----------
export async function comecarLoginGithub() {
  const { githubClientId } = await configuracao();
  if (!githubClientId) throw new Error('Falta o GitHub Client ID (Ajustes).');
  const r = await fetch('https://github.com/login/device/code', {
    method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: githubClientId, scope: '' }),
  }).then((x) => x.json());
  if (!r.device_code) throw new Error(r.error_description || r.error || 'O GitHub não respondeu');
  return { ...r, clientId: githubClientId };
}
export async function esperarLoginGithub(fluxo, cancelado) {
  let intervalo = (fluxo.interval || 5) * 1000;
  const ate = Date.now() + fluxo.expires_in * 1000;
  while (Date.now() < ate && !cancelado()) {
    await new Promise((r) => setTimeout(r, intervalo));
    const r = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: fluxo.clientId, device_code: fluxo.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }),
    }).then((x) => x.json()).catch(() => ({ error: 'rede' }));
    if (r.access_token) {
      const u = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${r.access_token}` } }).then((x) => x.json()).catch(() => ({}));
      return { token: r.access_token, login: u.login || '' };
    }
    if (r.error === 'slow_down') intervalo += 5000;
    else if (r.error && !['authorization_pending', 'rede'].includes(r.error)) throw new Error(r.error_description || r.error);
  }
  return null;
}
