import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { salvarMac } from '../lib/armazem';
import { decodeBase64, encodeUTF8 } from 'tweetnacl-util';
import { Botao, Dica, e } from '../lib/ui';
import { cor } from '../lib/tema';

// Lê o link plexi://parear?d=... (do QR do Mac ou aberto direto pela câmera do celular).
function lerLink(texto) {
  try {
    const d = String(texto).match(/[?&]d=([A-Za-z0-9_-]+)/)?.[1];
    if (!d) return null;
    const b64 = d.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(encodeUTF8(decodeBase64(b64 + '='.repeat((4 - (b64.length % 4)) % 4))));
    if (json.v !== 1 || !/^[A-Za-z0-9+/]{43}=$/.test(json.chave)) return null;
    return { chave: json.chave, nome: json.mac || 'Mac', token: json.token, host: json.host, porta: json.porta, rede: json.rede, tls: !!json.tls, relay: json.relay, login: json.login };
  } catch { return null; }
}

export default function Parear() {
  const params = useLocalSearchParams();
  const [permissao, pedirPermissao] = useCameraPermissions();
  const [erro, setErro] = useState('');
  const lido = useRef(false);

  const usar = async (texto) => {
    if (lido.current) return;
    const mac = lerLink(texto);
    if (!mac) { setErro('Esse QR não é do Plexi.'); return; }
    lido.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await salvarMac(mac);
    router.replace({ pathname: '/mac/[id]', params: { id: mac.chave } });
  };
  useEffect(() => { if (params.d) usar(`plexi://parear?d=${params.d}`); }, [params.d]);

  if (!permissao) return <View style={e.tela} />;
  if (!permissao.granted) {
    return (
      <View style={[e.tela, { padding: 20, gap: 14, justifyContent: 'center' }]}>
        <Text style={e.titulo}>Câmera</Text>
        <Dica>O Plexi usa a câmera só para ler o QR code que aparece no Mac (Plexi → Celular → Parear um celular).</Dica>
        <Botao tipo="primario" titulo="Permitir a câmera" onPress={pedirPermissao} />
      </View>
    );
  }
  return (
    <View style={e.tela}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => usar(data)} />
      <View style={s.mira} pointerEvents="none" />
      <View style={s.rodape}>
        <Text style={s.texto}>No Mac: Plexi → ícone do celular → "Parear um celular"</Text>
        {erro ? <Text style={[s.texto, { color: cor.perigo }]}>{erro}</Text> : null}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  mira: { position: 'absolute', alignSelf: 'center', top: '22%', width: 240, height: 240, borderRadius: 24, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' },
  rodape: { position: 'absolute', left: 16, right: 16, bottom: 40, padding: 14, borderRadius: 14, backgroundColor: 'rgba(20,21,23,0.88)', gap: 6 },
  texto: { color: '#fff', fontSize: 15, textAlign: 'center' },
});
