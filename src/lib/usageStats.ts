import { Capacitor, registerPlugin } from '@capacitor/core';
import type {
  WellbeingAppCategory,
  WellbeingConfig,
  WellbeingDailyTotal,
  WellbeingUsageSnapshot,
} from '../types/levelup';

export interface UsagePermissionStatus {
  supported: boolean;
  platform: 'android' | 'web';
  sdkInt: number;
  granted: boolean;
  batteryUnrestricted?: boolean;
  appOpsMode: string;
  note: string;
}

export interface BackgroundMonitorStatus {
  supported: boolean;
  enabled: boolean;
  active: boolean;
  usageGranted: boolean;
  notificationsGranted: boolean;
  batteryUnrestricted: boolean;
  intervalMin: number;
  lastCheckMs: number;
  lastTodayMs: number;
  lastAlertMs: number;
  lastAlertTitle: string;
}

export interface BackgroundCheckResult extends BackgroundMonitorStatus {
  ran: boolean;
  reason: string;
  todayTotalMs: number;
  alertsSent: number;
}

export interface SettingsLaunchResult {
  opened: boolean;
  alreadyUnrestricted?: boolean;
  target: string;
  note: string;
}

interface LevelUpUsageStatsNativePlugin {
  getPermissionStatus(): Promise<Partial<UsagePermissionStatus>>;
  openUsageAccessSettings(): Promise<Partial<SettingsLaunchResult>>;
  openDigitalWellbeingSettings(): Promise<Partial<SettingsLaunchResult>>;
  openParentalControlsSettings(): Promise<Partial<SettingsLaunchResult>>;
  requestIgnoreBatteryOptimizations(): Promise<Partial<SettingsLaunchResult>>;
  configureBackgroundMonitor(options: {
    enabled: boolean;
    notificationsEnabled: boolean;
    dailyTargetMin: number;
    checkIntervalMin: number;
    eveningWindDownStart: string;
    quietHoursEnabled: boolean;
    quietStart: string;
    quietEnd: string;
    perAppGoalsMin: Record<string, number>;
    appLabels: Record<string, string>;
  }): Promise<Partial<BackgroundMonitorStatus>>;
  getBackgroundMonitorStatus(): Promise<Partial<BackgroundMonitorStatus>>;
  runBackgroundCheckNow(): Promise<Partial<BackgroundCheckResult>>;
  consumeOpenWellbeingFlag(): Promise<{ open?: boolean }>;
  getUsageSummary(options?: { days?: number }): Promise<WellbeingUsageSnapshot>;
}

const LevelUpUsageStatsNative =
  registerPlugin<LevelUpUsageStatsNativePlugin>('LevelUpUsageStats');

export function isNativeUsageStatsAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpUsageStats')
    );
  } catch {
    return false;
  }
}

export function createDefaultWellbeingConfig(): WellbeingConfig {
  return {
    trackingEnabled: false,
    backgroundMonitorEnabled: true,
    backgroundCheckIntervalMin: 15,
    aiShareUsageData: false,
    dailyTargetMin: 240,
    perAppGoalsMin: {},
    appCategories: {},
    breakReminderMin: 45,
    eveningWindDownStart: '22:00',
    dailyHistory: {},
    updatedAt: new Date().toISOString(),
  };
}

export const WELLBEING_APP_CATEGORIES: WellbeingAppCategory[] = [
  'unclassified',
  'productive',
  'educational',
  'communication',
  'entertainment',
  'social',
  'system',
];

export const WELLBEING_CATEGORY_META: Record<
  WellbeingAppCategory,
  { label: string; color: string; description: string }
> = {
  unclassified: {
    label: 'Unclassified',
    color: '#94a3b8',
    description: 'Categorise this app yourself so LEVEL UP never guesses its purpose.',
  },
  productive: {
    label: 'Productive & Work',
    color: '#10b981',
    description: 'Tools used for focus, work, planning, notes, or creation.',
  },
  educational: {
    label: 'Learning & Study',
    color: '#8b5cf6',
    description: 'Courses, documentation, reading, study, and skill building.',
  },
  communication: {
    label: 'Communication',
    color: '#38bdf8',
    description: 'Calls, messaging, email, and staying connected intentionally.',
  },
  entertainment: {
    label: 'Entertainment & Rest',
    color: '#f59e0b',
    description: 'Streaming, games, comics, music, or leisure breaks.',
  },
  social: {
    label: 'Social Media',
    color: '#f472b6',
    description: 'Social feeds and community apps you may want to pace gently.',
  },
  system: {
    label: 'System & Utilities',
    color: '#64748b',
    description: 'Launcher, settings, camera, clock, and everyday utilities.',
  },
};

