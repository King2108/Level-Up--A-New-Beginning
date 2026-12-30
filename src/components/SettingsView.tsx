import React, { useState } from 'react';
import {
  Bell,
  Clock,
  Download,
  Image as ImageIcon,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AccentTheme,
  AppSettings,
  FontScale,
  LevelUpState,
  SparkBackground,
  SparkIntensity,
  SparkSpeed,
  SparkStyle,
} from '../types/levelup';
import { KNOWLEDGE_BASE_VERSION } from '../data/knowledgeBase';
import { SPARK_STYLE_META } from '../lib/sparkContext';
import { playAlarmTone } from '../lib/sound';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { NotificationIntelligenceSettings } from './NotificationIntelligenceSettings';
import { PermissionsSettingsSection } from './PermissionsSettingsSection';
import { PermissionDialog } from './PermissionDialog';
import { OptionSelect, type OptionSelectItem } from './OptionSelect';
import {
  getPermissionDisplay,
  getPermissionsSnapshot,
  openSystemPermissionSettings,
  requestNotificationPermission,
  type PermissionSnapshot,
} from '../lib/permissions';
import { getCurrentBuild, type AppUpdateState } from '../lib/appUpdater';
import { isNativeApp } from '../lib/api';

const THEME_OPTIONS: OptionSelectItem<'dark' | 'light'>[] = [
  { value: 'dark', label: 'Midnight Dark', description: 'Deep dark theme built for focus and OLED screens.' },
  { value: 'light', label: 'Clean Light', description: 'Bright high-contrast surface for daylight reading.' },
];

const ACCENT_OPTIONS: OptionSelectItem<AccentTheme>[] = [
  { value: 'purple', label: 'Electric Purple' },
  { value: 'cyan', label: 'Cyan Aura' },
  { value: 'gold', label: 'Achievement Gold' },
  { value: 'emerald', label: 'Nature Emerald' },
];

const FONT_SCALE_OPTIONS: OptionSelectItem<FontScale>[] = [
  { value: 'compact', label: 'Compact', description: 'Fit more details on screen.' },
  { value: 'comfortable', label: 'Comfortable', description: 'Balanced default spacing and readability.' },
  { value: 'large', label: 'Large', description: 'Larger text across cards and views.' },
];

const SPARK_INTENSITY_OPTIONS: OptionSelectItem<SparkIntensity>[] = [
  { value: 'subtle', label: 'Subtle' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'vivid', label: 'Vivid' },
];

const SPARK_SPEED_OPTIONS: OptionSelectItem<SparkSpeed>[] = [
  { value: 'slow', label: 'Slow & Calm' },
  { value: 'normal', label: 'Normal' },
  { value: 'dynamic', label: 'Dynamic' },
];

const SPARK_BG_OPTIONS: OptionSelectItem<SparkBackground>[] = [
  { value: 'adaptive', label: 'Adaptive (Matches Scene)' },
  { value: 'midnight', label: 'Midnight Navy' },
  { value: 'aurora', label: 'Aurora Glow' },
  { value: 'minimal', label: 'Minimal Surface' },
];

const ALARM_SOUND_OPTIONS: OptionSelectItem<AppSettings['alarmSound']>[] = [
  { value: 'bell', label: 'Resonant Bell' },
  { value: 'pulse', label: 'Sharp Pulse' },
  { value: 'rise', label: 'Gentle Rise' },
];

const DISTANCE_UNIT_OPTIONS: OptionSelectItem<'km' | 'mi'>[] = [
  { value: 'km', label: 'Kilometers (km)' },
  { value: 'mi', label: 'Miles (mi)' },
];

const WEIGHT_UNIT_OPTIONS: OptionSelectItem<'kg' | 'lb'>[] = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
];

