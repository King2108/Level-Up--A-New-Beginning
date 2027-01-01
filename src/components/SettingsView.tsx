import React, { useState } from 'react';
import {
  AlarmClock,
  Bell,
  Check,
  Clock,
  Download,
  HeartPulse,
  Image as ImageIcon,
  Lock,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AccentTheme,
  AppSettings,
  ExerciseIllustrationStyle,
  FontScale,
  LevelUpState,
  PersonalMemoryCategory,
  PersonalMemoryEntry,
  SparkBackground,
  SparkIntensity,
  SparkSpeed,
  SparkStyle,
} from '../types/levelup';
import { KNOWLEDGE_BASE_VERSION } from '../data/knowledgeBase';
import { EXERCISE_STYLE_META } from '../data/exerciseVisuals';
import { ExerciseDiagram } from './workspaces/ExerciseDiagram';
import { SPARK_STYLE_META } from '../lib/sparkContext';
import { playAlarmTone } from '../lib/sound';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { NotificationIntelligenceSettings } from './NotificationIntelligenceSettings';
import { getEffectiveNotificationSettings } from '../lib/notifications';
import { PermissionsSettingsSection } from './PermissionsSettingsSection';
import { PermissionDialog } from './PermissionDialog';
import { OptionSelect, type OptionSelectItem } from './OptionSelect';
import {
  decryptLevelUpBackup,
  encryptLevelUpBackup,
  isEncryptedLevelUpBackup,
  isLikelyLevelUpBackup,
} from '../lib/backupCrypto';
import { getActivePersonalMemory, upsertPersonalMemory } from '../lib/personalMemory';
import { todayISO } from '../lib/storage';
import {
  getPermissionDisplay,
  getPermissionsSnapshot,
  openSystemPermissionSettings,
  requestNotificationPermission,
  type PermissionSnapshot,
} from '../lib/permissions';
import { getCurrentBuild, type AppUpdateState } from '../lib/appUpdater';
import { isNativeApp } from '../lib/api';
import { SectionHeader } from './BrandMark';

const THEME_OPTIONS: OptionSelectItem<'light' | 'dark'>[] = [
  { value: 'light', label: 'Warm Mineral (Signature)', description: 'Porcelain & stone surfaces with graphite typography for natural daytime clarity.' },
  { value: 'dark', label: 'Graphite Night', description: 'Deep graphite & warm charcoal neutrals for night and low-light environments.' },
];

const ACCENT_OPTIONS: OptionSelectItem<AccentTheme>[] = [
  { value: 'orange', label: 'Signal Orange (Signature)' },
  { value: 'graphite', label: 'Graphite Steel' },
  { value: 'emerald', label: 'Athletic Green' },
  { value: 'gold', label: 'Amber Ochre' },
  { value: 'cyan', label: 'Glacier Steel' },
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
  { value: 'midnight', label: 'Obsidian Depth' },
  { value: 'aurora', label: 'Atmospheric Glow' },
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
  onOpenWellbeing?: () => void;
  onOpenWakeUp?: () => void;
  onOpenBodyScans?: () => void;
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
  onUpdatePersonalMemory?: (entries: PersonalMemoryEntry[]) => void;
  onLoadSampleWeek: () => void;
}

