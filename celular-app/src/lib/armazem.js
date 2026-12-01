// Guarda chaves, Macs pareados e a conta no cofre do aparelho (Keychain / Keystore).
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { novoPar } from './cripto';

const OPCOES = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const ler = async (k, padrao) => { try { const v = await SecureStore.getItemAsync(k, OPCOES); return v ? JSON.parse(v) : padrao; } catch { return padrao; } };
const gravar = (k, v) => SecureStore.setItemAsync(k, JSON.stringify(v), OPCOES);
const apagar = (k) => SecureStore.deleteItemAsync(k, OPCOES);

export async function identidade() {
  let id = await ler('plexi.identidade', null);
  if (!id?.pub) { id = novoPar(); await gravar('plexi.identidade', id); }
  return id;
}

export const macsSalvos = () => ler('plexi.macs', []);
export async function salvarMac(mac) {
  const lista = (await macsSalvos()).filter((m) => m.chave !== mac.chave);
  lista.unshift(mac);
  await gravar('plexi.macs', lista);
  return lista;
}
export async function esquecerMac(chave) {
  const lista = (await macsSalvos()).filter((m) => m.chave !== chave);
  await gravar('plexi.macs', lista);
  return lista;
}

export const contaSalva = () => ler('plexi.conta', null);
export const salvarConta = (c) => (c ? gravar('plexi.conta', c) : apagar('plexi.conta'));

const extra = Constants.expoConfig?.extra || {};
export async function configuracao() {
  const c = await ler('plexi.config', {});
  return { relay: c.relay || extra.relay || '', githubClientId: c.githubClientId || extra.githubClientId || '', notificacoes: c.notificacoes !== false, fonte: c.fonte || 12 };
}
export async function salvarConfiguracao(parcial) {
  const atual = await ler('plexi.config', {});
  await gravar('plexi.config', { ...atual, ...parcial });
  return configuracao();
}