export async function getUsagePermissionStatus(): Promise<UsagePermissionStatus> {
  if (!isNativeUsageStatsAvailable()) {
    return {
      supported: false,
      platform: 'web',
      sdkInt: 0,
      granted: false,
      appOpsMode: 'web_unsupported',
      note: 'Real cross-app screen-time reading is only available in the LEVEL UP Android app with Usage Access enabled.',
    };
  }
  try {
    const res = await LevelUpUsageStatsNative.getPermissionStatus();
    return {
      supported: Boolean(res.supported ?? true),
      platform: res.platform === 'android' ? 'android' : 'web',
      sdkInt: typeof res.sdkInt === 'number' ? res.sdkInt : 0,
      granted: Boolean(res.granted),
      batteryUnrestricted: typeof res.batteryUnrestricted === 'boolean' ? res.batteryUnrestricted : undefined,
      appOpsMode: typeof res.appOpsMode === 'string' ? res.appOpsMode : 'unknown',
      note:
        typeof res.note === 'string' && res.note
          ? res.note
          : res.granted
          ? 'Usage Access is granted.'
          : 'Usage Access is not granted.',
    };
  } catch (err) {
    return {
      supported: false,
      platform: 'android',
      sdkInt: 0,
      granted: false,
      appOpsMode: 'plugin_error',
      note: err instanceof Error ? err.message : 'Unable to check Usage Access status.',
    };
  }
}

export async function openUsageAccessSettings(): Promise<SettingsLaunchResult> {
  if (!isNativeUsageStatsAvailable()) {
    return {
      opened: false,
      target: 'web_unsupported',
      note: 'Android Usage Access settings are only available on an Android device.',
    };
  }
  try {
    const res = await LevelUpUsageStatsNative.openUsageAccessSettings();
    return {
      opened: Boolean(res.opened),
      target: res.target || 'usage_access',
      note: res.note || (res.opened ? 'Opened Android Usage Access settings.' : 'Could not open settings.'),
    };
  } catch {
    return {
      opened: false,
      target: 'error',
      note: 'Could not open Usage Access settings on this device.',
    };
  }
}

export async function openDigitalWellbeingSettings(): Promise<SettingsLaunchResult> {
  if (!isNativeUsageStatsAvailable()) {
    return {
      opened: false,
      target: 'web_unsupported',
      note: 'Device Digital Wellbeing controls are only available inside the Android app.',
    };
  }
  try {
    const res = await LevelUpUsageStatsNative.openDigitalWellbeingSettings();
    return {
      opened: Boolean(res.opened),
      target: res.target || 'digital_wellbeing',
      note: res.note || 'Attempted to open Digital Wellbeing.',
    };
  } catch {
    return {
      opened: false,
      target: 'error',
      note: 'Could not open Digital Wellbeing settings on this device.',
    };
  }
}

export async function openParentalControlsSettings(): Promise<SettingsLaunchResult> {
  if (!isNativeUsageStatsAvailable()) {
    return {
      opened: false,
      target: 'web_unsupported',
      note: 'Android OS parental controls (Google Family Link) can only be launched on an Android device.',
    };
  }
  try {
    const res = await LevelUpUsageStatsNative.openParentalControlsSettings();
    return {
      opened: Boolean(res.opened),
      target: res.target || 'parental_controls',
      note: res.note || 'Attempted to open Android parental controls.',
    };
  } catch {
    return {
      opened: false,
      target: 'error',
      note: 'Could not open OS parental controls settings on this device.',
    };
  }
}

export async function requestUnrestrictedBattery(): Promise<SettingsLaunchResult> {
  if (!isNativeUsageStatsAvailable()) {
    return {
      opened: false,
      target: 'web_unsupported',
      note: 'Unrestricted battery settings are only available in the Android app.',
    };
  }
  try {
    const res = await LevelUpUsageStatsNative.requestIgnoreBatteryOptimizations();
    return {
      opened: Boolean(res.opened),
      alreadyUnrestricted: Boolean(res.alreadyUnrestricted),
      target: res.target || 'request_dialog',
      note: res.note || 'Opened battery optimization settings.',
    };
  } catch {
    return {
      opened: false,
      target: 'error',
      note: 'Could not open Android battery optimization settings.',
    };
  }
}

