import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { macsSalvos, configuracao } from '../../lib/armazem';
import { conectarMac } from '../../lib/conexao';
import { tokenDePush } from '../../lib/notificacoes';
import { Botao, Cartao, Dica, Secao, e } from '../../lib/ui';
import { cor, corDoEstado, ROTULO_AGENTE, quanto } from '../../lib/tema';

export default function Mac() {
  const { id } = useLocalSearchParams();
  const [c, setC] = useState(null);
  const [, tique] = useState(0);

  useEffect(() => {
    let parar = () => {};
    macsSalvos().then((lista) => {
      const mac = lista.find((m) => m.chave === id) || { chave: id, nome: 'Mac' };
      const conexao = conectarMac(mac);
      conexao.aoConectar = async () => {
        const { notificacoes } = await configuracao();
        if (!notificacoes) return;
        const token = await tokenDePush();
        if (token) conexao.mandar({ tipo: 'push', token });
      };
      parar = conexao.ouvir((x) => setC({ ...x }));
    });
    const t = setInterval(() => tique((n) => n + 1), 5000);
    return () => { parar(); clearInterval(t); };
  }, [id]);

  if (!c) return <View style={e.tela} />;
  const paineis = c.estado?.paineis || [];
  const conta = (est) => paineis.filter((p) => p.agente?.estado === est).length;
  let aba = null;

  return (
    <View style={e.tela}>
      <Stack.Screen options={{ title: c.mac.nome || 'Mac' }} />
      <ScrollView contentContainerStyle={e.rolagem}>
        {c.status !== 'conectado' ? (
          <Cartao>
            {c.status === 'aguardando' ? (
              <>
                <Text style={[e.texto, { fontWeight: '600' }]}>Aprove no Mac</Text>
                <Dica estilo={{ marginTop: 6 }}>Confira se o Mac mostra este mesmo código e toque em Permitir:</Dica>
                <Text style={{ color: cor.texto, fontSize: 40, fontWeight: '700', letterSpacing: 6, textAlign: 'center', marginVertical: 14, fontVariant: ['tabular-nums'] }}>{c.codigo?.slice(0, 3)} {c.codigo?.slice(3)}</Text>
              </>
            ) : (
              <>
                <Text style={[e.texto, { fontWeight: '600' }]}>{{ conectando: 'Conectando…', recusado: 'O Mac recusou', 'fora do ar': 'Mac fora do ar', 'sem caminho': 'Sem caminho até o Mac', caiu: 'A conexão caiu' }[c.status] || c.status}</Text>
                {c.motivo ? <Dica estilo={{ marginTop: 6 }}>{c.motivo}</Dica> : null}
                {['recusado', 'fora do ar', 'caiu', 'sem caminho'].includes(c.status) ? <Botao titulo="Tentar de novo" estilo={{ marginTop: 12 }} onPress={() => { c.fechar(); router.replace({ pathname: '/mac/[id]', params: { id } }); }} /> : null}
              </>
            )}
          </Cartao>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[['pede', 'pedem você'], ['pronto', 'terminaram'], ['trabalhando', 'trabalhando']].map(([est, r]) => (
                <View key={est} style={[e.cartao, { flex: 1, padding: 10, marginBottom: 0 }]}>
                  <Text style={{ color: conta(est) ? corDoEstado(est) : cor.texto, fontSize: 22, fontWeight: '700' }}>{conta(est)}</Text>
                  <Text style={{ color: cor.suave, fontSize: 12 }}>{r}</Text>
                </View>
              ))}
            </View>
            <Dica estilo={{ marginTop: 10 }}>{c.via === 'conta' ? 'Pela sua conta do GitHub' : 'Pela rede'} · cifrado de ponta a ponta{c.estado?.somenteLeitura ? ' · só olhar' : ''}</Dica>
            {paineis.map((p) => {
              const cabecalho = p.abaId !== aba ? <Secao key={`a${p.abaId}`}>{p.aba}</Secao> : null;
              aba = p.abaId;
              return [cabecalho, (
                <Cartao key={p.id} estilo={p.agente?.estado === 'pede' ? { borderColor: 'rgba(251,191,36,0.5)' } : null}
                  onPress={() => router.push({ pathname: '/terminal', params: { mac: id, painel: p.id } })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: p.cor || cor.destaque }} />
                    <Text style={[e.texto, { fontWeight: '600', flex: 1 }]} numberOfLines={1}>{p.nome}</Text>
                    {p.agente ? <Text style={{ color: corDoEstado(p.agente.estado), fontSize: 13 }}>{ROTULO_AGENTE[p.agente.estado]}{p.agente.estado === 'trabalhando' ? ` · ${quanto(Date.now() - p.agente.desde)}` : ''}</Text>
                      : p.comando ? <Text style={{ color: cor.suave, fontSize: 13 }}>{p.comando}</Text> : null}
                  </View>
                  <Text style={{ color: cor.suave, fontSize: 13, marginTop: 4 }} numberOfLines={1}>{[p.pasta, p.git ? `⎇ ${p.git.branch}${p.git.mudancas ? ' ●' + p.git.mudancas : ''}` : ''].filter(Boolean).join('   ')}</Text>
                  {p.agente?.mensagem ? <Text style={{ color: cor.alerta, fontSize: 13, marginTop: 6 }}>{p.agente.mensagem}</Text> : null}
                </Cartao>
              )];
            })}
            {!paineis.length ? <Dica estilo={{ marginTop: 20 }}>Nenhum painel aberto no Plexi.</Dica> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}
