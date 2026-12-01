import { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { useLocalSearchParams, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import html from '../lib/terminal-html';
import { conexaoDe } from '../lib/conexao';
import { configuracao } from '../lib/armazem';
import { cor, corDoEstado, ROTULO_AGENTE } from '../lib/tema';

const TECLAS = [['Esc', '\x1b'], ['Tab', '\t'], ['^C', '\x03'], ['↑', '\x1b[A'], ['↓', '\x1b[B'], ['←', '\x1b[D'], ['→', '\x1b[C'], ['⏎', '\r'], ['1', '1'], ['2', '2'], ['3', '3'], ['⇧Tab', '\x1b[Z'], ['^R', '\x12'], ['^D', '\x04'], ['^L', '\x0c']];

export default function Terminal() {
  const { mac, painel } = useLocalSearchParams();
  const web = useRef(null);
  const [texto, setTexto] = useState('');
  const [ajustar, setAjustar] = useState(true);
  const [, setVersao] = useState(0);
  const insets = useSafeAreaInsets();
  const c = conexaoDe(mac);
  const p = c?.estado?.paineis?.find((x) => x.id === painel);
  const somenteLeitura = !!c?.estado?.somenteLeitura;
  const tamanho = useRef({ cols: 80, rows: 30 });
  const pronto = useRef(false);

  const paraWeb = (m) => web.current?.postMessage(JSON.stringify(m));
  const abrir = () => c?.mandar({ tipo: 'abrir', id: painel, ...tamanho.current, ajustar });

  useEffect(() => {
    if (!c) return;
    const sair = c.ouvir(() => setVersao((v) => v + 1));
    c.terminais.set(painel, (m) => {
      if (m.tipo === 'dados') paraWeb({ tipo: 'dados', d: m.d });
      else if (m.tipo === 'saiu') paraWeb({ tipo: 'dados', d: '\r\n\x1b[2m[terminal fechado]\x1b[0m\r\n' });
    });
    return () => { sair(); c.terminais.delete(painel); c.mandar({ tipo: 'fechar', id: painel }); };
  }, [c, painel]);

  useEffect(() => { if (pronto.current) { paraWeb({ tipo: 'reset' }); paraWeb({ tipo: 'modo', ajustar, cols: p?.cols, rows: p?.rows }); setTimeout(abrir, 120); } }, [ajustar]);

  const doWeb = async (ev) => {
    let m;
    try { m = JSON.parse(ev.nativeEvent.data); } catch { return; }
    if (m.tipo === 'pronto') {
      pronto.current = true;
      const { fonte } = await configuracao();
      paraWeb({ tipo: 'fonte', tamanho: fonte });
      if (c?.estado?.tema?.terminal) paraWeb({ tipo: 'tema', tema: c.estado.tema.terminal });
      setTimeout(abrir, 150);
    } else if (m.tipo === 'tamanho') {
      const mudou = m.cols !== tamanho.current.cols || m.rows !== tamanho.current.rows;
      tamanho.current = { cols: m.cols, rows: m.rows };
      if (mudou && pronto.current && ajustar) c?.mandar({ tipo: 'tamanho', id: painel, ...tamanho.current });
    } else if (m.tipo === 'entrada' && !somenteLeitura) c?.mandar({ tipo: 'escrever', id: painel, d: m.d });
  };

  const tecla = (seq) => { if (somenteLeitura) return; c?.mandar({ tipo: 'escrever', id: painel, d: seq }); Haptics.selectionAsync().catch(() => {}); };
  const enviar = () => {
    if (!texto || somenteLeitura) return;
    c?.mandar({ tipo: 'escrever', id: painel, d: texto });
    setTimeout(() => c?.mandar({ tipo: 'escrever', id: painel, d: '\r' }), 40);
    setTexto('');
  };

  if (!c) return <View style={s.tela}><Text style={{ color: cor.suave, padding: 20 }}>Volte e abra o Mac de novo.</Text></View>;
  return (
    <KeyboardAvoidingView style={s.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen options={{
        title: p?.nome || 'Terminal',
        headerRight: () => (
          <Pressable onPress={() => setAjustar((a) => !a)} hitSlop={10}>
            <Text style={{ color: cor.destaque, fontSize: 15 }}>{ajustar ? 'Celular' : 'Mac'}</Text>
          </Pressable>
        ),
      }} />
      {p?.agente ? (
        <View style={s.faixa}>
          <View style={[s.ponto, { backgroundColor: corDoEstado(p.agente.estado) }]} />
          <Text style={{ color: corDoEstado(p.agente.estado), fontSize: 13, fontWeight: '600' }}>{ROTULO_AGENTE[p.agente.estado]}</Text>
          {p.agente.mensagem ? <Text style={{ color: cor.suave, fontSize: 13, flex: 1 }} numberOfLines={1}>{p.agente.mensagem}</Text> : null}
        </View>
      ) : null}
      <WebView ref={web} source={{ html }} originWhitelist={['about:blank', 'about:*']} onMessage={doWeb} style={s.web}
        javaScriptEnabled scrollEnabled={!ajustar} bounces={false} setSupportMultipleWindows={false} allowsLinkPreview={false}
        onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith('about:')} keyboardDisplayRequiresUserAction={false} hideKeyboardAccessoryView />
      {somenteLeitura ? <Text style={[s.aviso, { paddingBottom: insets.bottom + 10 }]}>Modo só olhar (ligado no Mac)</Text> : (
        <View style={{ paddingBottom: insets.bottom + 6 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={s.teclas}>
            {TECLAS.map(([r, seq]) => (
              <Pressable key={r} onPress={() => tecla(seq)} style={({ pressed }) => [s.tecla, pressed && { backgroundColor: cor.superficieForte }]}>
                <Text style={s.teclaTexto}>{r}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={s.linha}>
            <TextInput value={texto} onChangeText={setTexto} onSubmitEditing={enviar} placeholder="Digite e mande" placeholderTextColor={cor.suave}
              style={s.campo} autoCapitalize="none" autoCorrect={false} spellCheck={false} returnKeyType="send" blurOnSubmit={false} />
            <Pressable onPress={enviar} style={({ pressed }) => [s.mandar, pressed && { opacity: 0.8 }]}><Text style={{ color: '#fff', fontWeight: '600', fontSize: 15 }}>Mandar</Text></Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.terminal },
  web: { flex: 1, backgroundColor: cor.terminal },
  faixa: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: cor.fundo, borderBottomWidth: 1, borderBottomColor: cor.borda },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  teclas: { gap: 6, paddingHorizontal: 10, paddingVertical: 8 },
  tecla: { minWidth: 46, height: 38, borderRadius: 9, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.superficie, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  teclaTexto: { color: cor.texto, fontSize: 14, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  linha: { flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  campo: { flex: 1, height: 46, borderRadius: 11, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.superficie, color: cor.texto, paddingHorizontal: 12, fontSize: 16 },
  mandar: { height: 46, paddingHorizontal: 16, borderRadius: 11, backgroundColor: cor.destaque, alignItems: 'center', justifyContent: 'center' },
  aviso: { color: cor.suave, textAlign: 'center', paddingTop: 10, backgroundColor: cor.fundo },
});
