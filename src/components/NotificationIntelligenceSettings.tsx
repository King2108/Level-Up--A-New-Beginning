import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Inbox,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AppSettings,
  NotificationCategoryConfig,
  NotificationCategoryId,
  NotificationFrequency,
  NotificationIntelligenceLevel,
  NotificationIntelligenceMode,
  NotificationPreviewPrivacy,
  NotificationPriority,
  NotificationSystemSettings,
} from '../types/levelup';
import {
  MODE_DESCRIPTIONS,
  NOTIFICATION_CATEGORY_META,
  NOTIFICATION_CATEGORY_ORDER,
  buildPresetNotificationSettings,
  getEffectiveNotificationSettings,
} from '../lib/notifications';
import { isNativeApp } from '../lib/api';

interface NotificationIntelligenceSettingsProps {
  settings: AppSettings;
  unreadCount: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenCentre: () => void;
  onRunEvaluationNow: () => void;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const NotificationIntelligenceSettings: React.FC<NotificationIntelligenceSettingsProps> = ({
  settings,
  unreadCount,
  onUpdateSettings,
  onOpenCentre,
  onRunEvaluationNow,
}) => {
  const [expandedCat, setExpandedCat] = useState<NotificationCategoryId | null>(null);
  const cfg = getEffectiveNotificationSettings(settings);

  const commit = (next: NotificationSystemSettings) => {
    // Keep existing legacy toggles synchronized so nothing prior regresses
    onUpdateSettings({
      notificationSystem: next,
      achievementNotifications: next.categories.achievements.enabled,
      aiCompletionNotifications: next.categories.ai.enabled,
      quietHoursEnabled: next.respectQuietHours,
      dailyReminderEnabled: next.categories.planning.enabled,
      dailyReminderTime: next.categories.planning.preferredTime,
    });
  };

  const selectMode = (mode: NotificationIntelligenceMode) => {
    if (mode === 'custom') {
      commit({ ...cfg, mode: 'custom' });
      return;
    }
    const preset = buildPresetNotificationSettings(mode);
    commit({
      ...preset,
      weeklyReportDay: cfg.weeklyReportDay,
      weeklyReportTime: cfg.weeklyReportTime,
      monthlyReportDay: cfg.monthlyReportDay,
      monthlyReportTime: cfg.monthlyReportTime,
      previewPrivacy: cfg.previewPrivacy,
      pauseNonEssential: cfg.pauseNonEssential,
      dndEnabled: cfg.dndEnabled,
    });
  };

  const updateCategory = (
    id: NotificationCategoryId,
    patch: Partial<NotificationCategoryConfig>
  ) => {
    commit({
      ...cfg,
      mode: 'custom',
      categories: {
        ...cfg.categories,
        [id]: {
          ...cfg.categories[id],
          ...patch,
        },
      },
    });
  };

  const native = isNativeApp();

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-base font-semibold">Notification Intelligence</h3>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Control how intelligently LEVEL UP observes real progress, prevents spam, and communicates across all 12 categories.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRunEvaluationNow}
            className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-xs text-[var(--fg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" /> Check Now
          </button>
          <button
            type="button"
            onClick={onOpenCentre}
            className="min-h-[36px] px-3 rounded-lg bg-[var(--accent)] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5" /> Centre
            {unreadCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-mono-num">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mode Selector: Essential / Balanced / Proactive / Custom */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {(['essential', 'balanced', 'proactive', 'custom'] as NotificationIntelligenceMode[]).map(
          (mode) => {
            const active = cfg.mode === mode;
            const meta = MODE_DESCRIPTIONS[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => selectMode(mode)}
                className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer space-y-1 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)]/40 hover:bg-[var(--surface-2)]/80'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--fg)]">{meta.label}</div>
                <p className="text-[11px] text-[var(--muted)] leading-snug">{meta.summary}</p>
              </button>
            );
          }
        )}
      </div>

      {/* Global Controls */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-4 space-y-4">
        <div className="text-xs font-semibold text-[var(--fg)]">Global Limits, Timing & Privacy</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Max ordinary / day</span>
            <input
              type="number"
              min={1}
              max={30}
              value={cfg.maxDailyOrdinary}
              onChange={(e) => commit({ ...cfg, maxDailyOrdinary: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Max AI insights / day</span>
            <input
              type="number"
              min={0}
              max={10}
              value={cfg.maxDailyAI}
              onChange={(e) => commit({ ...cfg, maxDailyAI: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Min cooldown (min)</span>
            <input
              type="number"
              min={5}
              max={360}
              value={cfg.minCooldownMinutes}
              onChange={(e) => commit({ ...cfg, minCooldownMinutes: Math.max(5, Number(e.target.value) || 15) })}
              className="w-full min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Lock-screen privacy</span>
            <select
              value={cfg.previewPrivacy}
              onChange={(e) => commit({ ...cfg, previewPrivacy: e.target.value as NotificationPreviewPrivacy })}
              className="w-full min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
            >
              <option value="full">Full preview</option>
              <option value="title_only">Title only</option>
              <option value="private">Private (hide details)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Delivery style</span>
            <select
              value={cfg.deliveryMode}
              onChange={(e) => commit({ ...cfg, deliveryMode: e.target.value as 'immediate' | 'scheduled' })}
              className="w-full min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
            >
              <option value="immediate">Immediate</option>
              <option value="scheduled">Grouped / Scheduled</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Weekly report day</span>
            <select
              value={cfg.weeklyReportDay}
              onChange={(e) => commit({ ...cfg, weeklyReportDay: Number(e.target.value) })}
              className="w-full min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
            >
              {WEEKDAYS.map((d, idx) => (
                <option key={d} value={idx}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Weekly report time</span>
            <input
              type="time"
              value={cfg.weeklyReportTime}
              onChange={(e) => commit({ ...cfg, weeklyReportTime: e.target.value })}
              className="w-full min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)]">Monthly report day</span>
            <input
              type="number"
              min={1}
              max={28}
              value={cfg.monthlyReportDay}
              onChange={(e) => commit({ ...cfg, monthlyReportDay: Math.min(28, Math.max(1, Number(e.target.value) || 1)) })}
              className="w-full min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)]"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-5 text-xs pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.respectQuietHours}
              onChange={(e) => commit({ ...cfg, respectQuietHours: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Respect quiet hours
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.dndEnabled}
              onChange={(e) => commit({ ...cfg, dndEnabled: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Do Not Disturb (critical only)
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.pauseNonEssential}
              onChange={(e) => commit({ ...cfg, pauseNonEssential: e.target.checked })}
              className="accent-[var(--accent)]"
            />
            Pause all non-essential alerts
          </label>
        </div>
      </div>

      {/* All 12 Category Controls */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--fg)]">
          Categories ({NOTIFICATION_CATEGORY_ORDER.filter((id) => cfg.categories[id].enabled).length}/12 active)
        </div>
        <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] overflow-hidden">
          {NOTIFICATION_CATEGORY_ORDER.map((id) => {
            const meta = NOTIFICATION_CATEGORY_META[id];
            const cat = cfg.categories[id];
            const isOpen = expandedCat === id;
            return (
              <div key={id} className="bg-[var(--surface-2)]/20">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedCat(isOpen ? null : id)}
                    className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                  >
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[var(--muted)] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--muted)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--fg)] truncate">{meta.label}</div>
                      <div className="text-[11px] text-[var(--muted)] truncate">{meta.description}</div>
                    </div>
                  </button>
                  <label className="flex items-center gap-2 text-[11px] shrink-0 cursor-pointer">
                    <span className="hidden sm:inline text-[var(--muted)] font-mono-num">
                      {cat.enabled ? cat.frequency : 'off'}
                    </span>
                    <input
                      type="checkbox"
                      checked={cat.enabled}
                      onChange={(e) => updateCategory(id, { enabled: e.target.checked })}
                      className="accent-[var(--accent)]"
                    />
                  </label>
                </div>

                {isOpen && (
                  <div className="px-4 pb-3.5 pt-1 border-t border-[var(--border)]/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-[var(--surface)]/50">
                    {meta.supportsIntelligence && (
                      <label className="space-y-1">
                        <span className="text-[var(--muted)]">Intelligence</span>
                        <select
                          value={cat.intelligence}
                          onChange={(e) =>
                            updateCategory(id, {
                              intelligence: e.target.value as NotificationIntelligenceLevel,
                            })
                          }
                          className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
                        >
                          <option value="none">None</option>
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                        </select>
                      </label>
                    )}

                    <label className="space-y-1">
                      <span className="text-[var(--muted)]">Frequency</span>
                      <select
                        value={cat.frequency}
                        onChange={(e) =>
                          updateCategory(id, { frequency: e.target.value as NotificationFrequency })
                        }
                        className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
                      >
                        <option value="realtime">Realtime</option>
                        <option value="hourly">Hourly</option>
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[var(--muted)]">Preferred time</span>
                      <input
                        type="time"
                        value={cat.preferredTime}
                        onChange={(e) => updateCategory(id, { preferredTime: e.target.value })}
                        className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[var(--muted)]">Priority</span>
                      <select
                        value={cat.priority}
                        onChange={(e) =>
                          updateCategory(id, { priority: e.target.value as NotificationPriority })
                        }
                        className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
                      >
                        <option value="low">Low</option>
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </label>

                    {meta.thresholdLabel && (
                      <label className="space-y-1">
                        <span className="text-[var(--muted)]">
                          {meta.thresholdLabel} ({meta.thresholdUnit})
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={cat.minThreshold ?? 1}
                          onChange={(e) =>
                            updateCategory(id, { minThreshold: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                        />
                      </label>
                    )}

                    <label className="flex items-center gap-2 cursor-pointer pt-4">
                      <input
                        type="checkbox"
                        checked={cat.respectQuietHours}
                        onChange={(e) => updateCategory(id, { respectQuietHours: e.target.checked })}
                        className="accent-[var(--accent)]"
                      />
                      Quiet hours
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer pt-4">
                      <input
                        type="checkbox"
                        checked={cat.groupInSummary}
                        onChange={(e) => updateCategory(id, { groupInSummary: e.target.checked })}
                        className="accent-[var(--accent)]"
                      />
                      Group in summary
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Privacy & Platform Delivery Honesty Note */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3.5 flex items-start gap-2.5 text-[11px] text-[var(--muted)] leading-relaxed">
        <ShieldCheck className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            <strong className="text-[var(--fg)]">Privacy & Isolation:</strong> Secret Chamber and sensitive health logs are strictly blocked from ordinary notifications, lock-screen previews, and AI alerts.
          </p>
          <p>
            <strong className="text-[var(--fg)]">Delivery ({native ? 'Android wrapper' : 'Web / PWA'}):</strong> Foreground alerts, persistent Notification Centre history, and on-device evaluations work offline. Guaranteed closed-app/post-reboot delivery on POCO F7 / HyperOS requires native Android scheduling (e.g. <code>@capacitor/local-notifications</code> or FCM push) plus granting notification permission and unrestricted battery usage.
          </p>
        </div>
      </div>
    </section>
  );
};
