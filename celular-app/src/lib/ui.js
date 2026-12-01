import { Pressable, Text, View, StyleSheet } from 'react-native';
import { cor, raio } from './tema';

export function Botao({ titulo, onPress, tipo = 'contorno', desabilitado, estilo }) {
  return (
    <Pressable onPress={onPress} disabled={desabilitado} style={({ pressed }) => [e.botao, tipo === 'primario' && e.primario, tipo === 'perigo' && e.perigo, pressed && { opacity: 0.75 }, desabilitado && { opacity: 0.4 }, estilo]}>
      <Text style={[e.botaoTexto, tipo === 'primario' && { color: '#fff' }, tipo === 'perigo' && { color: cor.perigo }]}>{titulo}</Text>
    </Pressable>
  );
}
export const Cartao = ({ children, estilo, onPress }) => (onPress
  ? <Pressable onPress={onPress} style={({ pressed }) => [e.cartao, pressed && { opacity: 0.8 }, estilo]}>{children}</Pressable>
  : <View style={[e.cartao, estilo]}>{children}</View>);
export const Titulo = ({ children }) => <Text style={e.titulo}>{children}</Text>;
export const Dica = ({ children, estilo }) => <Text style={[e.dica, estilo]}>{children}</Text>;
export const Secao = ({ children }) => <Text style={e.secao}>{children}</Text>;

export const e = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  rolagem: { padding: 16, paddingBottom: 40 },
  botao: { minHeight: 46, paddingHorizontal: 16, borderRadius: 11, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.superficie, alignItems: 'center', justifyContent: 'center' },
  primario: { backgroundColor: cor.destaque, borderColor: 'transparent' },
  perigo: { backgroundColor: 'transparent', borderColor: 'rgba(248,113,113,0.35)' },
  botaoTexto: { color: cor.texto, fontSize: 16, fontWeight: '600' },
  cartao: { backgroundColor: cor.superficie, borderColor: cor.borda, borderWidth: 1, borderRadius: raio, padding: 14, marginBottom: 10 },
  titulo: { color: cor.texto, fontSize: 28, fontWeight: '700', letterSpacing: -0.5, marginBottom: 6 },
  dica: { color: cor.suave, fontSize: 14, lineHeight: 20 },
  secao: { color: cor.suave, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 22, marginBottom: 8 },
  texto: { color: cor.texto, fontSize: 16 },
  campo: { minHeight: 46, borderRadius: 11, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.superficie, color: cor.texto, paddingHorizontal: 12, fontSize: 16 },
});
