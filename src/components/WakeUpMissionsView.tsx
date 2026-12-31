import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Bell,
  Camera,
  CheckCircle2,
  Dumbbell,
  History,
  Plus,
  Settings2,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  LevelUpState,
  WakeUpAlarm,
  WakeUpAlarmSound,
  WakeUpAlarmState,
  WakeUpBackupMissionType,
  WakeUpDayNumber,
  WakeUpDifficulty,
  WakeUpHistoryRecord,
  WakeUpMissionType,
  WakeUpSettings,
} from '../types/levelup';
import {
  computeNextAlarmTriggerMs,
  computeWakeUpStats,
  createWakeUpAlarm,
  deriveWakeUpSelectionContext,
  formatTimeUntilAlarm,
  normalizeWakeUpSettings,
  selectRandomizedMission,
  validateAlarmBeforeEnable,
  WAKEUP_BACKUP_OPTIONS,
  WAKEUP_DAY_LABELS,
  WAKEUP_DIFFICULTY_META,
  WAKEUP_MISSION_META,
  WAKEUP_SOUND_OPTIONS,
} from '../lib/wakeupEngine';
import {
  getPermissionsSnapshot,
  openSystemPermissionSettings,
  requestCameraPermission,
  requestNotificationPermission,
  type PermissionSnapshot,
} from '../lib/permissions';
import {
  getAndroidAlarmSounds,
  getNativeAlarmPermissionsStatus,
  nativePreviewAlarmSound,
  nativeStopPreviewSound,
  openAndroidExactAlarmSettings,
  type NativeAlarmPermissionsStatus,
  type NativeRingtoneItem,
} from '../lib/nativeAlarm';
import { playAlarmTone } from '../lib/sound';
import { OptionSelect } from './OptionSelect';
import { WakeUpMissionOverlay } from './WakeUpMissionOverlay';
import { SectionHeader } from './BrandMark';

interface WakeUpMissionsViewProps {
  state: LevelUpState;
  onSaveAlarm: (alarm: WakeUpAlarm) => void;
  onToggleAlarm: (alarmId: string, enabled: boolean) => void;
  onDeleteAlarm: (alarmId: string) => void;
  onUpdateSettings: (next: WakeUpSettings) => void;
  onClearHistory: () => void;
  onLogHistoryToGym: (record: WakeUpHistoryRecord) => void;
  onTestAlarmTrigger?: (alarm: WakeUpAlarm) => void;
}

type WakeUpTab = 'alarms' | 'history' | 'settings';

