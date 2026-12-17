import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { storage } from '@/storage';
import { STORAGE_KEYS } from '@/constants';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const notificationService = {
  async requestPermissions() {
    if (Platform.OS === 'android') {
      const { status } = await Notifications.requestPermissionsAsync();
      return status === 'granted';
    }
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  },
  async getStatus() {
    const status = await Notifications.getPermissionsAsync();
    return status.status;
  },
  async scheduleLocal(options: {
    title: string;
    body: string;
    data?: any;
    trigger?: Notifications.NotificationTriggerInput;
    sound?: boolean;
  }) {
    return Notifications.scheduleNotificationAsync({
      content: {
        title: options.title,
        body: options.body,
        data: options.data ?? {},
        sound: options.sound ?? true,
      },
      trigger: options.trigger as Notifications.NotificationTriggerInput,
    });
  },
  async cancelAll() {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },
  async cancelById(id: string) {
    await Notifications.cancelScheduledNotificationAsync(id);
  },
  async setBadgeCount(count: number) {
    await Notifications.setBadgeCountAsync(count);
  },
};

export const reminderNotification = {
  async schedule(reminder: { id: string; title: string; message: string; trigger: Notifications.NotificationTriggerInput }) {
    return notificationService.scheduleLocal({
      title: reminder.title,
      body: reminder.message,
      data: { type: 'reminder', reminderId: reminder.id },
      trigger: reminder.trigger,
      sound: true,
    });
  },
};

export const deviceToken = {
  async getPushToken() {
    try {
      const token = (await Notifications.getExpoPushTokenAsync()).data;
      await storage.setObject(STORAGE_KEYS.PUSH_TOKEN, { token, platform: Platform.OS });
      return token;
    } catch {
      return null;
    }
  },
};

export default notificationService;