function normalizeBgStatus(raw: Partial<BackgroundMonitorStatus> | undefined): BackgroundMonitorStatus {
  return {
    supported: Boolean(raw?.supported),
    enabled: Boolean(raw?.enabled),
    active: Boolean(raw?.active),
    usageGranted: Boolean(raw?.usageGranted),
    notificationsGranted: Boolean(raw?.notificationsGranted),
    batteryUnrestricted: Boolean(raw?.batteryUnrestricted),
    intervalMin: typeof raw?.intervalMin === 'number' ? raw.intervalMin : 15,
    lastCheckMs: typeof raw?.lastCheckMs === 'number' ? raw.lastCheckMs : 0,
    lastTodayMs: typeof raw?.lastTodayMs === 'number' ? raw.lastTodayMs : 0,
    lastAlertMs: typeof raw?.lastAlertMs === 'number' ? raw.lastAlertMs : 0,
    lastAlertTitle: typeof raw?.lastAlertTitle === 'string' ? raw.lastAlertTitle : '',
  };
}

export async function configureNativeBackgroundMonitor(options: {
  config: WellbeingConfig;
  notificationsEnabled: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}): Promise<BackgroundMonitorStatus> {
  if (!isNativeUsageStatsAvailable()) {
    return normalizeBgStatus({ supported: false });
  }
  const appLabels: Record<string, string> = {};
  for (const app of options.config.lastSnapshot?.apps || []) {
    if (app.packageName && app.label) {
      appLabels[app.packageName] = app.label;
    }
  }
  const rawInterval = options.config.backgroundCheckIntervalMin ?? 15;
  const intervalMin = Math.max(5, Math.min(60, Math.round(rawInterval)));
  try {
    const res = await LevelUpUsageStatsNative.configureBackgroundMonitor({
      enabled: Boolean(options.config.trackingEnabled && options.config.backgroundMonitorEnabled !== false),
      notificationsEnabled: options.notificationsEnabled,
      dailyTargetMin: options.config.dailyTargetMin || 0,
      checkIntervalMin: intervalMin,
      eveningWindDownStart: options.config.eveningWindDownStart || '22:00',
      quietHoursEnabled: options.quietHoursEnabled,
      quietStart: options.quietStart || '22:30',
      quietEnd: options.quietEnd || '06:30',
      perAppGoalsMin: options.config.perAppGoalsMin || {},
      appLabels,
    });
    return normalizeBgStatus({ ...res, supported: true });
  } catch {
    return normalizeBgStatus({ supported: false });
  }
}

export async function getNativeBackgroundMonitorStatus(): Promise<BackgroundMonitorStatus> {
  if (!isNativeUsageStatsAvailable()) {
    return normalizeBgStatus({ supported: false });
  }
  try {
    const res = await LevelUpUsageStatsNative.getBackgroundMonitorStatus();
    return normalizeBgStatus({ ...res, supported: true });
  } catch {
    return normalizeBgStatus({ supported: false });
  }
}

export async function runNativeBackgroundCheckNow(): Promise<BackgroundCheckResult> {
  if (!isNativeUsageStatsAvailable()) {
    return {
      ...normalizeBgStatus({ supported: false }),
      ran: false,
      reason: 'web_unsupported',
      todayTotalMs: 0,
      alertsSent: 0,
    };
  }
  try {
    const res = await LevelUpUsageStatsNative.runBackgroundCheckNow();
    return {
      ...normalizeBgStatus({ ...res, supported: true }),
      ran: Boolean(res.ran),
      reason: typeof res.reason === 'string' ? res.reason : 'unknown',
      todayTotalMs: typeof res.todayTotalMs === 'number' ? res.todayTotalMs : 0,
      alertsSent: typeof res.alertsSent === 'number' ? res.alertsSent : 0,
    };
  } catch {
    return {
      ...normalizeBgStatus({ supported: true }),
      ran: false,
      reason: 'error',
      todayTotalMs: 0,
      alertsSent: 0,
    };
  }
}