const MEMORY_CATEGORY_OPTIONS: OptionSelectItem<PersonalMemoryCategory>[] = [
  { value: 'preference', label: 'Preference' },
  { value: 'long_term_goal', label: 'Long-term goal' },
  { value: 'constraint', label: 'Constraint' },
  { value: 'correction', label: 'Correction (high priority)' },
  { value: 'temporary', label: 'Temporary note' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  state,
  onUpdateSettings,
  onOpenCardStudio,
  onOpenAccountCentre,
  onOpenNotificationCentre,
  onRunNotificationCheck,
  onOpenWellbeing,
  onOpenWakeUp,
  onOpenBodyScans,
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
  onUpdatePersonalMemory,
  onLoadSampleWeek,
}) => {
  const s = state.settings;
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [permSnap, setPermSnap] = useState<PermissionSnapshot | null>(null);
  const [notifDialogOpen, setNotifDialogOpen] = useState(false);
  const [importMsg, setImportMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<string | null>(null);
  const [memDraft, setMemDraft] = useState('');
  const [memCategory, setMemCategory] = useState<PersonalMemoryCategory>('preference');
  const activeMemories = getActivePersonalMemory(state.personalMemory);
  const [previewExerciseIdx, setPreviewExerciseIdx] = useState(0);
  const activeExStyle: ExerciseIllustrationStyle = s.exerciseIllustrationStyle || 'hybrid';
  const previewSamples = [
    { id: 'ex_pushups', name: 'Push-Ups', muscleGroup: 'Chest' },
    { id: 'ex_back_squat', name: 'Back Squat', muscleGroup: 'Legs' },
    { id: 'ex_wall_angels', name: 'Wall Angels', muscleGroup: 'Shoulders' },
  ];
  const currentSample = previewSamples[previewExerciseIdx] || previewSamples[0];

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
    <div className="space-y-3.5 animate-lu-rise">
      <SectionHeader
        kicker="System Configuration"
        title="Settings Centre"
        right={
          !isInstalled && isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="min-h-[38px] px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" /> Install App
            </button>
          ) : undefined
        }
      />

      {isIOS && !isInstalled && (
        <div className="rounded-xl lu-plate p-3 text-xs text-[var(--muted)]">
          To install on iPhone/iPad: tap Share → Add to Home Screen.
        </div>
      )}

      {/* Activity Card Studio Primary Entry */}
      <button
        type="button"
        onClick={onOpenCardStudio}
        className="w-full rounded-xl lu-plate-elevated lu-tactile hover:border-[var(--accent)]/50 p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent-text)] shrink-0">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display text-base font-bold text-[var(--fg)]">Activity Card Studio</div>
            <div className="text-xs text-[var(--muted)]">
              Create 9:16 Story &amp; Square share cards from your real runs, workouts, reading, and study sessions.
            </div>
          </div>
        </div>
        <span className="text-xs font-semibold text-[var(--accent-text)] shrink-0">Open →</span>
      </button>

      {/* Appearance */}
      <section className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-3">
        <h3 className="font-display text-base font-bold">Appearance</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <OptionSelect
            label="Theme"
            title="Choose Theme"
            value={s.theme}
            options={THEME_OPTIONS}
            onChange={(val) => onUpdateSettings({ theme: val })}
            triggerClassName="min-h-[36px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Accent Color"
            title="Choose Accent Color"
            value={s.accent}
            options={ACCENT_OPTIONS}
            onChange={(val) => onUpdateSettings({ accent: val })}
            triggerClassName="min-h-[36px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Typography Scale"
            title="Typography Scale"
            value={s.fontScale}
            options={FONT_SCALE_OPTIONS}
            onChange={(val) => onUpdateSettings({ fontScale: val })}
            triggerClassName="min-h-[36px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
        </div>
      </section>

      {/* Exercise Visualisation Style Selector (7 Styles) */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold">Exercise Visualisation</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Choose how exercise illustrations appear across the Exercise Library and Show Guidelines. Switching styles never affects your workouts or history.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {previewSamples.map((sample, idx) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => setPreviewExerciseIdx(idx)}
                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                  previewExerciseIdx === idx
                    ? 'bg-orange-500 text-white'
                    : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {sample.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Live Preview Banner */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-4 flex flex-col sm:flex-row items-center gap-4">
          <ExerciseDiagram
            id={currentSample.id}
            name={currentSample.name}
            muscleGroup={currentSample.muscleGroup}
            style={activeExStyle}
            animated
            showFrameLabel
            className="w-28 h-28"
          />
          <div className="flex-1 text-center sm:text-left space-y-1">
            <div className="text-xs text-[var(--muted)]">
              Active Style · Live 3-frame preview ({currentSample.name})
            </div>
            <div className="font-display text-base font-semibold text-[var(--fg)]">
              {EXERCISE_STYLE_META.find((m) => m.id === activeExStyle)?.name}
            </div>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              {EXERCISE_STYLE_META.find((m) => m.id === activeExStyle)?.description}
            </p>
            {EXERCISE_STYLE_META.find((m) => m.id === activeExStyle)?.techNote && (
              <p className="text-[11px] text-[var(--muted)] opacity-80">
                {EXERCISE_STYLE_META.find((m) => m.id === activeExStyle)?.techNote}
              </p>
            )}
          </div>
        </div>

        {/* 7 Selectable Style Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {EXERCISE_STYLE_META.map((opt) => {
            const selected = activeExStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ exerciseIllustrationStyle: opt.id })}
                className={`rounded-xl border p-3 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/35'
                    : 'border-[var(--border)] bg-[var(--surface-2)]/30 hover:bg-[var(--surface-2)]/65'
                }`}
              >
                <ExerciseDiagram
                  id={currentSample.id}
                  name={currentSample.name}
                  muscleGroup={currentSample.muscleGroup}
                  style={opt.id}
                  frame={1}
                  className="w-12 h-12"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-xs font-semibold text-[var(--fg)] leading-snug break-words">
                      {opt.name}
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />}
                  </div>
                  <p className="text-[11px] text-[var(--muted)] leading-snug mt-0.5">
                    {opt.bestFor}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Spark Animation & Appearance Settings */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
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
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <OptionSelect
            label="Animation Intensity"
            title="Animation Intensity"
            value={s.sparkIntensity}
            options={SPARK_INTENSITY_OPTIONS}
            onChange={(val) => onUpdateSettings({ sparkIntensity: val })}
            triggerClassName="min-h-[36px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Animation Speed"
            title="Animation Speed"
            value={s.sparkSpeed}
            options={SPARK_SPEED_OPTIONS}
            onChange={(val) => onUpdateSettings({ sparkSpeed: val })}
            triggerClassName="min-h-[36px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
          <OptionSelect
            label="Background Style"
            title="Background Style"
            value={s.sparkBackground}
            options={SPARK_BG_OPTIONS}
            onChange={(val) => onUpdateSettings({ sparkBackground: val })}
            triggerClassName="min-h-[36px] px-3 rounded-xl bg-[var(--surface-2)]/60"
          />
        </div>
        <div className="flex flex-wrap gap-4 text-xs">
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
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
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
        {(() => {
          const effNotif = getEffectiveNotificationSettings(s);
          return (
            <div className="flex flex-wrap gap-5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={s.alarmVibrate}
                  onChange={(e) => onUpdateSettings({ alarmVibrate: e.target.checked })}
                  className="accent-[var(--accent)]"
                />
                Vibrate on alarm
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={effNotif.categories.achievements.enabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onUpdateSettings({
                      achievementNotifications: checked,
                      ...(s.notificationSystem
                        ? {
                            notificationSystem: {
                              ...effNotif,
                              mode: 'custom',
                              categories: {
                                ...effNotif.categories,
                                achievements: { ...effNotif.categories.achievements, enabled: checked },
                              },
                            },
                          }
                        : {}),
                    });
                  }}
                  className="accent-[var(--accent)]"
                />
                Achievement recognition alerts
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={effNotif.categories.ai.enabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onUpdateSettings({
                      aiCompletionNotifications: checked,
                      ...(s.notificationSystem
                        ? {
                            notificationSystem: {
                              ...effNotif,
                              mode: 'custom',
                              categories: {
                                ...effNotif.categories,
                                ai: { ...effNotif.categories.ai, enabled: checked },
                              },
                            },
                          }
                        : {}),
                    });
                  }}
                  className="accent-[var(--accent)]"
                />
                LEVEL UP AI reply alerts
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={effNotif.respectQuietHours}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onUpdateSettings({
                      quietHoursEnabled: checked,
                      ...(s.notificationSystem
                        ? {
                            notificationSystem: {
                              ...effNotif,
                              respectQuietHours: checked,
                            },
                          }
                        : {}),
                    });
                  }}
                  className="accent-[var(--accent)]"
                />
                Respect quiet hours
              </label>
            </div>
          );
        })()}
      </section>

      {onOpenWellbeing && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <HeartPulse className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-[var(--fg)]">
                Wellbeing &amp; Digital Habits Hub
              </div>
              <p className="text-xs text-[var(--muted)]">
                Real Android screen-time insights, sleep &amp; calm tools, goals, and OS parental-control shortcuts.
                Always accessible even if Wellbeing alerts are turned off.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenWellbeing}
            className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer shrink-0"
          >
            Open Wellbeing
          </button>
        </section>
      )}

      <NotificationIntelligenceSettings
        settings={s}
        unreadCount={(state.notificationHistory || []).filter((n) => !n.read && !n.dismissed).length}
        onUpdateSettings={onUpdateSettings}
        onOpenCentre={() => onOpenNotificationCentre?.()}
        onRunEvaluationNow={() => onRunNotificationCheck?.()}
      />

      {/* AI Privacy, Units & Planning */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5 text-xs">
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
          {onUpdatePersonalMemory && (
            <div className="pt-2.5 mt-1 border-t border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[var(--fg)]">Personal Memory ({activeMemories.length})</span>
                {activeMemories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdatePersonalMemory([])}
                    className="text-[11px] text-[var(--muted)] hover:text-amber-400 cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[var(--muted)]">
                Save preferences, long-term goals, constraints, or corrections for LEVEL UP AI. Corrections override older notes.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr_auto] gap-2">
                <OptionSelect
                  title="Memory Type"
                  value={memCategory}
                  options={MEMORY_CATEGORY_OPTIONS}
                  onChange={(val) => setMemCategory(val)}
                  triggerClassName="min-h-[34px] rounded-xl bg-[var(--surface-2)]/60"
                />
                <input
                  type="text"
                  value={memDraft}
                  maxLength={220}
                  onChange={(e) => setMemDraft(e.target.value)}
                  placeholder="e.g. Prefer morning workouts before 8 AM"
                  className="w-full min-h-[34px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
                />
                <button
                  type="button"
                  disabled={!memDraft.trim()}
                  onClick={() => {
                    if (!memDraft.trim()) return;
                    const next = upsertPersonalMemory(state.personalMemory, {
                      category: memCategory,
                      content: memDraft,
                    });
                    onUpdatePersonalMemory(next);
                    setMemDraft('');
                  }}
                  className="min-h-[34px] px-3 rounded-xl bg-[var(--accent)] text-black font-medium flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Save
                </button>
              </div>
              {activeMemories.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {activeMemories.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wide text-[var(--accent)] mr-1.5">
                          {m.category.replace('_', ' ')}
                        </span>
                        <span className="text-[var(--fg)] break-words">{m.content}</span>
                      </div>
                      <button
                        type="button"
                        aria-label="Remove memory"
                        onClick={() =>
                          onUpdatePersonalMemory((state.personalMemory || []).filter((item) => item.id !== m.id))
                        }
                        className="text-[var(--muted)] hover:text-amber-400 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5 text-xs">
          <h3 className="font-display text-base font-semibold">Fitness, Planning & Cards</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <OptionSelect
              label="Distance Unit"
              title="Distance Unit"
              value={s.distanceUnit}
              options={DISTANCE_UNIT_OPTIONS}
              onChange={(val) => onUpdateSettings({ distanceUnit: val })}
              triggerClassName="min-h-[36px] rounded-xl bg-[var(--surface-2)]/60"
            />
            <OptionSelect
              label="Weight Unit"
              title="Weight Unit"
              value={s.weightUnit}
              options={WEIGHT_UNIT_OPTIONS}
              onChange={(val) => onUpdateSettings({ weightUnit: val })}
              triggerClassName="min-h-[36px] rounded-xl bg-[var(--surface-2)]/60"
            />
          </div>
          <label className="block space-y-1">
            <span className="text-[var(--muted)]">Activity Card Signature</span>
            <input
              type="text"
              value={s.personalSignature}
              onChange={(e) => onUpdateSettings({ personalSignature: e.target.value })}
              className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
            />
          </label>
        </section>
      </div>

      {/* Data Backup & Recovery */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
        <div className="space-y-1">
          <h3 className="font-display text-base font-semibold">Data Backup & Recovery</h3>
          <p className="text-[11px] text-[var(--muted)]">
            Backups stay local on your device (no automatic cloud backup unless you sign in and enable sync). A safety snapshot is saved automatically before restoring.
          </p>
        </div>

        {/* Encrypted Local Backup (AES-256-GCM) */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--fg)]">
            <Lock className="w-3.5 h-3.5 text-[var(--emerald)]" /> Encrypted Local Backup (Recommended)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={backupPassphrase}
              onChange={(e) => setBackupPassphrase(e.target.value)}
              placeholder="Passphrase (min 6 characters)"
              autoComplete="new-password"
              className="min-h-[36px] flex-1 min-w-[180px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
            />
            <button
              type="button"
              disabled={backupBusy || backupPassphrase.trim().length < 6}
              onClick={async () => {
                setBackupBusy(true);
                setImportMsg(null);
                try {
                  const envelope = await encryptLevelUpBackup(state, backupPassphrase);
                  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `levelup-backup-${todayISO()}.enc.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                  setBackupPassphrase('');
                  setImportMsg({ text: 'Encrypted backup downloaded. Keep your passphrase safe — it cannot be recovered.' });
                } catch (err) {
                  setImportMsg({
                    text: err instanceof Error ? err.message : 'Could not create encrypted backup.',
                    error: true,
                  });
                } finally {
                  setBackupBusy(false);
                }
              }}
              className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-black text-xs font-medium flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" /> Export Encrypted
            </button>
            {pendingEncryptedRaw && (
              <button
                type="button"
                disabled={backupBusy || !backupPassphrase.trim()}
                onClick={async () => {
                  setBackupBusy(true);
                  try {
                    const parsed = JSON.parse(pendingEncryptedRaw);
                    const decrypted = await decryptLevelUpBackup(parsed, backupPassphrase);
                    onImportAll(JSON.stringify(decrypted));
                    setPendingEncryptedRaw(null);
                    setBackupPassphrase('');
                    setImportMsg({ text: 'Encrypted backup decrypted and restored safely.' });
                  } catch (err) {
                    setImportMsg({
                      text: err instanceof Error ? err.message : 'Incorrect passphrase or corrupted backup.',
                      error: true,
                    });
                  } finally {
                    setBackupBusy(false);
                  }
                }}
                className="min-h-[36px] px-3.5 rounded-xl bg-[var(--emerald)] text-black text-xs font-medium flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" /> Unlock & Restore
              </button>
            )}
          </div>
          {pendingEncryptedRaw && (
            <p className="text-[11px] text-amber-300">
              Encrypted backup loaded. Enter its passphrase above and tap Unlock &amp; Restore.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportAll}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export Plain JSON
          </button>
          <label className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" /> Import Backup File
            <input
              type="file"
              accept="application/json,.json,.enc.json"
              className="hidden"
              onChange={(e) => {
                const input = e.target;
                const file = input.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const raw = String(reader.result || '');
                  try {
                    const parsed: unknown = JSON.parse(raw);
                    if (isEncryptedLevelUpBackup(parsed)) {
                      setPendingEncryptedRaw(raw);
                      setImportMsg({ text: 'Encrypted backup detected. Enter its passphrase above to restore.' });
                      return;
                    }
                    if (!isLikelyLevelUpBackup(parsed)) {
                      throw new Error('Invalid backup structure');
                    }
                    setPendingEncryptedRaw(null);
                    onImportAll(raw);
                    setImportMsg({ text: 'Backup imported safely (previous snapshot saved).' });
                  } catch {
                    setImportMsg({
                      text: 'Selected file is not a valid LEVEL UP JSON or encrypted backup.',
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

      {(onOpenWakeUp || onOpenBodyScans) && (
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {onOpenWakeUp && (
            <button
              type="button"
              onClick={onOpenWakeUp}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/70 p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <AlarmClock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--fg)]">Wake-Up Missions</div>
                  <div className="text-xs text-[var(--muted)]">
                    Configure alarm sounds, difficulty &amp; backup missions
                  </div>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent)] shrink-0">Open →</span>
            </button>
          )}
          {onOpenBodyScans && (
            <button
              type="button"
              onClick={onOpenBodyScans}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/70 p-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                  <ScanLine className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--fg)]">Body, Posture &amp; Outfit Scans</div>
                  <div className="text-xs text-[var(--muted)]">
                    Manage photo storage, AI consent &amp; scan deletion
                  </div>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent)] shrink-0">Open →</span>
            </button>
          )}
        </section>
      )}

      <PermissionsSettingsSection onStatusChange={setPermSnap} />

      {/* App Version & Native In-App Update System */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
              App Version &amp; Updates
            </h3>
            <p className="text-xs text-[var(--muted)] font-mono-num mt-0.5 truncate">
              v{appUpdate?.installedVersionName || getCurrentBuild().version} · build{' '}
              {appUpdate?.installedVersionCode || getCurrentBuild().versionCode} ·{' '}
              {isNativeApp() ? 'Android' : 'Web preview'}
            </p>
            {appUpdate?.packageName && isNativeApp() && (
              <p className="text-[11px] text-[var(--muted)] font-mono-num mt-0.5 truncate">
                {appUpdate.packageName}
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
                    className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-medium cursor-pointer"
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
                      className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-medium cursor-pointer"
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
        className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/70 p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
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

      {/* Dedicated tucked-away guide for notes removed from main screens */}
      <details className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-3.5 sm:p-4 text-xs text-[var(--muted)]">
        <summary className="cursor-pointer font-semibold text-[var(--fg)] select-none">
          App Guide &amp; How Things Work
        </summary>
        <div className="mt-3 space-y-2.5 leading-relaxed border-t border-[var(--border)] pt-3">
          <p>
            <strong className="text-[var(--fg)]">Daily Spark Auto Mode:</strong> Automatically picks an animation style (Cinematic Aura, Stickman Evolution, Anime-inspired Evolution, Nature &amp; Calm, or Abstract Energy) based on your active days and activity momentum. You can lock a specific style above.
          </p>
          <p>
            <strong className="text-[var(--fg)]">Streaks &amp; Weekly Consistency:</strong> Streaks advance when all scheduled tasks for the day reach 100% completion. Days stay open until midnight.
          </p>
          <p>
            <strong className="text-[var(--fg)]">Planning Layers:</strong> Daily Schedule, Weekly Goals, and Monthly Goals stay independent — weekly and monthly goals are never duplicated into daily tasks.
          </p>
          <p>
            <strong className="text-[var(--fg)]">Add Activity &amp; Workspaces:</strong> Describe tasks naturally (e.g., “Read Atomic Habits for 30 minutes”, “5 km sprint workout”, “Study Engineering Mathematics”) or launch any dedicated workspace directly.
          </p>
          <p>
            <strong className="text-[var(--fg)]">Discipline Levels:</strong> Level 1 offers gentle awareness and summaries, Level 2 adds moderate friction and focus reminders, and Level 3 applies strong commitment locks.
          </p>
          <p>
            <strong className="text-[var(--fg)]">Body Scans, Metrics &amp; Privacy:</strong> Posture landmark detection runs on-device with zero photo uploads. Body Scans and Metrics stay local unless you allow them in Body Scans → Privacy.
          </p>
        </div>
      </details>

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
