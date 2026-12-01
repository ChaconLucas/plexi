import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import { configuracao, salvarConfiguracao, macsSalvos, esquecerMac, identidade, contaSalva } from '../lib/armazem';
import { ligarRelay, desligarRelay } from '../lib/conexao';
import { Botao, Cartao, Dica, Secao, e } from '../lib/ui';
import { cor } from '../lib/tema';

export default function Ajustes() {
  const [c, setC] = useState(null);
  const [macs, setMacs] = useState([]);
  const [eu, setEu] = useState(null);
  const [conta, setConta] = useState(null);
  useFocusEffect(useCallback(() => { configuracao().then(setC); macsSalvos().then(setMacs); identidade().then(setEu); contaSalva().then(setConta); }, []));
  const mudar = async (parcial) => { const n = await salvarConfiguracao(parcial); setC(n); if ('relay' in parcial) { desligarRelay(); ligarRelay(); } };
  if (!c) return <View style={e.tela} />;

  return (
    <ScrollView style={e.tela} contentContainerStyle={e.rolagem} keyboardShouldPersistTaps="handled">
      <Secao>Conta</Secao>
      <Cartao onPress={() => router.push('/conta')}>
        <Text style={e.texto}>{conta ? `GitHub: ${conta.login}` : 'Entrar com o GitHub'}</Text>
      </Cartao>
      <Secao>Notificações</Secao>
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[e.texto, { flex: 1 }]}>Avisar quando um agente termina ou pede você</Text>
          <Switch value={c.notificacoes} onValueChange={(v) => mudar({ notificacoes: v })} trackColor={{ true: cor.destaque }} />
        </View>
      </Cartao>
      <Secao>Terminal</Secao>
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={e.texto}>Tamanho da letra</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Botao titulo="−" onPress={() => mudar({ fonte: Math.max(8, c.fonte - 1) })} estilo={{ minHeight: 38, paddingHorizontal: 14 }} />
            <Text style={[e.texto, { minWidth: 26, textAlign: 'center' }]}>{c.fonte}</Text>
            <Botao titulo="+" onPress={() => mudar({ fonte: Math.min(20, c.fonte + 1) })} estilo={{ minHeight: 38, paddingHorizontal: 14 }} />
          </View>
        </View>
      </Cartao>
      <Secao>Macs pareados</Secao>
      {macs.length ? macs.map((m) => (
        <Cartao key={m.chave}>
          <Text style={[e.texto, { fontWeight: '600' }]}>{m.nome}</Text>
          <Dica>{m.host ? `rede ${m.host}` : 'pela conta'}</Dica>
          <Botao tipo="perigo" titulo="Esquecer este Mac" estilo={{ marginTop: 10 }} onPress={async () => setMacs(await esquecerMac(m.chave))} />
        </Cartao>
      )) : <Dica>Nenhum.</Dica>}
      <Secao>Servidor da conta (avançado)</Secao>
      <Text style={[e.dica, { marginBottom: 6 }]}>Relay</Text>
      <TextInput style={e.campo} defaultValue={c.relay} placeholder="wss://seu-relay.exemplo.com/ws" placeholderTextColor={cor.suave} autoCapitalize="none" autoCorrect={false} onEndEditing={(ev) => mudar({ relay: ev.nativeEvent.text.trim() })} />
      <Text style={[e.dica, { marginVertical: 6 }]}>GitHub Client ID</Text>
      <TextInput style={e.campo} defaultValue={c.githubClientId} placeholder="Client ID do OAuth App" placeholderTextColor={cor.suave} autoCapitalize="none" autoCorrect={false} onEndEditing={(ev) => mudar({ githubClientId: ev.nativeEvent.text.trim() })} />
      <Secao>Este aparelho</Secao>
      <Dica>Impressão digital: {eu?.pub?.slice(0, 16)}…</Dica>
      <Dica>Plexi {Constants.expoConfig?.version}</Dica>
    </ScrollView>
  );
}