export async function consumePendingOpenWellbeing(): Promise<boolean> {
  if (!isNativeUsageStatsAvailable()) return false;
  try {
    const res = await LevelUpUsageStatsNative.consumeOpenWellbeingFlag();
    return Boolean(res?.open);
  } catch {
    return false;
  }
}

export type FetchUsageResult =
  | { ok: true; snapshot: WellbeingUsageSnapshot }
  | { ok: false; code: 'unsupported' | 'permission_required' | 'error'; message: string };

export async function fetchNativeUsageSummary(days = 7): Promise<FetchUsageResult> {
  if (!isNativeUsageStatsAvailable()) {
    return {
      ok: false,
      code: 'unsupported',
      message: 'Real app screen-time data is only available in the Android build with Usage Access enabled.',
    };
  }
  try {
    const raw = await LevelUpUsageStatsNative.getUsageSummary({ days });
    if (!raw || typeof raw !== 'object') {
      return { ok: false, code: 'error', message: 'Empty usage response from Android.' };
    }
    const snapshot: WellbeingUsageSnapshot = {
      collectedAt: typeof raw.collectedAt === 'number' ? raw.collectedAt : Date.now(),
      rangeDays: typeof raw.rangeDays === 'number' ? raw.rangeDays : days,
      dataSource: raw.dataSource === 'events' ? 'events' : 'daily_buckets',
      launchCountSource: raw.launchCountSource === 'events' ? 'events' : 'unavailable',
      screenOnTimeExact: false,
      todayTotalForegroundMs: Math.max(0, Number(raw.todayTotalForegroundMs) || 0),
      todayLaunchCount: Math.max(0, Number(raw.todayLaunchCount) || 0),
      todaySwitchCount: Math.max(0, Number(raw.todaySwitchCount) || 0),
      todayLateNightMs: Math.max(0, Number(raw.todayLateNightMs) || 0),
      dailyTotals: Array.isArray(raw.dailyTotals)
        ? raw.dailyTotals.map((d) => ({
            date: String(d.date || ''),
            totalForegroundMs: Math.max(0, Number(d.totalForegroundMs) || 0),
            launchCount: Math.max(0, Number(d.launchCount) || 0),
          }))
        : [],
      hourlyTodayMs:
        Array.isArray(raw.hourlyTodayMs) && raw.hourlyTodayMs.length === 24
          ? raw.hourlyTodayMs.map((v) => Math.max(0, Number(v) || 0))
          : new Array(24).fill(0),
      apps: Array.isArray(raw.apps)
        ? raw.apps.map((a) => ({
            packageName: String(a.packageName || ''),
            label: String(a.label || a.packageName || 'App'),
            totalForegroundMs: Math.max(0, Number(a.totalForegroundMs) || 0),
            todayForegroundMs: Math.max(0, Number(a.todayForegroundMs) || 0),
            launchCount: Math.max(0, Number(a.launchCount) || 0),
            todayLaunchCount: Math.max(0, Number(a.todayLaunchCount) || 0),
            lastTimeUsed: Math.max(0, Number(a.lastTimeUsed) || 0),
            isSelf: Boolean(a.isSelf),
          }))
        : [],
      disclaimer:
        typeof raw.disclaimer === 'string' && raw.disclaimer
          ? raw.disclaimer
          : 'Accumulated app foreground time recorded locally on this device.',
    };
    return { ok: true, snapshot };
  } catch (err: unknown) {
    const anyErr = err as { code?: string; message?: string };
    if (anyErr?.code === 'permission_required' || /permission/i.test(anyErr?.message || '')) {
      return {
        ok: false,
        code: 'permission_required',
        message: 'Usage Access permission is currently off or was revoked in Android Settings.',
      };
    }
    return {
      ok: false,
      code: 'error',
      message: anyErr?.message || 'Could not read usage statistics from Android.',
    };
  }
}

export function mergeSnapshotIntoHistory(
  existing: Record<string, WellbeingDailyTotal>,
  snapshot: WellbeingUsageSnapshot
): Record<string, WellbeingDailyTotal> {
  const next: Record<string, WellbeingDailyTotal> = { ...existing };
  for (const day of snapshot.dailyTotals) {
    if (!day.date) continue;
    next[day.date] = {
      date: day.date,
      totalForegroundMs: day.totalForegroundMs,
      launchCount: day.launchCount,
    };
  }
  // Keep at most the most recent 60 days locally
  const sortedKeys = Object.keys(next).sort();
  if (sortedKeys.length > 60) {
    for (const k of sortedKeys.slice(0, sortedKeys.length - 60)) {
      delete next[k];
    }
  }
  return next;
}

