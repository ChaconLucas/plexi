import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { comecarLoginGithub, esperarLoginGithub, ligarRelay, desligarRelay } from '../lib/conexao';
import { contaSalva, salvarConta, configuracao } from '../lib/armazem';
import { Botao, Cartao, Dica, e } from '../lib/ui';
import { cor } from '../lib/tema';

export default function Conta() {
  const [conta, setConta] = useState(undefined);
  const [fluxo, setFluxo] = useState(null);
  const [erro, setErro] = useState('');
  const [config, setConfig] = useState({});
  const cancelado = useRef(false);
  useEffect(() => { contaSalva().then(setConta); configuracao().then(setConfig); return () => { cancelado.current = true; }; }, []);

  const entrar = async () => {
    setErro('');
    try {
      const f = await comecarLoginGithub();
      setFluxo(f);
      await Clipboard.setStringAsync(f.user_code);
      Linking.openURL(f.verification_uri);
      const r = await esperarLoginGithub(f, () => cancelado.current);
      if (!r) { setErro('O código expirou. Tente de novo.'); setFluxo(null); return; }
      await salvarConta(r);
      setConta(r); setFluxo(null);
      ligarRelay();
      router.back();
    } catch (x) { setErro(x.message); setFluxo(null); }
  };

  if (conta === undefined) return <View style={e.tela} />;
  return (
    <ScrollView style={e.tela} contentContainerStyle={e.rolagem}>
      {conta ? (
        <Cartao>
          <Text style={[e.texto, { fontWeight: '600' }]}>GitHub: {conta.login}</Text>
          <Dica estilo={{ marginTop: 6 }}>Seus Macs logados nessa mesma conta aparecem na tela inicial, de qualquer lugar.</Dica>
          <Botao tipo="perigo" titulo="Sair da conta" estilo={{ marginTop: 14 }} onPress={async () => { await salvarConta(null); desligarRelay(); setConta(null); }} />
        </Cartao>
      ) : fluxo ? (
        <Cartao>
          <Text style={e.texto}>Digite este código no GitHub (já copiei para você):</Text>
          <Text selectable style={{ color: cor.texto, fontSize: 34, fontWeight: '700', letterSpacing: 4, textAlign: 'center', marginVertical: 16 }}>{fluxo.user_code}</Text>
          <Botao tipo="primario" titulo="Abrir github.com/login/device" onPress={() => Linking.openURL(fluxo.verification_uri)} />
          <Dica estilo={{ marginTop: 12, textAlign: 'center' }}>Esperando você confirmar…</Dica>
        </Cartao>
      ) : (
        <>
          <Text style={e.titulo}>Entrar com o GitHub</Text>
          <Dica>Com a conta, o celular acha seus Macs de qualquer lugar, sem estar na mesma rede. O servidor só junta aparelhos da mesma conta e não consegue ler nada: tudo vai cifrado de ponta a ponta. Celular novo precisa da sua aprovação no Mac.</Dica>
          <Botao tipo="primario" titulo="Entrar com o GitHub" estilo={{ marginTop: 18 }} onPress={entrar} desabilitado={!config.githubClientId || !config.relay} />
          {!config.githubClientId || !config.relay ? <Dica estilo={{ marginTop: 10, color: cor.alerta }}>Falta configurar o relay e o GitHub Client ID em Ajustes.</Dica> : null}
          <Dica estilo={{ marginTop: 14 }}>Sem conta também funciona: pareie pelo QR na mesma rede (Wi-Fi ou Tailscale).</Dica>
        </>
      )}
      {erro ? <Text style={{ color: cor.perigo, marginTop: 12 }}>{erro}</Text> : null}
    </ScrollView>
  );
}
