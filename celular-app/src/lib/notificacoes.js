// Notificações: o Mac manda pelo serviço de push do Expo quando um agente termina ou pede você.
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

// Devolve o token de push, ou null se não der (sem permissão, sem projeto do Expo, sem internet).
export async function tokenDePush() {
  try {
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('agentes', { name: 'Agentes', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 120, 80, 120] });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch { return null; }
}