export function clearUsageHistory(config: WellbeingConfig): WellbeingConfig {
  return {
    ...config,
    lastSnapshot: undefined,
    dailyHistory: {},
    updatedAt: new Date().toISOString(),
  };
}

export function formatDurationMs(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const totalMin = Math.floor(safe / 60000);
  if (totalMin < 1) {
    const sec = Math.floor(safe / 1000);
    return sec > 0 ? `${sec}s` : '0m';
  }
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatMinutes(min: number): string {
  const safe = Math.max(0, Math.round(min));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function normalizeWellbeingConfig(raw: unknown): WellbeingConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<WellbeingConfig>;
  const defaults = createDefaultWellbeingConfig();
  const validCats = new Set<WellbeingAppCategory>(WELLBEING_APP_CATEGORIES);

  const appCategories: Record<string, WellbeingAppCategory> = {};
  if (r.appCategories && typeof r.appCategories === 'object') {
    for (const [pkg, val] of Object.entries(r.appCategories)) {
      if (pkg && typeof val === 'string' && validCats.has(val as WellbeingAppCategory)) {
        appCategories[pkg] = val as WellbeingAppCategory;
      }
    }
  }

  const perAppGoalsMin: Record<string, number> = {};
  if (r.perAppGoalsMin && typeof r.perAppGoalsMin === 'object') {
    for (const [pkg, val] of Object.entries(r.perAppGoalsMin)) {
      const n = Math.round(Number(val));
      if (pkg && Number.isFinite(n) && n >= 0 && n <= 1440) {
        perAppGoalsMin[pkg] = n;
      }
    }
  }

  const dailyHistory: Record<string, WellbeingDailyTotal> = {};
  if (r.dailyHistory && typeof r.dailyHistory === 'object') {
    for (const [dateKey, entry] of Object.entries(r.dailyHistory)) {
      if (entry && typeof entry === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        dailyHistory[dateKey] = {
          date: dateKey,
          totalForegroundMs: Math.max(0, Number(entry.totalForegroundMs) || 0),
          launchCount: Math.max(0, Number(entry.launchCount) || 0),
        };
      }
    }
  }

  return {
    trackingEnabled: Boolean(r.trackingEnabled),
    backgroundMonitorEnabled: r.backgroundMonitorEnabled !== false,
    backgroundCheckIntervalMin:
      typeof r.backgroundCheckIntervalMin === 'number' && Number.isFinite(r.backgroundCheckIntervalMin)
        ? Math.max(5, Math.min(60, Math.round(r.backgroundCheckIntervalMin)))
        : 15,
    // Privacy-first: cloud AI sharing always defaults OFF unless explicitly toggled true
    aiShareUsageData: r.aiShareUsageData === true,
    dailyTargetMin:
      typeof r.dailyTargetMin === 'number' && Number.isFinite(r.dailyTargetMin)
        ? Math.max(0, Math.min(1440, Math.round(r.dailyTargetMin)))
        : defaults.dailyTargetMin,
    perAppGoalsMin,
    appCategories,
    breakReminderMin:
      typeof r.breakReminderMin === 'number' && Number.isFinite(r.breakReminderMin)
        ? Math.max(0, Math.min(240, Math.round(r.breakReminderMin)))
        : defaults.breakReminderMin,
    eveningWindDownStart:
      typeof r.eveningWindDownStart === 'string' && /^\d{2}:\d{2}$/.test(r.eveningWindDownStart)
        ? r.eveningWindDownStart
        : defaults.eveningWindDownStart,
    consentAcknowledgedAt:
      typeof r.consentAcknowledgedAt === 'string' ? r.consentAcknowledgedAt : undefined,
    dismissedPermissionAt:
      typeof r.dismissedPermissionAt === 'string' ? r.dismissedPermissionAt : undefined,
    lastSnapshot: r.lastSnapshot && typeof r.lastSnapshot === 'object' ? r.lastSnapshot : undefined,
    dailyHistory,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : defaults.updatedAt,
  };
}