export const WakeUpMissionsView: React.FC<WakeUpMissionsViewProps> = ({
  state,
  onSaveAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onUpdateSettings,
  onClearHistory,
  onLogHistoryToGym,
  onTestAlarmTrigger,
}) => {
  const [tab, setTab] = useState<WakeUpTab>('alarms');
  const alarms = state.wakeUpAlarms || [];
  const history = state.wakeUpHistory || [];
  const settings = useMemo(
    () => normalizeWakeUpSettings(state.wakeUpSettings),
    [state.wakeUpSettings]
  );

  const [permSnap, setPermSnap] = useState<PermissionSnapshot | null>(null);
  const [nativeAlarmPerms, setNativeAlarmPerms] = useState<NativeAlarmPermissionsStatus | null>(null);
  const [nativeRingtones, setNativeRingtones] = useState<NativeRingtoneItem[]>([]);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewTimerRef = React.useRef<number | null>(null);

  // Editor state
  const [editingAlarm, setEditingAlarm] = useState<WakeUpAlarm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Practice mission preview overlay state
  const [previewMission, setPreviewMission] = useState<{
    alarm: WakeUpAlarm;
    mission: WakeUpMissionType;
  } | null>(null);

  const stats = useMemo(() => computeWakeUpStats(history), [history]);

  const refreshReadiness = async () => {
    const [p, np, tones] = await Promise.all([
      getPermissionsSnapshot(),
      getNativeAlarmPermissionsStatus(),
      getAndroidAlarmSounds(),
    ]);
    setPermSnap(p);
    setNativeAlarmPerms(np);
    setNativeRingtones(tones);
  };

  useEffect(() => {
    void refreshReadiness();
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      void nativeStopPreviewSound();
    };
  }, []);

  const nextScheduledSummary = useMemo(() => {
    const now = new Date();
    let bestMs: number | null = null;
    let bestAlarm: WakeUpAlarm | null = null;
    for (const a of alarms) {
      if (!a.enabled) continue;
      const ms = computeNextAlarmTriggerMs(a, now);
      if (ms && (!bestMs || ms < bestMs)) {
        bestMs = ms;
        bestAlarm = a;
      }
    }
    if (!bestMs || !bestAlarm) return null;
    return {
      alarm: bestAlarm,
      ms: bestMs,
      countdown: formatTimeUntilAlarm(bestMs),
    };
  }, [alarms]);

  const openCreateAlarm = () => {
    setFormError(null);
    setEditingAlarm(createWakeUpAlarm(settings));
  };

  const openEditAlarm = (alarm: WakeUpAlarm) => {
    setFormError(null);
    setEditingAlarm({ ...alarm, eligibleExercises: [...alarm.eligibleExercises], repeatDays: [...alarm.repeatDays] });
  };

  const handleSaveEditor = () => {
    if (!editingAlarm) return;
    const readiness = validateAlarmBeforeEnable(editingAlarm, {
      cameraPermission: permSnap?.camera || 'not_granted',
      notificationsPermission: permSnap?.notifications || 'not_granted',
      exactAlarmGranted: nativeAlarmPerms?.supported ? nativeAlarmPerms.canScheduleExactAlarms : true,
      isNativeAndroid: permSnap?.platform === 'android',
    });
    if (readiness.blockers.length > 0) {
      setFormError(readiness.blockers[0]);
      return;
    }
    const nowIso = new Date().toISOString();
    const nextTriggerAtMs = editingAlarm.enabled
      ? computeNextAlarmTriggerMs(editingAlarm) ?? undefined
      : undefined;
    const savedState: WakeUpAlarmState = editingAlarm.enabled ? 'scheduled' : 'cancelled';
    const saved: WakeUpAlarm = {
      ...editingAlarm,
      label: editingAlarm.label.trim() || 'Wake-Up Mission',
      nextTriggerAtMs,
      state: savedState,
      updatedAt: nowIso,
    };
    onSaveAlarm(saved);
    setEditingAlarm(null);
  };

  const toggleSoundPreview = async (sound: WakeUpAlarmSound, volumePct: number, soundUri?: string) => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (previewPlaying) {
      await nativeStopPreviewSound();
      setPreviewPlaying(false);
      return;
    }
    setPreviewPlaying(true);
    const playedNative = await nativePreviewAlarmSound(sound, volumePct, soundUri);
    if (!playedNative) {
      playAlarmTone(sound === 'alarm_default' ? 'bell' : sound);
    }
    previewTimerRef.current = window.setTimeout(() => {
      previewTimerRef.current = null;
      setPreviewPlaying(false);
    }, 3200);
  };

  const toggleDraftExercise = (ex: WakeUpMissionType) => {
    if (!editingAlarm) return;
    const has = editingAlarm.eligibleExercises.includes(ex);
    if (has && editingAlarm.eligibleExercises.length === 1) {
      setFormError('Keep at least one exercise enabled for Wake-Up randomization.');
      return;
    }
    setFormError(null);
    const next = has
      ? editingAlarm.eligibleExercises.filter((x) => x !== ex)
      : [...editingAlarm.eligibleExercises, ex];
    setEditingAlarm({ ...editingAlarm, eligibleExercises: next });
  };

  const toggleDraftDay = (day: WakeUpDayNumber) => {
    if (!editingAlarm) return;
    const exists = editingAlarm.repeatDays.includes(day);
    const next = exists
      ? editingAlarm.repeatDays.filter((d) => d !== day)
      : [...editingAlarm.repeatDays, day].sort((a, b) => a - b);
    setEditingAlarm({ ...editingAlarm, repeatDays: next });
  };

  const startMissionPractice = (alarm: WakeUpAlarm) => {
    const mission = selectRandomizedMission(
      alarm,
      Math.random,
      deriveWakeUpSelectionContext({
        gymSessions: state.gymSessions,
        calisthenicsLogs: state.calisthenicsLogs,
        wakeUpHistory: state.wakeUpHistory,
      })
    );
    setPreviewMission({ alarm, mission });
  };

  const isAndroid = permSnap?.platform === 'android';

  return (
    <div className="space-y-3.5 pb-20 animate-lu-rise">
      <SectionHeader
        kicker="Independent Alarm System"
        title="Wake-Up Missions"
        right={
          <div className="flex items-center gap-1 lu-plate rounded-xl p-1 self-start">
            {(
              [
                { id: 'alarms', label: 'Alarms', icon: AlarmClock },
                { id: 'history', label: 'History', icon: History },
                { id: 'settings', label: 'Settings', icon: Settings2 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        }
      />

      {/* Overview Hero Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <div className="lu-plate-elevated rounded-xl p-3.5 sm:p-4 md:col-span-2 flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-mono-num uppercase tracking-[0.08em] text-[var(--muted)]">Next Wake-Up Mission</div>
            {nextScheduledSummary ? (
              <>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="font-mono-num text-3xl font-bold text-[var(--fg)]">
                    {nextScheduledSummary.alarm.time}
                  </span>
                  <span className="text-sm font-medium text-[var(--accent-text)]">
                    {nextScheduledSummary.countdown}
                  </span>
                </div>
                <div className="text-xs text-[var(--muted)] break-words">
                  {nextScheduledSummary.alarm.label} ·{' '}
                  {nextScheduledSummary.alarm.eligibleExercises
                    .map((m) => WAKEUP_MISSION_META[m].shortLabel)
                    .join(' / ')}
                </div>
              </>
            ) : (
              <div className="text-sm text-[var(--fg)] font-medium">
                No Wake-Up alarms enabled yet
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={openCreateAlarm}
            className="min-h-[38px] px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Alarm
          </button>
        </div>

        <div className="lu-plate rounded-xl p-3.5 grid grid-cols-3 gap-2 text-center items-center">
          <div>
            <div className="font-mono-num text-xl font-bold text-emerald-400">
              {stats.completedCount}
            </div>
            <div className="text-[11px] text-[var(--muted)]">Missions</div>
          </div>
          <div>
            <div className="font-mono-num text-xl font-bold text-sky-400">
              {stats.backupCount}
            </div>
            <div className="text-[11px] text-[var(--muted)]">Backup</div>
          </div>
          <div>
            <div className="font-mono-num text-xl font-bold text-amber-400">
              {stats.emergencyCount}
            </div>
            <div className="text-[11px] text-[var(--muted)]">Emergency</div>
          </div>
        </div>
      </div>

      {tab === 'alarms' && (
        <div className="space-y-3">
          {/* Actionable permission notice only when required on Android */}
          {isAndroid && nativeAlarmPerms && !nativeAlarmPerms.canScheduleExactAlarms && (
            <div className="lu-plate rounded-xl p-3 sm:p-3.5 border border-amber-500/35 bg-amber-500/10 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-[var(--fg)] leading-relaxed">
                  Allow <strong>Alarms &amp; reminders</strong> in system settings so your Wake-Up alarms ring on time when your phone is locked.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void openAndroidExactAlarmSettings()}
                className="min-h-[34px] px-3 rounded-lg bg-amber-500 text-slate-950 font-semibold shrink-0 cursor-pointer text-xs"
              >
                Settings
              </button>
            </div>
          )}

          {isAndroid && permSnap && permSnap.notifications !== 'granted' && alarms.some((a) => a.enabled) && (
            <div className="lu-plate rounded-xl p-3 sm:p-3.5 border border-[var(--border)] bg-[var(--surface-2)]/50 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <span className="text-[var(--fg)] leading-relaxed">
                  Enable notifications to receive full-screen wake-up alerts when alarms ring.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void requestNotificationPermission().then(setPermSnap)}
                className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shrink-0 cursor-pointer text-xs"
              >
                Enable
              </button>
            </div>
          )}

          {/* Create/Edit Alarm Drawer */}
          {editingAlarm && (
            <div className="lu-surface rounded-2xl p-3.5 sm:p-4 border border-[var(--accent)]/50 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  {alarms.some((a) => a.id === editingAlarm.id) ? 'Edit Wake-Up Alarm' : 'Create Wake-Up Alarm'}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingAlarm(null)}
                  className="text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {formError && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 px-3 py-2 text-xs text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs text-[var(--muted)] block">Alarm Time</label>
                  <input
                    type="time"
                    value={editingAlarm.time}
                    onChange={(e) => setEditingAlarm({ ...editingAlarm, time: e.target.value })}
                    className="w-full sm:w-40 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] font-mono-num text-sm font-semibold text-[var(--fg)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[var(--muted)] block">Alarm Label</label>
                  <input
                    type="text"
                    value={editingAlarm.label}
                    onChange={(e) => setEditingAlarm({ ...editingAlarm, label: e.target.value })}
                    placeholder="Morning Discipline"
                    className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                  />
                </div>
              </div>

              {/* Repeat weekdays or one-time */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--muted)]">
                    Repeat Days ({editingAlarm.repeatDays.length === 0 ? 'One-Time Alarm' : `${editingAlarm.repeatDays.length} days/wk`})
                  </span>
                  {editingAlarm.repeatDays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEditingAlarm({ ...editingAlarm, repeatDays: [] })}
                      className="text-[11px] text-[var(--accent-2)] cursor-pointer"
                    >
                      Make One-Time
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WAKEUP_DAY_LABELS.map((d) => {
                    const active = editingAlarm.repeatDays.includes(d.day);
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => toggleDraftDay(d.day)}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
                        }`}
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
                {editingAlarm.repeatDays.length === 0 && (
                  <div className="pt-1">
                    <label className="text-[11px] text-[var(--muted)] block mb-1">
                      Optional Specific Date (leave blank for next occurrence of {editingAlarm.time})
                    </label>
                    <input
                      type="date"
                      value={editingAlarm.oneTimeDate || ''}
                      onChange={(e) =>
                        setEditingAlarm({
                          ...editingAlarm,
                          oneTimeDate: e.target.value || undefined,
                        })
                      }
                      className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                    />
                  </div>
                )}
              </div>

              {/* Difficulty & Backup */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <OptionSelect<WakeUpDifficulty>
                  label="Mission Difficulty"
                  title="Select Wake-Up Mission Difficulty"
                  value={editingAlarm.difficulty}
                  onChange={(val) => setEditingAlarm({ ...editingAlarm, difficulty: val })}
                  options={(Object.keys(WAKEUP_DIFFICULTY_META) as WakeUpDifficulty[]).map((k) => ({
                    value: k,
                    label: WAKEUP_DIFFICULTY_META[k].label,
                    description: `${WAKEUP_DIFFICULTY_META[k].pushupReps} push-ups · ${WAKEUP_DIFFICULTY_META[k].squatReps} squats · ${WAKEUP_DIFFICULTY_META[k].plankSeconds}s plank`,
                  }))}
                />

                <OptionSelect<WakeUpBackupMissionType>
                  label="Non-Camera Backup Mission"
                  title="Select Backup Mission"
                  value={editingAlarm.backupMissionType}
                  onChange={(val) => setEditingAlarm({ ...editingAlarm, backupMissionType: val })}
                  options={WAKEUP_BACKUP_OPTIONS}
                />
              </div>

              {/* Eligible Exercises & Custom Target Overrides */}
              <div className="space-y-2">
                <div className="text-xs text-[var(--muted)]">
                  Eligible Randomized Exercises (non-repeating selection when 2+ enabled)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['pushup', 'squat', 'plank'] as WakeUpMissionType[]).map((ex) => {
                    const enabled = editingAlarm.eligibleExercises.includes(ex);
                    const defaultVal =
                      ex === 'pushup'
                        ? WAKEUP_DIFFICULTY_META[editingAlarm.difficulty].pushupReps
                        : ex === 'squat'
                          ? WAKEUP_DIFFICULTY_META[editingAlarm.difficulty].squatReps
                          : WAKEUP_DIFFICULTY_META[editingAlarm.difficulty].plankSeconds;
                    const overrideVal =
                      ex === 'plank'
                        ? editingAlarm.plankSeconds
                        : editingAlarm.repTargets?.[ex];

                    return (
                      <div
                        key={ex}
                        className={`rounded-xl border p-3 space-y-2 ${
                          enabled
                            ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]/35'
                            : 'border-[var(--border)] bg-[var(--surface)] opacity-70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleDraftExercise(ex)}
                          className="w-full flex items-center justify-between text-left cursor-pointer"
                        >
                          <span className="text-xs font-semibold text-[var(--fg)]">
                            {WAKEUP_MISSION_META[ex].shortLabel}
                          </span>
                          <span className="text-[11px] font-medium text-[var(--accent-2)]">
                            {enabled ? 'Included' : 'Excluded'}
                          </span>
                        </button>
                        {enabled && (
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-[var(--muted)]">
                              Target ({WAKEUP_MISSION_META[ex].unit}):
                            </span>
                            <input
                              type="number"
                              min={ex === 'plank' ? 10 : 3}
                              max={ex === 'plank' ? 300 : 100}
                              placeholder={String(defaultVal)}
                              value={overrideVal ?? ''}
                              onChange={(e) => {
                                const v = e.target.value ? Number(e.target.value) : undefined;
                                if (ex === 'plank') {
                                  setEditingAlarm({ ...editingAlarm, plankSeconds: v });
                                } else {
                                  setEditingAlarm({
                                    ...editingAlarm,
                                    repTargets: {
                                      ...(editingAlarm.repTargets || {}),
                                      [ex]: v,
                                    },
                                  });
                                }
                              }}
                              className="w-16 min-h-[30px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-center text-[var(--fg)]"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Sound, Volume, Vibration, Snooze */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-2">
                  <OptionSelect<WakeUpAlarmSound>
                    label="Alarm Sound Profile"
                    title="Select Alarm Sound"
                    value={editingAlarm.sound}
                    onChange={(val) => setEditingAlarm({ ...editingAlarm, sound: val, soundUri: undefined, soundTitle: undefined })}
                    options={WAKEUP_SOUND_OPTIONS}
                  />
                  {nativeRingtones.length > 0 && (
                    <OptionSelect<string>
                      label="Or Android System Alarm Tone"
                      title="Device Alarm Ringtones"
                      value={editingAlarm.soundUri || '__preset__'}
                      onChange={(uri) => {
                        if (uri === '__preset__') {
                          setEditingAlarm({ ...editingAlarm, soundUri: undefined, soundTitle: undefined });
                        } else {
                          const found = nativeRingtones.find((r) => r.uri === uri);
                          setEditingAlarm({
                            ...editingAlarm,
                            sound: 'alarm_default',
                            soundUri: uri,
                            soundTitle: found?.title,
                          });
                        }
                      }}
                      options={[
                        { value: '__preset__', label: 'Use preset above' },
                        ...nativeRingtones.map((r) => ({ value: r.uri, label: r.title })),
                      ]}
                    />
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--muted)]">Alarm Volume ({editingAlarm.volumePct}%)</span>
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSoundPreview(
                            editingAlarm.sound,
                            editingAlarm.volumePct,
                            editingAlarm.soundUri
                          )
                        }
                        className="text-[var(--accent-2)] flex items-center gap-1 cursor-pointer"
                      >
                        {previewPlaying ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                        {previewPlaying ? 'Stop' : 'Preview'}
                      </button>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      step={5}
                      value={editingAlarm.volumePct}
                      onChange={(e) =>
                        setEditingAlarm({ ...editingAlarm, volumePct: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[var(--fg)]">Vibrate while ringing</span>
                    <button
                      type="button"
                      onClick={() => setEditingAlarm({ ...editingAlarm, vibrate: !editingAlarm.vibrate })}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                        editingAlarm.vibrate
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-2)]'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
                      }`}
                    >
                      {editingAlarm.vibrate ? 'On' : 'Off'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--fg)]">Allow Snooze</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAlarm({ ...editingAlarm, snoozeEnabled: !editingAlarm.snoozeEnabled })
                        }
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                          editingAlarm.snoozeEnabled
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-2)]'
                            : 'bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]'
                        }`}
                      >
                        {editingAlarm.snoozeEnabled ? `${editingAlarm.snoozeMinutes}m (max ${editingAlarm.maxSnoozes})` : 'Disabled'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingAlarm.enabled}
                    onChange={(e) => setEditingAlarm({ ...editingAlarm, enabled: e.target.checked })}
                    className="accent-[var(--accent)] w-4 h-4"
                  />
                  Enable alarm immediately on save
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAlarm(null)}
                    className="min-h-[36px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditor}
                    className="min-h-[36px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                  >
                    Save Alarm
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Alarm Cards */}
          {alarms.length === 0 ? (
            <div className="lu-surface rounded-2xl p-6 text-center border border-[var(--border)] space-y-2.5">
              <AlarmClock className="w-9 h-9 mx-auto text-[var(--accent-2)]" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                  No Wake-Up Alarms Created Yet
                </h3>
                <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
                  Create a dedicated Wake-Up Mission alarm with randomized push-ups, squats, or plank holds verified on-device.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateAlarm}
                className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Wake-Up Alarm
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {alarms.map((alarm) => {
                const nextMs = alarm.enabled ? computeNextAlarmTriggerMs(alarm) : null;
                const daysSummary =
                  alarm.repeatDays.length === 0
                    ? alarm.oneTimeDate
                      ? `One-time · ${alarm.oneTimeDate}`
                      : 'One-time · Next occurrence'
                    : alarm.repeatDays.length === 7
                      ? 'Every day'
                      : WAKEUP_DAY_LABELS.filter((d) => alarm.repeatDays.includes(d.day))
                          .map((d) => d.short)
                          .join(', ');

                return (
                  <div
                    key={alarm.id}
                    className={`lu-surface rounded-2xl p-3.5 sm:p-4 border transition-colors space-y-2.5 ${
                      alarm.enabled ? 'border-[var(--accent)]/40' : 'border-[var(--border)] opacity-85'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-baseline gap-2.5 flex-wrap">
                          <span className="font-mono-num text-2xl font-bold text-[var(--fg)]">
                            {alarm.time}
                          </span>
                          <span className="text-sm font-semibold text-[var(--fg)] break-words">
                            {alarm.label}
                          </span>
                          {nextMs && (
                            <span className="text-xs text-[var(--accent-2)]">
                              {formatTimeUntilAlarm(nextMs)}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--muted)]">
                          {daysSummary} · {WAKEUP_DIFFICULTY_META[alarm.difficulty].label} ·{' '}
                          {alarm.eligibleExercises
                            .map((ex) => WAKEUP_MISSION_META[ex].shortLabel)
                            .join(' / ')}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleAlarm(alarm.id, !alarm.enabled)}
                        aria-label={alarm.enabled ? 'Disable alarm' : 'Enable alarm'}
                        className={`min-w-[64px] min-h-[38px] px-3 rounded-xl text-xs font-semibold border cursor-pointer shrink-0 ${
                          alarm.enabled
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted)]'
                        }`}
                      >
                        {alarm.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]/60">
                      <button
                        type="button"
                        onClick={() => startMissionPractice(alarm)}
                        className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-[var(--accent-2)]" />
                        Practice Mission
                      </button>
                      {onTestAlarmTrigger && (
                        <button
                          type="button"
                          onClick={() => onTestAlarmTrigger(alarm)}
                          className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Bell className="w-3.5 h-3.5 text-amber-300" />
                          Test Ring
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditAlarm(alarm)}
                        className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAlarm(alarm.id)}
                        aria-label="Delete alarm"
                        className="min-h-[38px] px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-300 flex items-center gap-1 ml-auto cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Wake-Up History
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Emergency dismissals are always distinguished honestly from completed missions.
              </p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="min-h-[38px] px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-300 cursor-pointer"
              >
                Clear History
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="lu-surface rounded-2xl p-8 text-center border border-[var(--border)] text-xs text-[var(--muted)]">
              No wake-up completions or dismissals logged yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((rec) => {
                const isComplete = rec.outcome === 'mission_completed';
                const isBackup = rec.outcome === 'backup_completed';
                const outcomeLabel = isComplete
                  ? 'Mission Completed'
                  : isBackup
                    ? 'Backup Completed'
                    : 'Emergency Dismissal';

                return (
                  <div
                    key={rec.id}
                    className="lu-surface rounded-2xl p-4 border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-semibold ${
                            isComplete
                              ? 'text-emerald-400'
                              : isBackup
                                ? 'text-sky-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {outcomeLabel}
                        </span>
                        <span className="text-xs font-medium text-[var(--fg)]">
                          {rec.alarmLabel} ({rec.scheduledTime})
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {new Date(rec.completedAt).toLocaleString()} · {rec.durationSec}s
                        {rec.missionType && rec.achievedValue
                          ? ` · ${WAKEUP_MISSION_META[rec.missionType].shortLabel}: ${rec.achievedValue} ${rec.unit}`
                          : ''}
                        {rec.snoozeCount > 0 ? ` · ${rec.snoozeCount} snooze(s)` : ''}
                        {rec.emergencyReason ? ` · Note: ${rec.emergencyReason}` : ''}
                      </div>
                    </div>

                    {isComplete && !rec.loggedToGym && (
                      <button
                        type="button"
                        onClick={() => onLogHistoryToGym(rec)}
                        className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Dumbbell className="w-3.5 h-3.5 text-[var(--accent-2)]" />
                        Log to Gym
                      </button>
                    )}
                    {isComplete && rec.loggedToGym && (
                      <span className="text-[11px] text-emerald-400 shrink-0">
                        Logged to Gym
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="lu-surface rounded-2xl p-3.5 sm:p-4 border border-[var(--border)] space-y-3.5">
          <h2 className="font-display text-base font-semibold text-[var(--fg)]">
            Wake-Up Default Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <OptionSelect<WakeUpDifficulty>
              label="Default Difficulty"
              title="Default Mission Difficulty"
              value={settings.defaultDifficulty}
              onChange={(val) =>
                onUpdateSettings({
                  ...settings,
                  defaultDifficulty: val,
                  updatedAt: new Date().toISOString(),
                })
              }
              options={(Object.keys(WAKEUP_DIFFICULTY_META) as WakeUpDifficulty[]).map((k) => ({
                value: k,
                label: WAKEUP_DIFFICULTY_META[k].label,
                description: WAKEUP_DIFFICULTY_META[k].description,
              }))}
            />

            <OptionSelect<WakeUpBackupMissionType>
              label="Default Non-Camera Backup"
              title="Default Backup Mission"
              value={settings.defaultBackupMission}
              onChange={(val) =>
                onUpdateSettings({
                  ...settings,
                  defaultBackupMission: val,
                  updatedAt: new Date().toISOString(),
                })
              }
              options={WAKEUP_BACKUP_OPTIONS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[var(--border)]">
            <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
              <div>
                <div className="font-medium text-[var(--fg)]">Live Pose Skeleton Overlay</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Draws joint alignment guide during active wake-up sets
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showLivePoseSkeleton}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    showLivePoseSkeleton: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
              <div>
                <div className="font-medium text-[var(--fg)]">Voice Rep Cues</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Speaks verified rep counts out loud during camera missions
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.voiceCuesEnabled}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    voiceCuesEnabled: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
              <div>
                <div className="font-medium text-[var(--fg)]">Confirm Before Emergency Dismiss</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Prevents half-asleep accidental taps from bypassing the mission
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.requireExplicitEmergencyConfirm}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    requireExplicitEmergencyConfirm: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4 shrink-0"
              />
            </label>

            <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-between gap-2">
              <div>
                <div className="font-medium text-[var(--fg)]">Gentle Morning Warm-Up</div>
                <div className="text-[11px] text-[var(--muted)]">Countdown before camera starts</div>
              </div>
              <input
                type="number"
                min={0}
                max={15}
                value={settings.gentleWarmupSec}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    gentleWarmupSec: Math.min(15, Math.max(0, Number(e.target.value) || 0)),
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="w-16 min-h-[32px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-center text-[var(--fg)]"
              />
            </div>
          </div>
        </div>
      )}

      {previewMission && (
        <WakeUpMissionOverlay
          alarm={previewMission.alarm}
          missionType={previewMission.mission}
          settings={settings}
          isPreview
          triggeredAtIso={new Date().toISOString()}
          onComplete={() => {}}
          onSnooze={() => {}}
          onEmergencyDismiss={() => setPreviewMission(null)}
          onClosePreview={() => setPreviewMission(null)}
        />
      )}
    </div>
  );
};
