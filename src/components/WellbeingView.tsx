import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import {
  Activity,
  BarChart3,
  BatteryCharging,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartPulse,
  Info,
  Lock,
  Moon,
  RefreshCw,
  Shield,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  Users,
  Wind,
} from 'lucide-react';
import type {
  LevelUpState,
  WellbeingAppCategory,
  WellbeingConfig,
  WorkspaceType,
} from '../types/levelup';
import {
  WELLBEING_APP_CATEGORIES,
  WELLBEING_CATEGORY_META,
  clearUsageHistory,
  configureNativeBackgroundMonitor,
  createDefaultWellbeingConfig,
  fetchNativeUsageSummary,
  formatDurationMs,
  formatMinutes,
  getNativeBackgroundMonitorStatus,
  getUsagePermissionStatus,
  isNativeUsageStatsAvailable,
  mergeSnapshotIntoHistory,
  openDigitalWellbeingSettings,
  openParentalControlsSettings,
  openUsageAccessSettings,
  requestUnrestrictedBattery,
  runNativeBackgroundCheckNow,
  type BackgroundMonitorStatus,
  type UsagePermissionStatus,
} from '../lib/usageStats';
import { analyzeWellbeing } from '../lib/wellbeingIntelligence';
import { getEffectiveNotificationSettings } from '../lib/notifications';
import { todayISO } from '../lib/storage';
import { toLocalDateKey } from '../lib/streak';
import { popTabHistory, pushTabHistory, useBackInterceptor } from '../lib/backNavigation';
import { OptionSelect, type OptionSelectItem } from './OptionSelect';
import { SectionHeader } from './BrandMark';

type WellbeingTab = 'overview' | 'insights' | 'health' | 'goals' | 'recommendations' | 'controls';

interface WellbeingViewProps {
  state: LevelUpState;
  onUpdateWellbeing: (next: WellbeingConfig) => void;
  onOpenWorkspace: (type: WorkspaceType) => void;
  onOpenDiscipline: () => void;
}

const TAB_ITEMS: { id: WellbeingTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: HeartPulse },
  { id: 'insights', label: 'Screen-Time', icon: BarChart3 },
  { id: 'health', label: 'Health & Growth', icon: Wind },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'recommendations', label: 'Insights', icon: Sparkles },
  { id: 'controls', label: 'Controls & Privacy', icon: Shield },
];

const APP_CATEGORY_OPTIONS: OptionSelectItem<WellbeingAppCategory>[] =
  WELLBEING_APP_CATEGORIES.map((cat) => ({
    value: cat,
    label: WELLBEING_CATEGORY_META[cat].label,
    description: WELLBEING_CATEGORY_META[cat].description,
  }));

const BG_INTERVAL_OPTIONS: OptionSelectItem<string>[] = [
  { value: '5', label: 'Every 5 min', description: 'Fastest alerts (best with unrestricted battery)' },
  { value: '10', label: 'Every 10 min', description: 'Balanced responsiveness and low battery use' },
  { value: '15', label: 'Every 15 min', description: 'Recommended Android standard interval' },
  { value: '30', label: 'Every 30 min', description: 'Minimal background activity' },
];

