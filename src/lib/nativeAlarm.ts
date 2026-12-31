import { Capacitor, registerPlugin } from '@capacitor/core';
import type { WakeUpAlarm, WakeUpAlarmSound, WakeUpAlarmState } from '../types/levelup';

export interface NativeAlarmPermissionsStatus {
  supported: boolean;
  canScheduleExactAlarms: boolean;
  notificationsGranted: boolean;
  cameraGranted: boolean;
  fullScreenIntentGranted: boolean;
}

export interface NativeAlarmTriggerPayload {
  alarmId: string;
  triggeredAtMs: number;
  source: 'intent' | 'service' | 'event';
}

export interface NativeRingtoneItem {
  id: string;
  title: string;
  uri: string;
}

interface LevelUpAlarmPluginInterface {
  upsertAlarm(options: { alarmJson: string }): Promise<{ scheduled: boolean; nextTriggerAtMs: number }>;
  deleteAlarm(options: { alarmId: string }): Promise<{ deleted: boolean }>;
  syncAllAlarms(options: { alarmsJson: string }): Promise<{ syncedCount: number }>;
  getActiveTrigger(): Promise<{ active: boolean; alarmId?: string; triggeredAtMs?: number; state?: string }>;
  setAlarmState(options: { alarmId: string; state: WakeUpAlarmState }): Promise<{ ok: boolean }>;
  stopRinging(options: { alarmId: string; reason: string }): Promise<{ stopped: boolean }>;
  previewSound(options: { sound: WakeUpAlarmSound; soundUri?: string; volumePct: number }): Promise<{ playing: boolean }>;
  stopPreview(): Promise<{ stopped: boolean }>;
  checkAlarmPermissions(): Promise<NativeAlarmPermissionsStatus>;
  openExactAlarmSettings(): Promise<{ opened: boolean }>;
  getAvailableAlarmSounds(): Promise<{ sounds: NativeRingtoneItem[] }>;
  addListener(
    eventName: 'wakeUpTriggered',
    listenerFunc: (payload: NativeAlarmTriggerPayload) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const LevelUpAlarmNative = registerPlugin<LevelUpAlarmPluginInterface>('LevelUpAlarm');

export function isNativeAlarmAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpAlarm')
    );
  } catch {
    return false;
  }
}

export async function nativeUpsertWakeUpAlarm(alarm: WakeUpAlarm): Promise<void> {
  if (!isNativeAlarmAvailable()) return;
  try {
    await LevelUpAlarmNative.upsertAlarm({ alarmJson: JSON.stringify(alarm) });
  } catch {
    // Graceful fallback to JS foreground scheduler
  }
}

export async function nativeDeleteWakeUpAlarm(alarmId: string): Promise<void> {
  if (!isNativeAlarmAvailable()) return;
  try {
    await LevelUpAlarmNative.deleteAlarm({ alarmId });
  } catch {
    // Ignore
  }
}

export async function nativeSyncAllWakeUpAlarms(alarms: WakeUpAlarm[]): Promise<void> {
  if (!isNativeAlarmAvailable()) return;
  try {
    await LevelUpAlarmNative.syncAllAlarms({ alarmsJson: JSON.stringify(alarms) });
  } catch {
    // Ignore
  }
}

export async function nativeGetActiveTrigger(): Promise<NativeAlarmTriggerPayload | null> {
  if (!isNativeAlarmAvailable()) return null;
  try {
    const res = await LevelUpAlarmNative.getActiveTrigger();
    if (res?.active && res.alarmId) {
      return {
        alarmId: res.alarmId,
        triggeredAtMs: res.triggeredAtMs || Date.now(),
        source: 'intent',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function nativeSetWakeUpAlarmState(alarmId: string, state: WakeUpAlarmState): Promise<void> {
  if (!isNativeAlarmAvailable()) return;
  try {
    await LevelUpAlarmNative.setAlarmState({ alarmId, state });
  } catch {
    // Ignore
  }
}

export async function nativeStopAlarmRinging(alarmId: string, reason: string): Promise<void> {
  if (!isNativeAlarmAvailable()) return;
  try {
    await LevelUpAlarmNative.stopRinging({ alarmId, reason });
  } catch {
    // Ignore
  }
}

export async function nativePreviewAlarmSound(
  sound: WakeUpAlarmSound,
  volumePct: number,
  soundUri?: string
): Promise<boolean> {
  if (!isNativeAlarmAvailable()) return false;
  try {
    const res = await LevelUpAlarmNative.previewSound({ sound, soundUri, volumePct });
    return Boolean(res?.playing);
  } catch {
    return false;
  }
}

export async function nativeStopPreviewSound(): Promise<void> {
  if (!isNativeAlarmAvailable()) return;
  try {
    await LevelUpAlarmNative.stopPreview();
  } catch {
    // Ignore
  }
}

export async function getNativeAlarmPermissionsStatus(): Promise<NativeAlarmPermissionsStatus> {
  if (!isNativeAlarmAvailable()) {
    return {
      supported: false,
      canScheduleExactAlarms: false,
      notificationsGranted: typeof Notification !== 'undefined' && Notification.permission === 'granted',
      cameraGranted: false,
      fullScreenIntentGranted: false,
    };
  }
  try {
    return await LevelUpAlarmNative.checkAlarmPermissions();
  } catch {
    return {
      supported: true,
      canScheduleExactAlarms: false,
      notificationsGranted: false,
      cameraGranted: false,
      fullScreenIntentGranted: false,
    };
  }
}

export async function openAndroidExactAlarmSettings(): Promise<boolean> {
  if (!isNativeAlarmAvailable()) return false;
  try {
    const res = await LevelUpAlarmNative.openExactAlarmSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function getAndroidAlarmSounds(): Promise<NativeRingtoneItem[]> {
  if (!isNativeAlarmAvailable()) return [];
  try {
    const res = await LevelUpAlarmNative.getAvailableAlarmSounds();
    return Array.isArray(res?.sounds) ? res.sounds : [];
  } catch {
    return [];
  }
}

export async function subscribeNativeWakeUpTrigger(
  listener: (payload: NativeAlarmTriggerPayload) => void
): Promise<() => void> {
  if (!isNativeAlarmAvailable()) return () => {};
  try {
    const handle = await LevelUpAlarmNative.addListener('wakeUpTriggered', listener);
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}
