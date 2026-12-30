import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { GpsPoint } from '../types/levelup';

export interface NativeLocationSnapshot {
  started?: boolean;
  error?: string;
  active: boolean;
  paused: boolean;
  runType: string;
  title: string;
  unit: 'km' | 'mi';
  autoPause: boolean;
  elapsedSec: number;
  movingSec: number;
  distanceM: number;
  elevationGainM: number;
  lastAccuracyM?: number;
  points: GpsPoint[];
}

interface LevelUpLocationNativePlugin {
  startTracking(options: {
    runType: string;
    title: string;
    unit: 'km' | 'mi';
    autoPause: boolean;
  }): Promise<NativeLocationSnapshot>;
  pauseTracking(): Promise<NativeLocationSnapshot>;
  resumeTracking(): Promise<NativeLocationSnapshot>;
  stopTracking(): Promise<NativeLocationSnapshot>;
  getSnapshot(): Promise<NativeLocationSnapshot>;
  addListener(
    eventName: 'locationTick',
    listenerFunc: (snapshot: NativeLocationSnapshot) => void
  ): Promise<PluginListenerHandle>;
}

const LevelUpLocationNative = registerPlugin<LevelUpLocationNativePlugin>('LevelUpLocation');

export function isNativeLocationTrackingAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpLocation')
    );
  } catch {
    return false;
  }
}

export async function startNativeRunTracking(options: {
  runType: string;
  title: string;
  unit: 'km' | 'mi';
  autoPause: boolean;
}): Promise<NativeLocationSnapshot | null> {
  if (!isNativeLocationTrackingAvailable()) return null;
  try {
    return await LevelUpLocationNative.startTracking(options);
  } catch {
    return null;
  }
}

export async function pauseNativeRunTracking(): Promise<NativeLocationSnapshot | null> {
  if (!isNativeLocationTrackingAvailable()) return null;
  try {
    return await LevelUpLocationNative.pauseTracking();
  } catch {
    return null;
  }
}

export async function resumeNativeRunTracking(): Promise<NativeLocationSnapshot | null> {
  if (!isNativeLocationTrackingAvailable()) return null;
  try {
    return await LevelUpLocationNative.resumeTracking();
  } catch {
    return null;
  }
}

export async function stopNativeRunTracking(): Promise<NativeLocationSnapshot | null> {
  if (!isNativeLocationTrackingAvailable()) return null;
  try {
    return await LevelUpLocationNative.stopTracking();
  } catch {
    return null;
  }
}

export async function getNativeRunSnapshot(): Promise<NativeLocationSnapshot | null> {
  if (!isNativeLocationTrackingAvailable()) return null;
  try {
    return await LevelUpLocationNative.getSnapshot();
  } catch {
    return null;
  }
}

export async function subscribeNativeRunTicks(
  cb: (snapshot: NativeLocationSnapshot) => void
): Promise<(() => void) | null> {
  if (!isNativeLocationTrackingAvailable()) return null;
  try {
    const handle = await LevelUpLocationNative.addListener('locationTick', cb);
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
}