export const WellbeingView: React.FC<WellbeingViewProps> = ({
  state,
  onUpdateWellbeing,
  onOpenWorkspace,
  onOpenDiscipline,
}) => {
  const [tab, setTab] = useState<WellbeingTab>('overview');
  const [tabHistory, setTabHistory] = useState<WellbeingTab[]>(['overview']);
  const [permStatus, setPermStatus] = useState<UsagePermissionStatus | null>(null);
  const [bgStatus, setBgStatus] = useState<BackgroundMonitorStatus | null>(null);
  const [bgChecking, setBgChecking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showConsentExplainer, setShowConsentExplainer] = useState(false);

  const wb: WellbeingConfig = useMemo(
    () => state.wellbeing ?? createDefaultWellbeingConfig(),
    [state.wellbeing]
  );
  const nativeSupported = isNativeUsageStatsAvailable();

  const navigateTab = useCallback((next: WellbeingTab) => {
    setTab(next);
    setTabHistory((prev) => pushTabHistory(prev, next));
  }, []);

  useBackInterceptor(tabHistory.length > 1, 20, () => {
    const popped = popTabHistory(tabHistory);
    if (!popped) return false;
    setTab(popped.target);
    setTabHistory(popped.nextStack);
    return true;
  });

  const updateWb = useCallback(
    (patch: Partial<WellbeingConfig>) => {
      onUpdateWellbeing({
        ...wb,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
    },
    [wb, onUpdateWellbeing]
  );

  const refreshPermission = useCallback(async () => {
    const [status, bg] = await Promise.all([
      getUsagePermissionStatus(),
      getNativeBackgroundMonitorStatus(),
    ]);
    setPermStatus(status);
    setBgStatus(bg);
    return status;
  }, []);

  const syncUsageData = useCallback(
    async (explicitUserAction = false) => {
      setLoading(true);
      if (explicitUserAction) setStatusMessage(null);
      try {
        const status = await refreshPermission();
        if (!status.supported) {
          if (explicitUserAction) {
            setStatusMessage(
              'Real screen-time reading requires the Android app with Usage Access enabled.'
            );
          }
          return;
        }
        if (!status.granted) {
          if (wb.trackingEnabled) {
            updateWb({ trackingEnabled: false });
          }
          if (explicitUserAction) {
            setStatusMessage(
              'Usage Access is not granted (or was revoked in Android Settings). Tracking has been paused cleanly.'
            );
          }
          return;
        }
        const res = await fetchNativeUsageSummary(7);
        if (!res.ok) {
          if (res.code === 'permission_required' && wb.trackingEnabled) {
            updateWb({ trackingEnabled: false });
          }
          if (explicitUserAction) setStatusMessage(res.message);
          return;
        }
        const nextHistory = mergeSnapshotIntoHistory(wb.dailyHistory || {}, res.snapshot);
        updateWb({
          trackingEnabled: true,
          lastSnapshot: res.snapshot,
          dailyHistory: nextHistory,
        });
        if (explicitUserAction) {
          setStatusMessage('Updated screen-time data from device.');
        }
      } finally {
        setLoading(false);
      }
    },
    [refreshPermission, updateWb, wb]
  );

  useEffect(() => {
    void refreshPermission().then((status) => {
      if (status.supported && status.granted && wb.trackingEnabled) {
        void syncUsageData(false);
      } else if (status.supported && !status.granted && wb.trackingEnabled) {
        updateWb({ trackingEnabled: false });
      }
    });

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshPermission().then((status) => {
          if (status.supported && status.granted && wb.trackingEnabled) {
            void syncUsageData(false);
          }
        });
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    let capHandle: { remove: () => Promise<void> } | null = null;
    if (nativeSupported) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void refreshPermission().then((status) => {
            if (status.supported && status.granted && wb.trackingEnabled) {
              void syncUsageData(false);
            }
          });
        }
      })
        .then((h) => {
          capHandle = h;
        })
        .catch(() => {});
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (capHandle) void capHandle.remove();
    };
    // Run on mount / native support detection only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeSupported]);

  const analysis = useMemo(() => analyzeWellbeing(state), [state]);
  const snapshot = wb.lastSnapshot;
  const maxDailyMs = Math.max(
    1,
    ...(snapshot?.dailyTotals || []).map((d) => d.totalForegroundMs),
    (wb.dailyTargetMin || 0) * 60000
  );
  const maxHourlyMs = Math.max(1, ...(snapshot?.hourlyTodayMs || [0]));

  const handleOpenUsageSettings = async () => {
    updateWb({ consentAcknowledgedAt: new Date().toISOString() });
    setShowConsentExplainer(false);
    const res = await openUsageAccessSettings();
    setStatusMessage(res.note);
  };

  const handleDisconnectTracking = () => {
    updateWb({ trackingEnabled: false });
    setStatusMessage(
      'Screen-time reading paused inside LEVEL UP. Existing stored history stays until you delete it. You can also revoke Usage Access in Android Settings.'
    );
  };

  const handleClearHistory = () => {
    onUpdateWellbeing(clearUsageHistory(wb));
    setConfirmClear(false);
    setStatusMessage('All stored screen-time history has been deleted from LEVEL UP.');
  };

  const handleActionTarget = (
    target?: 'goals' | 'insights' | 'health' | 'meditation' | 'discipline' | 'controls'
  ) => {
    if (!target) return;
    if (target === 'health') onOpenWorkspace('health');
    else if (target === 'meditation') onOpenWorkspace('meditation');
    else if (target === 'discipline') onOpenDiscipline();
    else navigateTab(target);
  };

  const usageStateLabel = !nativeSupported
    ? 'Web Preview (Android API unavailable)'
    : permStatus?.granted
    ? wb.trackingEnabled
      ? 'Connected · Reading locally'
      : 'Permission granted · Reading paused'
    : 'Permission not granted';

  const usageStateTone = !nativeSupported
    ? 'text-[var(--muted)]'
    : permStatus?.granted && wb.trackingEnabled
    ? 'text-emerald-400'
    : 'text-amber-400';

  const dailyPct =
    wb.dailyTargetMin > 0 && analysis.hasUsageData
      ? Math.min(100, Math.round((analysis.todayTotalMs / (wb.dailyTargetMin * 60000)) * 100))
      : 0;

  return (
    <div className="space-y-3.5 animate-lu-rise">
      <SectionHeader
        kicker="Digital Equilibrium"
        title="Wellbeing & Personal Growth"
        right={
          <button
            type="button"
            onClick={() => void syncUsageData(true)}
            disabled={loading}
            className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{nativeSupported ? 'Refresh Usage' : 'Check Status'}</span>
          </button>
        }
      />

      {/* Sub-navigation tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {TAB_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTab(item.id)}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[var(--accent)]' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-3.5 py-2 text-xs text-[var(--fg)] flex items-start justify-between gap-2.5"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-[var(--muted)] hover:text-[var(--fg)] text-[11px] font-medium shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------- TAB: OVERVIEW ---------------- */}
      {tab === 'overview' && (
        <div className="space-y-3.5">
          {/* Honest Real Data Connection Card */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                    Digital Wellbeing Status
                  </h3>
                  <span className={`text-[11px] font-semibold ${usageStateTone}`}>
                    {usageStateLabel}
                  </span>
                </div>
                <p className="text-xs text-[var(--muted)] leading-relaxed max-w-2xl">
                  {nativeSupported
                    ? permStatus?.granted
                      ? 'Measured locally on this device. Reported values represent accumulated app foreground activity.'
                      : 'LEVEL UP never shows placeholder screen-time numbers. Enable Usage Access to view real screen-time patterns.'
                    : 'Screen-time insights are available when running the LEVEL UP Android app with Usage Access enabled.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {nativeSupported && !permStatus?.granted && (
                  <button
                    type="button"
                    onClick={() => setShowConsentExplainer(true)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
                  >
                    Enable Usage Access
                  </button>
                )}
                {nativeSupported && permStatus?.granted && !wb.trackingEnabled && (
                  <button
                    type="button"
                    onClick={() => void syncUsageData(true)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
                  >
                    Resume Reading
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateTab('controls')}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                >
                  Controls &amp; Privacy
                </button>
              </div>
            </div>

            {showConsentExplainer && (
              <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/30 p-4 space-y-2.5 text-xs">
                <div className="font-semibold text-[var(--fg)]">Before you open Android Usage Access</div>
                <ul className="space-y-1 text-[var(--muted)] list-disc pl-4 leading-relaxed">
                  <li>LEVEL UP reads app foreground durations and event transitions strictly on this device.</li>
                  <li>LEVEL UP does not read screen content, messages, passwords, or keystrokes.</li>
                  <li>Usage history is not sent to cloud AI unless you separately enable consent in Insights.</li>
                  <li>You can pause reading, revoke permission, or delete stored history anytime.</li>
                </ul>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleOpenUsageSettings()}
                    className="min-h-[36px] px-3.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold font-medium cursor-pointer"
                  >
                    Continue to Android Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateWb({ dismissedPermissionAt: new Date().toISOString() });
                      setShowConsentExplainer(false);
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] cursor-pointer"
                  >
                    Not now
                  </button>
                </div>
              </div>
            )}

            {/* Honest Metrics Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-0.5">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--muted)]">App Foreground Today</span>
                <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                  {analysis.hasUsageData ? formatDurationMs(analysis.todayTotalMs) : '—'}
                </div>
                <span className="text-[10.5px] text-[var(--muted)] block">
                  {analysis.hasUsageData
                    ? wb.dailyTargetMin > 0
                      ? `${dailyPct}% of ${formatMinutes(wb.dailyTargetMin)} goal`
                      : 'Accumulated foreground'
                    : 'No real reading yet'}
                </span>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--muted)]">vs Recent Average</span>
                <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                  {analysis.avg7DayMs !== null
                    ? formatDurationMs(analysis.avg7DayMs)
                    : '—'}
                </div>
                <span className="text-[10.5px] text-[var(--muted)] block">
                  {analysis.trendDeltaPct !== null
                    ? `${analysis.trendDeltaPct > 0 ? '+' : ''}${analysis.trendDeltaPct}% today vs avg`
                    : `${analysis.daysWithUsage}/3 days needed`}
                </span>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--muted)]">Late-Night (23:00–05:00)</span>
                <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                  {analysis.hasUsageData && analysis.dataSource === 'events'
                    ? formatDurationMs(analysis.todayLateNightMs)
                    : '—'}
                </div>
                <span className="text-[10.5px] text-[var(--muted)] block">
                  {analysis.dataSource === 'events'
                    ? 'Recorded sessions'
                    : 'Requires active session data'}
                </span>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-0.5">
                <span className="text-[11px] text-[var(--muted)]">App Switches / Opens</span>
                <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                  {analysis.hasUsageData && analysis.launchCountAvailable
                    ? `${analysis.todaySwitchCount} / ${analysis.todayLaunchCount}`
                    : '—'}
                </div>
                <span className="text-[10.5px] text-[var(--muted)] block">
                  {analysis.launchCountAvailable
                    ? 'Measured from events'
                    : 'Unavailable on this range'}
                </span>
              </div>
            </div>

            {analysis.hasUsageData && wb.dailyTargetMin > 0 && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-[var(--muted)]">
                  <span>Daily foreground target progress</span>
                  <span className="font-mono-num">
                    {formatDurationMs(analysis.todayTotalMs)} / {formatMinutes(wb.dailyTargetMin)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${dailyPct}%`,
                      background:
                        dailyPct >= 100
                          ? '#f59e0b'
                          : 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                    }}
                  />
                </div>
              </div>
            )}

            <p className="text-[11px] text-[var(--muted)] flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Foreground time reflects active app usage recorded locally by your device.
              </span>
            </p>
          </section>

          {/* Existing Wellbeing Tools Hub (zero duplication — routes directly to real workspaces) */}
          <section className="space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
              Wellbeing &amp; Personal Growth Spaces
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  title: 'Sleep & Recovery',
                  desc:
                    analysis.avgSleepHours7d !== null
                      ? `7d avg ${analysis.avgSleepHours7d.toFixed(1)} hrs (${analysis.sleepLogDays7d} logs)`
                      : 'Log sleep, hydration & daily habits',
                  icon: Moon,
                  onClick: () => onOpenWorkspace('health'),
                },
                {
                  title: 'Meditation & Calm',
                  desc:
                    analysis.meditationSessions7d > 0
                      ? `${analysis.meditationSessions7d} session(s) · ${analysis.meditationMinutes7d} min (7d)`
                      : 'Breathing timers & quiet resets',
                  icon: Wind,
                  onClick: () => onOpenWorkspace('meditation'),
                },
                {
                  title: 'Focus & Discipline',
                  desc:
                    analysis.focusSessions7d > 0
                      ? `${analysis.focusSessions7d} focus block(s) · ${analysis.focusMinutes7d} min (7d)`
                      : 'Focus sessions & morning routine',
                  icon: Activity,
                  onClick: onOpenDiscipline,
                },
                {
                  title: 'Journal & Reflection',
                  desc: `${analysis.journalEntries7d} entry(s) logged in last 7 days`,
                  icon: BookOpen,
                  onClick: () => onOpenWorkspace('general'),
                },
                {
                  title: 'People & Moments',
                  desc: `${analysis.socialLogs7d} connection log(s) in last 7 days`,
                  icon: Users,
                  onClick: () => onOpenWorkspace('social'),
                },
                {
                  title: 'Personal Growth Pulse',
                  desc: `Study ${Math.round(analysis.studyMinutes7d / 60 * 10) / 10}h · Reading ${analysis.readingMinutes7d}m (7d)`,
                  icon: Brain,
                  onClick: () => navigateTab('health'),
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={card.onClick}
                    className="text-left rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/50 p-3.5 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className="text-xs font-semibold text-[var(--fg)]">{card.title}</span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">{card.desc}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Top 2 Grounded Recommendations Preview */}
          {analysis.recommendations.length > 0 && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Key Recommendations
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTab('recommendations')}
                  className="text-xs text-[var(--accent)] font-medium cursor-pointer"
                >
                  View all ({analysis.recommendations.length})
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {analysis.recommendations.slice(0, 2).map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-1"
                  >
                    <div className="text-xs font-semibold text-[var(--fg)]">{rec.title}</div>
                    <p className="text-[11px] text-[var(--muted)] leading-relaxed">{rec.body}</p>
                    <p className="text-[10.5px] font-mono-num text-[var(--accent-2)]">
                      {rec.evidence}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ---------------- TAB: SCREEN-TIME INSIGHTS ---------------- */}
      {tab === 'insights' && (
        <div className="space-y-3.5">
          {!analysis.hasUsageData || !snapshot ? (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 text-center space-y-2.5">
              <Smartphone className="w-8 h-8 text-[var(--muted)] mx-auto" />
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                  No real screen-time data collected yet
                </h3>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  {nativeSupported
                    ? 'Grant Usage Access in Controls & Privacy to view daily trends, hourly breakdown, and app habits.'
                    : 'App habit and screen-time insights are available when running LEVEL UP on an Android device.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTab('controls')}
                className="min-h-[36px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
              >
                Open Controls &amp; Privacy
              </button>
            </section>
          ) : (
            <>
              {/* Daily Bar Trend */}
              <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Last {snapshot.rangeDays} Days (Accumulated App Foreground)
                  </h3>
                  <span className="text-[11px] text-[var(--muted)] font-mono-num">
                    {snapshot.dailyTotals.filter((d) => d.totalForegroundMs > 0).length} active days
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
                  {snapshot.dailyTotals.map((day) => {
                    const pct = Math.max(
                      4,
                      Math.round((day.totalForegroundMs / maxDailyMs) * 100)
                    );
                    const label = day.date.slice(5);
                    return (
                      <div key={day.date} className="flex flex-col items-center gap-1.5 h-full">
                        <span className="text-[10px] font-mono-num text-[var(--muted)] truncate">
                          {day.totalForegroundMs > 0 ? formatDurationMs(day.totalForegroundMs) : '0m'}
                        </span>
                        <div className="flex-1 w-full flex items-end">
                          <div
                            className="w-full rounded-t-lg transition-all"
                            style={{
                              height: `${day.totalForegroundMs > 0 ? pct : 3}%`,
                              background:
                                day.totalForegroundMs > 0
                                  ? 'linear-gradient(180deg, var(--accent-2), var(--accent))'
                                  : 'var(--surface-2)',
                            }}
                          />
                        </div>
                        <span className="text-[10px] font-mono-num text-[var(--muted)]">
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Hourly Distribution (only when event data exists) */}
              {snapshot.dataSource === 'events' && (
                <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                      Today&apos;s Hourly Rhythm
                    </h3>
                    <span className="text-[11px] text-[var(--muted)]">
                      Local time · 00:00–23:59
                    </span>
                  </div>
                  <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-0.5 items-end h-24 pt-2">
                    {snapshot.hourlyTodayMs.map((ms, hour) => {
                      const pct = ms > 0 ? Math.max(8, Math.round((ms / maxHourlyMs) * 100)) : 4;
                      const isLate = hour >= 23 || hour < 5;
                      return (
                        <div
                          key={hour}
                          title={`${String(hour).padStart(2, '0')}:00 — ${formatDurationMs(ms)}`}
                          className="h-full flex items-end"
                        >
                          <div
                            className="w-full rounded-t-sm"
                            style={{
                              height: `${pct}%`,
                              background:
                                ms <= 0
                                  ? 'var(--surface-2)'
                                  : isLate
                                  ? '#f59e0b'
                                  : 'var(--accent)',
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-[10px] font-mono-num text-[var(--muted)]">
                    <span>00</span>
                    <span>06</span>
                    <span>12</span>
                    <span>18</span>
                    <span>23</span>
                  </div>
                </section>
              )}

              {/* User-Assigned Category Breakdown */}
              <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
                <div className="space-y-0.5">
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Usage Mix (Based Strictly on Your Labels)
                  </h3>
                  <p className="text-[11px] text-[var(--muted)]">
                    LEVEL UP never guesses whether an app is productive or distracting purely from
                    its name. Assign labels below.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {analysis.categoryBreakdown.map((item) => (
                    <div
                      key={item.category}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: item.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--fg)] leading-snug break-words">
                            {item.label}
                          </div>
                          <div className="text-[10.5px] text-[var(--muted)]">
                            {item.appCount} app(s)
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div className="text-xs font-semibold text-[var(--fg)]">
                          {formatDurationMs(item.todayMs)}
                        </div>
                        <div className="text-[10.5px] text-[var(--muted)]">{item.sharePct}%</div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* App List with User Categorization & Per-App Goal */}
              {(() => {
                const snapshotDateKey = toLocalDateKey(new Date(snapshot.collectedAt));
                const isSnapshotFromToday = snapshotDateKey === todayISO();
                const staleLabel = snapshotDateKey || 'prior day';
                return (
              <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Apps Measured ({snapshot.apps.length})
                  </h3>
                  <span className="text-[11px] text-[var(--muted)]">
                    Updated{' '}
                    {isSnapshotFromToday
                      ? new Date(snapshot.collectedAt).toLocaleTimeString()
                      : `${staleLabel} · ${new Date(snapshot.collectedAt).toLocaleTimeString()}`}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] overflow-hidden">
                  {snapshot.apps.slice(0, 30).map((app) => {
                    const assignedCat: WellbeingAppCategory =
                      wb.appCategories?.[app.packageName] || 'unclassified';
                    const appGoal = wb.perAppGoalsMin?.[app.packageName] ?? 0;
                    const usedMinToday = isSnapshotFromToday
                      ? Math.round(app.todayForegroundMs / 60000)
                      : 0;
                    return (
                      <div
                        key={app.packageName}
                        className="p-3.5 bg-[var(--surface-2)]/15 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--fg)] leading-snug break-words">
                              {app.label}
                            </span>
                            {app.isSelf && (
                              <span className="text-[10px] text-[var(--accent-2)] font-medium">
                                This app
                              </span>
                            )}
                            {isSnapshotFromToday && appGoal > 0 && usedMinToday >= appGoal && (
                              <span className="text-[10px] text-amber-400 font-semibold">
                                Goal reached
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-[var(--muted)] font-mono-num">
                            {isSnapshotFromToday
                              ? `Today ${formatDurationMs(app.todayForegroundMs)}`
                              : `Last (${staleLabel}) ${formatDurationMs(app.todayForegroundMs)}`}{' '}
                            · {snapshot.rangeDays}d {formatDurationMs(app.totalForegroundMs)}
                            {snapshot.launchCountSource === 'events'
                              ? ` · ${app.todayLaunchCount} open(s) ${isSnapshotFromToday ? 'today' : `on ${staleLabel}`}`
                              : ''}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <OptionSelect
                            value={assignedCat}
                            options={APP_CATEGORY_OPTIONS}
                            title={`Categorise ${app.label}`}
                            fitContent
                            onChange={(val) =>
                              updateWb({
                                appCategories: {
                                  ...wb.appCategories,
                                  [app.packageName]: val,
                                },
                              })
                            }
                            triggerClassName="min-h-[32px] text-xs"
                          />
                          <label className="flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
                            <span>Goal</span>
                            <input
                              type="number"
                              min={0}
                              max={720}
                              value={appGoal || ''}
                              placeholder="off"
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                const parsed = Number(raw);
                                const nextGoals = { ...(wb.perAppGoalsMin || {}) };
                                if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
                                  delete nextGoals[app.packageName];
                                } else {
                                  nextGoals[app.packageName] = Math.min(
                                    720,
                                    Math.round(parsed)
                                  );
                                }
                                updateWb({ perAppGoalsMin: nextGoals });
                              }}
                              className="w-16 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)]"
                            />
                            <span>m</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
                );
              })()}
            </>
          )}
        </div>
      )}

      {/* ---------------- TAB: HEALTH & GROWTH ---------------- */}
      {tab === 'health' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Moon className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Sleep &amp; Recovery (Last 7 Days)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('health')}
                  className="text-xs text-[var(--accent)] font-medium cursor-pointer"
                >
                  Open Health
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3">
                  <span className="text-[11px] text-[var(--muted)]">Avg Sleep</span>
                  <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                    {analysis.avgSleepHours7d !== null ? `${analysis.avgSleepHours7d}h` : '—'}
                  </div>
                  <span className="text-[10.5px] text-[var(--muted)]">
                    {analysis.sleepLogDays7d} day(s) logged
                  </span>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3">
                  <span className="text-[11px] text-[var(--muted)]">Avg Hydration</span>
                  <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                    {analysis.avgWaterGlasses7d !== null ? `${analysis.avgWaterGlasses7d}` : '—'}
                  </div>
                  <span className="text-[10.5px] text-[var(--muted)]">glasses / day logged</span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wind className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Mental Wellbeing &amp; Calm (Last 7 Days)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('meditation')}
                  className="text-xs text-[var(--accent)] font-medium cursor-pointer"
                >
                  Open Breathing
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3">
                  <span className="text-[11px] text-[var(--muted)]">Meditation</span>
                  <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                    {analysis.meditationMinutes7d}m
                  </div>
                  <span className="text-[10.5px] text-[var(--muted)]">
                    {analysis.meditationSessions7d} session(s)
                  </span>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3">
                  <span className="text-[11px] text-[var(--muted)]">Journal Entries</span>
                  <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                    {analysis.journalEntries7d}
                  </div>
                  <span className="text-[10.5px] text-[var(--muted)]">saved reflections</span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Personal Growth &amp; Focus (Last 7 Days)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onOpenDiscipline}
                  className="text-xs text-[var(--accent)] font-medium cursor-pointer"
                >
                  Open Discipline
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-2.5">
                  <span className="text-[10.5px] text-[var(--muted)]">Focus</span>
                  <div className="font-mono-num text-lg font-semibold text-[var(--fg)]">
                    {analysis.focusMinutes7d}m
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-2.5">
                  <span className="text-[10.5px] text-[var(--muted)]">Study</span>
                  <div className="font-mono-num text-lg font-semibold text-[var(--fg)]">
                    {(analysis.studyMinutes7d / 60).toFixed(1)}h
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-2.5">
                  <span className="text-[10.5px] text-[var(--muted)]">Reading</span>
                  <div className="font-mono-num text-lg font-semibold text-[var(--fg)]">
                    {analysis.readingMinutes7d}m
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--accent)]" />
                  <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                    Relationships &amp; Daily Habits
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace('social')}
                  className="text-xs text-[var(--accent)] font-medium cursor-pointer"
                >
                  Open Social
                </button>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {analysis.socialLogs7d} meaningful connection log(s) saved in the last 7 days.
                Real-life rest, movement, and conversations balance digital routines far better than
                strict app timers alone.
              </p>
              <button
                type="button"
                onClick={() => onOpenWorkspace('general')}
                className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-xs text-[var(--fg)] cursor-pointer"
              >
                Open Journal &amp; Reflection
              </button>
            </section>
          </div>
        </div>
      )}

      {/* ---------------- TAB: GOALS & ROUTINES ---------------- */}
      {tab === 'goals' && (
        <div className="space-y-3.5">
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                Personal Digital-Wellbeing Targets
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Self-management goals stored locally inside LEVEL UP. They guide gentle nudges and
                reviews without locking or blocking other apps on your phone.
              </p>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--muted)] font-medium block">
                  Daily foreground goal (min, 0 = off)
                </span>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={wb.dailyTargetMin}
                  onChange={(e) => {
                    const n = Math.round(Number(e.target.value));
                    if (Number.isFinite(n)) {
                      updateWb({ dailyTargetMin: Math.max(0, Math.min(1440, n)) });
                    }
                  }}
                  className="w-24 min-h-[36px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 font-mono-num text-[var(--fg)] text-center block"
                />
                <span className="text-[10.5px] text-[var(--muted)] block">
                  {wb.dailyTargetMin > 0 ? formatMinutes(wb.dailyTargetMin) : 'Disabled'}
                </span>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--muted)] font-medium block">
                  Break reminder (min, 0 = off)
                </span>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={wb.breakReminderMin}
                  onChange={(e) => {
                    const n = Math.round(Number(e.target.value));
                    if (Number.isFinite(n)) {
                      updateWb({ breakReminderMin: Math.max(0, Math.min(240, n)) });
                    }
                  }}
                  className="w-24 min-h-[36px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 font-mono-num text-[var(--fg)] text-center block"
                />
                <span className="text-[10.5px] text-[var(--muted)] block">
                  Used for gentle offline pause cues
                </span>
              </label>

              <label className="space-y-1">
                <span className="text-[var(--muted)] font-medium block">
                  Evening wind-down starts at
                </span>
                <input
                  type="time"
                  value={wb.eveningWindDownStart}
                  onChange={(e) => {
                    if (/^\d{2}:\d{2}$/.test(e.target.value)) {
                      updateWb({ eveningWindDownStart: e.target.value });
                    }
                  }}
                  className="w-32 min-h-[36px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 font-mono-num text-[var(--fg)] block"
                />
                <span className="text-[10.5px] text-[var(--muted)] block">
                  Respects quiet hours &amp; global caps
                </span>
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
              <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                Weekly Review Snapshot
              </h3>
            </div>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              {analysis.weeklySummaryLine}
            </p>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                onClick={onOpenDiscipline}
                className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
              >
                Start a Focus Session
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspace('meditation')}
                className="min-h-[36px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
              >
                Evening Breathing Reset
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ---------------- TAB: AI RECOMMENDATIONS ---------------- */}
      {tab === 'recommendations' && (
        <div className="space-y-4">
          {/* Separate Explicit Cloud AI Consent Toggle (OFF by default) */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Lock className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-[var(--fg)]">
                  Include summarised screen-time context in LEVEL UP AI prompts
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  Off by default. Local recommendations below always work privately on your device
                  with zero cloud sharing. Only enable this if you want LEVEL UP AI chat to see
                  concise daily totals and your self-labelled category mix. Secret Chamber data is
                  always excluded.
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium shrink-0 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={wb.aiShareUsageData}
                onChange={(e) => updateWb({ aiShareUsageData: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span>{wb.aiShareUsageData ? 'Enabled' : 'Off (private)'}</span>
            </label>
          </section>

          <div className="space-y-3">
            {analysis.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {rec.tone === 'positive' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : rec.tone === 'gentle' ? (
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <Info className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    )}
                    <h4 className="text-sm font-semibold text-[var(--fg)]">{rec.title}</h4>
                  </div>
                  {rec.actionLabel && rec.actionTarget && (
                    <button
                      type="button"
                      onClick={() => handleActionTarget(rec.actionTarget)}
                      className="text-xs font-medium text-[var(--accent)] cursor-pointer shrink-0"
                    >
                      {rec.actionLabel}
                    </button>
                  )}
                </div>
                <p className="text-xs text-[var(--muted)] leading-relaxed">{rec.body}</p>
                <p className="text-[10.5px] font-mono-num text-[var(--accent-2)]">
                  Evidence: {rec.evidence}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- TAB: CONTROLS & PRIVACY ---------------- */}
      {tab === 'controls' && (
        <div className="space-y-3">
          {/* Usage Access Permission & Local Storage Control */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                Android Screen-Time Data &amp; Consent
              </h3>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                Status: <strong className={usageStateTone}>{usageStateLabel}</strong>. All
                screen-time records remain private and stored on your device unless you
                explicitly choose to share summaries with your assistant.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {nativeSupported && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleOpenUsageSettings()}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Usage Access Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void syncUsageData(true)}
                    disabled={loading}
                    className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer disabled:opacity-60"
                  >
                    Refresh &amp; Read Usage
                  </button>
                </>
              )}
              {wb.trackingEnabled && (
                <button
                  type="button"
                  onClick={handleDisconnectTracking}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-amber-400 cursor-pointer"
                >
                  Pause / Disconnect Reading
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[var(--muted)]">
                Stored days: <strong className="font-mono-num text-[var(--fg)]">{Object.keys(wb.dailyHistory || {}).length}</strong>
              </div>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[36px] px-3 rounded-lg border border-red-500/40 text-red-400 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Stored Usage History</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--muted)]">Delete all saved usage records?</span>
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="min-h-[34px] px-3 rounded-lg bg-red-500 text-white font-medium cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] text-[var(--fg)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Background Monitoring (Runs While LEVEL UP Is Closed) */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <BatteryCharging className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                    Background Monitoring (While Closed)
                  </h3>
                  <span
                    className={`text-[11px] font-semibold ${
                      !nativeSupported
                        ? 'text-[var(--muted)]'
                        : bgStatus?.active
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {!nativeSupported
                      ? 'Android app only'
                      : bgStatus?.active
                      ? 'Active'
                      : 'Paused'}
                  </span>
                </div>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  Polls Usage Access in the background via Android AlarmManager + WorkManager so
                  daily targets, per-app limits, wind-down, trend, and late-night alerts fire even
                  when LEVEL UP is closed.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium shrink-0 cursor-pointer pt-0.5">
                <input
                  type="checkbox"
                  checked={wb.backgroundMonitorEnabled !== false}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    const nextWb: WellbeingConfig = {
                      ...wb,
                      backgroundMonitorEnabled: enabled,
                      updatedAt: new Date().toISOString(),
                    };
                    onUpdateWellbeing(nextWb);
                    if (nativeSupported) {
                      const eff = getEffectiveNotificationSettings(state.settings);
                      void configureNativeBackgroundMonitor({
                        config: nextWb,
                        notificationsEnabled: Boolean(
                          eff.categories.wellbeing?.enabled !== false && !eff.dndEnabled && !eff.pauseNonEssential
                        ),
                        quietHoursEnabled: Boolean(eff.respectQuietHours),
                        quietStart: state.settings.quietStart || '22:30',
                        quietEnd: state.settings.quietEnd || '06:30',
                      }).then(setBgStatus);
                    }
                  }}
                  className="accent-[var(--accent)]"
                />
                <span>{wb.backgroundMonitorEnabled !== false ? 'On' : 'Off'}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-1">
                <div className="text-[11px] text-[var(--muted)]">Battery Restriction</div>
                <div
                  className={`font-semibold ${
                    !nativeSupported
                      ? 'text-[var(--muted)]'
                      : bgStatus?.batteryUnrestricted
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                >
                  {!nativeSupported
                    ? 'Checked on Android'
                    : bgStatus?.batteryUnrestricted
                    ? 'Unrestricted (optimal)'
                    : 'Optimized / Restricted'}
                </div>
                {nativeSupported && bgStatus && !bgStatus.batteryUnrestricted && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await requestUnrestrictedBattery();
                      setStatusMessage(res.note);
                      window.setTimeout(() => void refreshPermission(), 600);
                    }}
                    className="mt-1 min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Allow Unrestricted Battery</span>
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 space-y-1.5">
                <OptionSelect
                  label="Check Frequency"
                  title="Background Check Frequency"
                  value={String(wb.backgroundCheckIntervalMin ?? 15)}
                  options={BG_INTERVAL_OPTIONS}
                  onChange={(val) => {
                    const interval = Math.max(5, Math.min(60, Math.round(Number(val) || 15)));
                    const nextWb: WellbeingConfig = {
                      ...wb,
                      backgroundCheckIntervalMin: interval,
                      updatedAt: new Date().toISOString(),
                    };
                    onUpdateWellbeing(nextWb);
                    if (nativeSupported) {
                      const eff = getEffectiveNotificationSettings(state.settings);
                      void configureNativeBackgroundMonitor({
                        config: nextWb,
                        notificationsEnabled: Boolean(
                          eff.categories.wellbeing?.enabled !== false && !eff.dndEnabled && !eff.pauseNonEssential
                        ),
                        quietHoursEnabled: Boolean(eff.respectQuietHours),
                        quietStart: state.settings.quietStart || '22:30',
                        quietEnd: state.settings.quietEnd || '06:30',
                      }).then(setBgStatus);
                    }
                  }}
                  triggerClassName="min-h-[34px] text-xs"
                />
              </div>
            </div>

            {nativeSupported && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--muted)]">
                <span className="font-mono-num">
                  {bgStatus?.lastCheckMs
                    ? `Last checked ${new Date(bgStatus.lastCheckMs).toLocaleTimeString()} · ${formatDurationMs(bgStatus.lastTodayMs)} today`
                    : 'No background check recorded yet'}
                  {bgStatus?.lastAlertTitle ? ` · Last alert: ${bgStatus.lastAlertTitle}` : ''}
                </span>
                <button
                  type="button"
                  disabled={bgChecking}
                  onClick={async () => {
                    setBgChecking(true);
                    try {
                      const res = await runNativeBackgroundCheckNow();
                      setBgStatus(res);
                      if (res.ran) {
                        setStatusMessage(
                          `Background check ran (${formatDurationMs(res.todayTotalMs)} today, ${res.alertsSent} alert(s) sent${res.reason !== 'ok' ? `, status: ${res.reason}` : ''}).`
                        );
                      } else {
                        setStatusMessage(
                          res.reason === 'permission_required'
                            ? 'Grant Usage Access first so background checks can read screen time.'
                            : 'Enable screen-time reading & background monitoring to run checks.'
                        );
                      }
                    } finally {
                      setBgChecking(false);
                    }
                  }}
                  className="min-h-[32px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer disabled:opacity-60"
                >
                  {bgChecking ? 'Checking…' : 'Test Check Now'}
                </button>
              </div>
            )}
          </section>

          {/* Honest Parental Controls & Android OS Shortcuts */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[var(--accent)]" />
                <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                  Parental Controls &amp; Device-Level Limits
                </h3>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                <strong>Important honesty note:</strong> LEVEL UP does <strong>not</strong> include
                OS-level parental controls, does <strong>not</strong> block other apps directly,
                does <strong>not</strong> monitor another person&apos;s device silently, and does
                <strong> not</strong> replace Google Family Link.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 sm:p-3.5 space-y-2">
                <div className="font-semibold text-[var(--fg)]">
                  A. Android OS-Level Controls (External)
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  For hard app timers, bedtime locks, content filters, or supervising a child&apos;s
                  device, use Android&apos;s built-in Digital Wellbeing or Google Family Link.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await openDigitalWellbeingSettings();
                      setStatusMessage(res.note);
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Digital Wellbeing</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await openParentalControlsSettings();
                      setStatusMessage(res.note);
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Family Link / Parental Controls</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3 sm:p-3.5 space-y-2">
                <div className="font-semibold text-[var(--fg)]">
                  B. Personal Self-Management in LEVEL UP
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  Your daily targets, per-app goals, break cues, evening wind-down window, and
                  Discipline focus sessions are purely optional self-accountability tools inside
                  LEVEL UP. We intentionally do not request Accessibility Services or Device Admin.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTab('goals')}
                  className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] cursor-pointer"
                >
                  Edit Personal Goals
                </button>
              </div>
            </div>
          </section>

          {/* Privacy Guarantee */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-4 flex items-start gap-2.5 text-[11px] text-[var(--muted)] leading-relaxed">
            <Lock className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
            <p>
              <strong className="text-[var(--fg)]">Secret Chamber Isolation:</strong> Wellbeing
              insights, screen-time history, notifications, and AI recommendations never read or
              reference Secret Chamber or Urge Control records. Notifications respect quiet hours
              and never restrict access to Wellbeing workspaces.
            </p>
          </section>
        </div>
      )}
    </div>
  );
};