interface SettingsViewProps {
  user: User | null;
  state: LevelUpState;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenCardStudio: () => void;
  onOpenAccountCentre: () => void;
  onOpenNotificationCentre?: () => void;
  onRunNotificationCheck?: () => void;
  appUpdate?: AppUpdateState;
  onCheckAppUpdate?: () => void;
  onApplyAppUpdate?: () => void;
  onScheduleMidnightUpdate?: () => void;
  onCancelAppUpdateDownload?: () => void;
  onOpenInstallPermissionSettings?: () => void;
  onOpenReleaseNotes?: () => void;
  onUpdateAppPreferences?: (patch: {
    autoCheckEnabled?: boolean;
    wifiOnlyDownload?: boolean;
    notifyOnUpdate?: boolean;
  }) => void;
  onExportAll: () => void;
  onImportAll: (rawJson: string) => void;
  onLoadSampleWeek: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  state,
  onUpdateSettings,
  onOpenCardStudio,
  onOpenAccountCentre,
  onOpenNotificationCentre,
  onRunNotificationCheck,
  appUpdate,
  onCheckAppUpdate,
  onApplyAppUpdate,
  onScheduleMidnightUpdate,
  onCancelAppUpdateDownload,
  onOpenInstallPermissionSettings,
  onOpenReleaseNotes,
  onUpdateAppPreferences,
  onExportAll,
  onImportAll,
  onLoadSampleWeek,
}) => {
  const s = state.settings;
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [permSnap, setPermSnap] = useState<PermissionSnapshot | null>(null);
  const [notifDialogOpen, setNotifDialogOpen] = useState(false);
  const [importMsg, setImportMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const notifLabel = permSnap
    ? getPermissionDisplay(permSnap.notifications).label
    : typeof Notification !== 'undefined'
      ? Notification.permission === 'granted'
        ? 'Granted'
        : Notification.permission === 'denied'
          ? 'Denied in Settings'
          : 'Not granted'
      : 'Not supported';

  const handleOpenNotifPrompt = async () => {
    const snap = await getPermissionsSnapshot();
    setPermSnap(snap);
    if (snap.notifications === 'granted') return;
    setNotifDialogOpen(true);
  };

  const handleConfirmNotif = async () => {
    setNotifDialogOpen(false);
    const next = await requestNotificationPermission();
    setPermSnap(next);
  };

  return (
    <div className="space-y-5 animate-lu-rise">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Settings Centre</h2>
          <p className="text-xs text-[var(--muted)]">
            Customize appearance, Daily Spark, alarms, AI privacy, Activity Card Studio & cloud sync.
          </p>
        </div>
        {!isInstalled && isInstallable && (
          <button
            type="button"
            onClick={install}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium flex items-center gap-2 cursor-pointer"
          >
            <Smartphone className="w-4 h-4" /> Install App
          </button>
        )}
      </div>

      {isIOS && !isInstalled && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--muted)]">
          To install on iPhone/iPad: tap Share → Add to Home Screen.
        </div>
      )}

      {/* Activity Card Studio Primary Entry */}
      <button
        type="button"
        onClick={onOpenCardStudio}
        className="w-full rounded-2xl border border-[var(--accent)]/40 bg-[var(--surface)] hover:bg-[var(--surface-2)]/70 p-5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center text-[var(--accent)]">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display text-base font-semibold text-[var(--fg)]">Activity Card Studio</div>
            <div className="text-xs text-[var(--muted)]">
              Create 9:16 Story & Square share cards from your real runs, workouts, reading, and study sessions.
            </div>
          </div>
        </div>
        <span className="text-xs font-medium text-[var(--accent)] shrink-0">Open →</span>
      </button>

      {/* Appearance */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h3 className="font-display text-base font-semibold">Appearance</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <OptionSelect
            label="Theme"
            title="Choose Theme"
            value={s.theme}
            options={THEME_OPTIONS}
            onChange={(val) => onUpdateSettings({ theme: val })}
            triggerClassName="min-h-[40px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Accent Color"
            title="Choose Accent Color"
            value={s.accent}
            options={ACCENT_OPTIONS}
            onChange={(val) => onUpdateSettings({ accent: val })}
            triggerClassName="min-h-[40px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Typography Scale"
            title="Typography Scale"
            value={s.fontScale}
            options={FONT_SCALE_OPTIONS}
            onChange={(val) => onUpdateSettings({ fontScale: val })}
            triggerClassName="min-h-[40px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
        </div>
      </section>

      {/* Daily Spark Animation & Appearance Settings */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold">Daily Spark — Animation &amp; Appearance</h3>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Choose how the Daily Spark animation appears on your Home screen. Changes apply immediately and save automatically.
          </p>
        </div>

        {/* Relocated animation-style selector tabs from Home screen */}
        <div className="space-y-1.5">
          <span className="text-xs text-[var(--muted)]">Animation Style</span>
          <div className="flex flex-wrap gap-1.5">
            {SPARK_STYLE_META.map((opt) => {
              const active = s.sparkStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ sparkStyle: opt.id })}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--muted)]">
            {SPARK_STYLE_META.find((opt) => opt.id === s.sparkStyle)?.description}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <OptionSelect
            label="Animation Intensity"
            title="Animation Intensity"
            value={s.sparkIntensity}
            options={SPARK_INTENSITY_OPTIONS}
            onChange={(val) => onUpdateSettings({ sparkIntensity: val })}
            triggerClassName="min-h-[40px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Animation Speed"
            title="Animation Speed"
            value={s.sparkSpeed}
            options={SPARK_SPEED_OPTIONS}
            onChange={(val) => onUpdateSettings({ sparkSpeed: val })}
            triggerClassName="min-h-[40px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Background Style"
            title="Background Style"
            value={s.sparkBackground}
            options={SPARK_BG_OPTIONS}
            onChange={(val) => onUpdateSettings({ sparkBackground: val })}
            triggerClassName="min-h-[40px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
        </div>
        <div className="flex flex-wrap gap-5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={s.reduceMotion}
              onChange={(e) => onUpdateSettings({ reduceMotion: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Reduce Motion
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={s.disableSparkAnimation}
              onChange={(e) => onUpdateSettings({ disableSparkAnimation: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Disable Animations
          </label>
        </div>
      </section>

      {/* Alarms & Notifications */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold">Alarms & Notifications</h3>
          {notifLabel === 'Granted' ? (
            <span className="min-h-[36px] px-3 rounded-lg bg-emerald-500/15 text-xs text-emerald-300 inline-flex items-center gap-1.5 font-medium">
              <Bell className="w-3.5 h-3.5" /> Notifications: Granted
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void handleOpenNotifPrompt()}
              className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-xs text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" /> Notifications: {notifLabel}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="space-y-1.5">
            <span className="text-[var(--muted)] block">Alarm Sound</span>
            <div className="flex gap-1.5 items-center">
              <OptionSelect
                title="Alarm Sound"
                value={s.alarmSound}
                options={ALARM_SOUND_OPTIONS}
                onChange={(val) => onUpdateSettings({ alarmSound: val })}
                className="flex-1 min-w-0"
                triggerClassName="min-h-[38px] rounded-xl bg-[var(--surface-2)]/60"
              />
              <button
                type="button"
                onClick={() => playAlarmTone(s.alarmSound)}
                aria-label="Test alarm sound"
                className="min-w-[38px] min-h-[38px] rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <label className="space-y-1.5">
            <span className="text-[var(--muted)]">Quiet Hours Start</span>
            <input
              type="time"
              value={s.quietStart}
              onChange={(e) => onUpdateSettings({ quietStart: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-[var(--muted)]">Quiet Hours End</span>
            <input
              type="time"
              value={s.quietEnd}
              onChange={(e) => onUpdateSettings({ quietEnd: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.alarmVibrate} onChange={(e) => onUpdateSettings({ alarmVibrate: e.target.checked })} className="accent-[var(--accent)]" />
            Vibrate on alarm
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.achievementNotifications} onChange={(e) => onUpdateSettings({ achievementNotifications: e.target.checked })} className="accent-[var(--accent)]" />
            Achievement recognition alerts
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.aiCompletionNotifications !== false} onChange={(e) => onUpdateSettings({ aiCompletionNotifications: e.target.checked })} className="accent-[var(--accent)]" />
            LEVEL UP AI reply alerts
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.quietHoursEnabled} onChange={(e) => onUpdateSettings({ quietHoursEnabled: e.target.checked })} className="accent-[var(--accent)]" />
            Respect quiet hours
          </label>
        </div>
      </section>

      <NotificationIntelligenceSettings
        settings={s}
        unreadCount={(state.notificationHistory || []).filter((n) => !n.read && !n.dismissed).length}
        onUpdateSettings={onUpdateSettings}
        onOpenCentre={() => onOpenNotificationCentre?.()}
        onRunEvaluationNow={() => onRunNotificationCheck?.()}
      />

      {/* AI Privacy, Units & Planning */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 text-xs">
          <h3 className="font-display text-base font-semibold">AI Context & Privacy</h3>
          <p className="text-[var(--muted)]">
            Curated Knowledge Base v{KNOWLEDGE_BASE_VERSION}. Choose what LEVEL UP AI may read:
          </p>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.aiShareSchedule} onChange={(e) => onUpdateSettings({ aiShareSchedule: e.target.checked })} className="accent-[var(--accent)]" />
            Share daily schedule & weekly/monthly goal summary
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.aiShareFitness} onChange={(e) => onUpdateSettings({ aiShareFitness: e.target.checked })} className="accent-[var(--accent)]" />
            Share running & gym session counts
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={s.aiShareStudy} onChange={(e) => onUpdateSettings({ aiShareStudy: e.target.checked })} className="accent-[var(--accent)]" />
            Share study, GATE & reading progress
          </label>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 text-xs">
          <h3 className="font-display text-base font-semibold">Fitness, Planning & Cards</h3>
          <div className="grid grid-cols-2 gap-3">
            <OptionSelect
              label="Distance Unit"
              title="Distance Unit"
              value={s.distanceUnit}
              options={DISTANCE_UNIT_OPTIONS}
              onChange={(val) => onUpdateSettings({ distanceUnit: val })}
              triggerClassName="min-h-[38px] rounded-xl bg-[var(--surface-2)]/60"
            />
            <OptionSelect
              label="Weight Unit"
              title="Weight Unit"
              value={s.weightUnit}
              options={WEIGHT_UNIT_OPTIONS}
              onChange={(val) => onUpdateSettings({ weightUnit: val })}
              triggerClassName="min-h-[38px] rounded-xl bg-[var(--surface-2)]/60"
            />
          </div>
          <label className="block space-y-1">
            <span className="text-[var(--muted)]">Activity Card Signature</span>
            <input
              type="text"
              value={s.personalSignature}
              onChange={(e) => onUpdateSettings({ personalSignature: e.target.value })}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
            />
          </label>
        </section>
      </div>

      {/* Data Integrity & POCO F7 Notes */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h3 className="font-display text-base font-semibold">Data Backup & Recovery</h3>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportAll}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export JSON Backup
          </button>
          <label className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" /> Import JSON Backup
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const input = e.target;
                const file = input.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const raw = String(reader.result || '');
                  try {
                    const parsed = JSON.parse(raw);
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                      throw new Error('Invalid JSON structure');
                    }
                    onImportAll(raw);
                    setImportMsg({ text: 'Backup imported safely.' });
                  } catch {
                    setImportMsg({
                      text: 'Selected file is not a valid LEVEL UP JSON backup.',
                      error: true,
                    });
                  } finally {
                    input.value = '';
                  }
                };
                reader.onerror = () => {
                  setImportMsg({ text: 'Could not read the selected file.', error: true });
                  input.value = '';
                };
                reader.readAsText(file);
              }}
            />
          </label>
          {!state.hasLoadedSample && (
            <button
              type="button"
              onClick={onLoadSampleWeek}
              className="min-h-[40px] px-4 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Load Sample Starter Data
            </button>
          )}
        </div>
        {importMsg && (
          <p className={`text-xs ${importMsg.error ? 'text-amber-400' : 'text-[var(--emerald)]'}`}>
            {importMsg.text}
          </p>
        )}
      </section>

      <PermissionsSettingsSection onStatusChange={setPermSnap} />

      {/* App Version & Native In-App Update System */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
              App Version &amp; Updates
            </h3>
            <p className="text-xs text-[var(--muted)] font-mono-num mt-0.5 truncate">
              v{appUpdate?.installedVersionName || getCurrentBuild().version} · build{' '}
              {appUpdate?.installedVersionCode || getCurrentBuild().versionCode} ·{' '}
              {isNativeApp() ? 'Android APK' : 'Web / PWA'}
            </p>
            {appUpdate?.packageName && isNativeApp() && (
              <p className="text-[11px] text-[var(--muted)] font-mono-num mt-0.5 truncate">
                {appUpdate.packageName}
                {appUpdate.signingCertShort ? ` · key ${appUpdate.signingCertShort}…` : ''}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenReleaseNotes && (
              <button
                type="button"
                onClick={onOpenReleaseNotes}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
              >
                <span>What’s New &amp; History</span>
              </button>
            )}
            {onCheckAppUpdate && (
              <button
                type="button"
                disabled={appUpdate?.status === 'checking'}
                onClick={onCheckAppUpdate}
                className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${appUpdate?.status === 'checking' ? 'animate-spin' : ''}`} />
                <span>{appUpdate?.status === 'checking' ? 'Checking…' : 'Check for Updates'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Native Update Preferences */}
        {onUpdateAppPreferences && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <label className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-3 py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer">
              <span className="text-[var(--fg)]">Automatic update checks</span>
              <input
                type="checkbox"
                checked={appUpdate?.preferences?.autoCheckEnabled ?? true}
                onChange={(e) => onUpdateAppPreferences({ autoCheckEnabled: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            {isNativeApp() && (
              <label className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-3 py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer">
                <span className="text-[var(--fg)]">Download on Wi-Fi only</span>
                <input
                  type="checkbox"
                  checked={appUpdate?.preferences?.wifiOnlyDownload ?? false}
                  onChange={(e) => onUpdateAppPreferences({ wifiOnlyDownload: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
              </label>
            )}
          </div>
        )}

        {/* Android Install Permission Status */}
        {isNativeApp() && appUpdate?.nativeSupported && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  appUpdate.canRequestPackageInstalls ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span className="text-[var(--fg)]">
                Install unknown apps:{' '}
                <strong className={appUpdate.canRequestPackageInstalls ? 'text-emerald-400' : 'text-amber-400'}>
                  {appUpdate.canRequestPackageInstalls ? 'Allowed' : 'Permission needed'}
                </strong>
              </span>
            </div>
            {!appUpdate.canRequestPackageInstalls && onOpenInstallPermissionSettings && (
              <button
                type="button"
                onClick={onOpenInstallPermissionSettings}
                className="min-h-[30px] px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)] font-medium cursor-pointer"
              >
                Open Setting
              </button>
            )}
          </div>
        )}

        {/* Active Update / Progress Card */}
        {appUpdate &&
          (appUpdate.status === 'available' ||
            appUpdate.status === 'queued' ||
            appUpdate.status === 'downloading' ||
            appUpdate.status === 'verifying' ||
            appUpdate.status === 'ready_to_install' ||
            appUpdate.status === 'installing' ||
            appUpdate.status === 'cancelled' ||
            appUpdate.status === 'permission_required' ||
            (appUpdate.status === 'error' && Boolean(appUpdate.remoteVersion))) && (
            <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/35 p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--fg)] font-semibold">
                  {appUpdate.remoteVersion ? `Version ${appUpdate.remoteVersion}` : 'New update'}
                  {appUpdate.status === 'ready_to_install'
                    ? ' — verified & ready'
                    : appUpdate.status === 'downloading'
                      ? ` — downloading (${appUpdate.progressPct || 0}%)`
                      : appUpdate.status === 'verifying'
                        ? ' — verifying signature…'
                        : appUpdate.status === 'queued'
                          ? ' — queued for download'
                          : appUpdate.scheduledMode === 'tonight_midnight'
                            ? ' — scheduled for 12:00 AM'
                            : ''}
                </span>
                {appUpdate.scheduledMode === 'tonight_midnight' && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)]">
                    <Clock className="w-3 h-3" />
                    Tonight 12 AM
                  </span>
                )}
              </div>

              {(appUpdate.status === 'downloading' ||
                appUpdate.status === 'queued' ||
                appUpdate.status === 'verifying') && (
                <div className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${
                        appUpdate.status === 'verifying'
                          ? 100
                          : Math.max(appUpdate.status === 'queued' ? 8 : 4, appUpdate.progressPct || 0)
                      }%`,
                      background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                    }}
                  />
                </div>
              )}

              {appUpdate.message && (
                <p className="text-[var(--muted)] leading-relaxed">{appUpdate.message}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {appUpdate.status === 'permission_required' && onOpenInstallPermissionSettings ? (
                  <button
                    type="button"
                    onClick={onOpenInstallPermissionSettings}
                    className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-white font-medium cursor-pointer"
                  >
                    Allow Install Permission
                  </button>
                ) : appUpdate.status === 'downloading' ||
                  appUpdate.status === 'queued' ||
                  appUpdate.status === 'verifying' ? (
                  onCancelAppUpdateDownload && (
                    <button
                      type="button"
                      disabled={appUpdate.status === 'verifying'}
                      onClick={onCancelAppUpdateDownload}
                      className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] font-medium cursor-pointer disabled:opacity-50"
                    >
                      Pause Download
                    </button>
                  )
                ) : (
                  onApplyAppUpdate && (
                    <button
                      type="button"
                      onClick={onApplyAppUpdate}
                      className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-white font-medium cursor-pointer"
                    >
                      {appUpdate.kind === 'apk'
                        ? appUpdate.status === 'error'
                          ? 'Retry Download'
                          : appUpdate.status === 'cancelled'
                            ? 'Resume Update'
                            : 'Update Now'
                        : 'Update & Restart'}
                    </button>
                  )
                )}

                {appUpdate.kind === 'apk' &&
                  appUpdate.nativeSupported &&
                  onScheduleMidnightUpdate &&
                  appUpdate.status !== 'downloading' &&
                  appUpdate.status !== 'verifying' &&
                  appUpdate.scheduledMode !== 'tonight_midnight' && (
                    <button
                      type="button"
                      onClick={onScheduleMidnightUpdate}
                      className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Clock className="w-3 h-3 text-[var(--accent)]" />
                      <span>Tonight at 12:00 AM</span>
                    </button>
                  )}
              </div>
            </div>
          )}

        {appUpdate?.message &&
          (appUpdate.status === 'up_to_date' ||
            appUpdate.status === 'unconfigured' ||
            (appUpdate.status === 'error' && !appUpdate.remoteVersion)) && (
            <p className="text-xs text-[var(--muted)]">{appUpdate.message}</p>
          )}

        <p className="text-[11px] text-[var(--muted)] leading-relaxed">
          On Android, LEVEL UP downloads updates directly in the background, verifies the package ID, version, checksum, and signing certificate, then opens Android’s official installer (your confirmation tap is required). Web/PWA updates restart in place with zero data loss.
        </p>
      </section>

      {/* Bottom Google Account Centre Entrance (shared with top-right Home icon) */}
      <button
        type="button"
        onClick={onOpenAccountCentre}
        className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/70 p-5 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-[var(--surface-2)] flex items-center justify-center text-[var(--fg)]">
            <UserIcon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--fg)]">Google Account Centre</div>
            <div className="text-xs text-[var(--muted)]">
              {user ? `Signed in as ${user.email}` : 'Sign in with Google for cloud backup & restore'}
            </div>
          </div>
        </div>
        <span className="text-xs text-[var(--accent)] shrink-0">Manage →</span>
      </button>

      <PermissionDialog
        open={notifDialogOpen}
        title="Enable Notifications"
        description="Allow notifications so LEVEL UP can deliver reminders, streak milestones, achievements, and update alerts."
        accessLevel="Standard notification permission. Quiet hours, Do Not Disturb, and category switches are always respected."
        deniedNote={
          permSnap?.notifications === 'permanently_denied'
            ? 'Notifications are currently disabled in system settings. Open settings to turn them on.'
            : 'If you decline, reminders remain available inside the in-app Notification Centre.'
        }
        isSettingsFallback={permSnap?.notifications === 'permanently_denied'}
        onConfirm={() => void handleConfirmNotif()}
        onCancel={() => setNotifDialogOpen(false)}
        onOpenSettings={() => {
          setNotifDialogOpen(false);
          void openSystemPermissionSettings('notifications');
        }}
      />
    </div>
  );
};
