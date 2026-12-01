// Visual neutro do Plexi (o mesmo "Padrão" do Mac).
export const cor = {
  fundo: '#141517', superficie: '#1B1C1F', superficieForte: '#202125', borda: 'rgba(255,255,255,0.08)',
  texto: '#E6E6E9', suave: '#8B8D94', destaque: '#5B8DEF', alerta: '#FBBF24', sucesso: '#4ADE80', perigo: '#F87171', terminal: '#0F1012',
};
export const raio = 12;
export const ROTULO_AGENTE = { trabalhando: 'trabalhando', pede: 'pede você', pronto: 'terminou', esperando: 'esperando' };
export const corDoEstado = (e) => ({ trabalhando: cor.destaque, pede: cor.alerta, pronto: cor.sucesso }[e] || cor.suave);
export const quanto = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); if (s < 60) return `${s}s`; const m = Math.floor(s / 60); return m < 60 ? `${m}min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
