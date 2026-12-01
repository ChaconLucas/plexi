import { Stack, router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ligarRelay } from '../lib/conexao';
import { cor } from '../lib/tema';

export default function Layout() {
  useEffect(() => { ligarRelay(); }, []);
  // Tocou na notificação: abre o Mac e o painel do agente.
  useEffect(() => {
    const abrir = (r) => {
      const d = r?.notification?.request?.content?.data || {};
      if (typeof d.mac === 'string' && typeof d.painel === 'string') {
        router.push({ pathname: '/mac/[id]', params: { id: d.mac } });
        setTimeout(() => router.push({ pathname: '/terminal', params: { mac: d.mac, painel: d.painel } }), 1200);
      }
    };
    Notifications.getLastNotificationResponseAsync().then(abrir).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, []);
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: cor.fundo }, headerTintColor: cor.texto, headerShadowVisible: false,
        contentStyle: { backgroundColor: cor.fundo }, headerTitleStyle: { fontWeight: '600' }, headerBackButtonDisplayMode: 'minimal',
      }}>
        <Stack.Screen name="index" options={{ title: 'Plexi' }} />
        <Stack.Screen name="parear" options={{ title: 'Parear com um Mac' }} />
        <Stack.Screen name="mac/[id]" options={{ title: '' }} />
        <Stack.Screen name="terminal" options={{ title: '' }} />
        <Stack.Screen name="conta" options={{ title: 'Conta' }} />
        <Stack.Screen name="ajustes" options={{ title: 'Ajustes' }} />
      </Stack>
    </>
  );
}
