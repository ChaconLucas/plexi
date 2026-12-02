import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View, Pressable } from 'react-native';
import { router, useFocusEffect, Stack } from 'expo-router';
import { macsSalvos, contaSalva, salvarMac } from '../lib/armazem';
import { ouvirRelay } from '../lib/conexao';
import { versaoNova } from '../lib/versao';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { Botao, Cartao, Dica, Secao, e } from '../lib/ui';
import { cor } from '../lib/tema';

export default function Inicio() {
  const [macs, setMacs] = useState([]);
  const [conta, setConta] = useState(null);
  const [relay, setRelay] = useState({ estado: 'desligado', presenca: [] });
  useFocusEffect(useCallback(() => { macsSalvos().then(setMacs); contaSalva().then(setConta); }, []));
  useEffect(() => ouvirRelay(setRelay), []);
  const [nova, setNova] = useState(null);
  useEffect(() => { versaoNova().then(setNova); }, []);

  // Macs online pela conta que ainda não estão salvos aparecem também.
  const online = new Set(relay.presenca.filter((a) => a.papel === 'mac').map((a) => a.chave));
  const daConta = relay.presenca.filter((a) => a.papel === 'mac' && !macs.some((m) => m.chave === a.chave));
  const abrir = async (mac) => { await salvarMac(mac); router.push({ pathname: '/mac/[id]', params: { id: mac.chave } }); };

  return (
    <View style={e.tela}>
      <Stack.Screen options={{ headerRight: () => <Pressable onPress={() => router.push('/ajustes')} hitSlop={12}><Text style={{ color: cor.destaque, fontSize: 16 }}>Ajustes</Text></Pressable> }} />
      <ScrollView contentContainerStyle={e.rolagem}>
        {nova ? (
          <Cartao onPress={() => Linking.openURL(nova.url)} estilo={{ borderColor: 'rgba(91,141,239,0.5)' }}>
            <Text style={[e.texto, { fontWeight: '600' }]}>Plexi {nova.versao} disponível</Text>
            <Dica>{Platform.OS === 'android' ? 'Toque para baixar o APK novo.' : 'Toque para ver as novidades.'}</Dica>
          </Cartao>
        ) : null}
        {!macs.length && !daConta.length ? (
          <>
            <Text style={[e.titulo, { marginTop: 8 }]}>Seus terminais no bolso</Text>
            <Dica>Acompanhe os agentes, veja a saída e digite nos terminais do Plexi do seu Mac. Tudo cifrado de ponta a ponta.</Dica>
          </>
        ) : null}
        <Secao>Seus Macs</Secao>
        {[...macs, ...daConta.map((a) => ({ chave: a.chave, nome: a.nome, daConta: true }))].map((m) => (
          <Cartao key={m.chave} onPress={() => abrir(m.daConta ? { chave: m.chave, nome: m.nome } : m)}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: online.has(m.chave) ? cor.sucesso : cor.suave }} />
              <Text style={[e.texto, { fontWeight: '600', flex: 1 }]} numberOfLines={1}>{m.nome || 'Mac'}</Text>
              <Text style={{ color: cor.suave, fontSize: 13 }}>{online.has(m.chave) ? 'pela conta' : m.host ? 'pela rede' : ''}</Text>
            </View>
          </Cartao>
        ))}
        {!macs.length && !daConta.length ? <Dica>Nenhum Mac ainda.</Dica> : null}
        <View style={{ gap: 10, marginTop: 18 }}>
          <Botao tipo="primario" titulo="Parear com um Mac (QR)" onPress={() => router.push('/parear')} />
          {!conta ? <Botao titulo="Entrar com o GitHub" onPress={() => router.push('/conta')} /> : null}
        </View>
        {conta ? <Dica estilo={{ marginTop: 14 }}>GitHub: {conta.login} · relay {relay.estado}</Dica> : null}
      </ScrollView>
    </View>
  );
}
