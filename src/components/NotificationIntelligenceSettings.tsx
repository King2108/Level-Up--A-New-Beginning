import React, { useEffect, useState } from 'react';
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
import {
  getPermissionsSnapshot,
  hasDismissedNotificationPrompt,
  markNotificationPromptDismissed,
  openSystemPermissionSettings,
  requestNotificationPermission,
  type PermissionSnapshot,
} from '../lib/permissions';
import { OptionSelect, type OptionSelectItem } from './OptionSelect';
import { PermissionDialog } from './PermissionDialog';

interface NotificationIntelligenceSettingsProps {
  settings: AppSettings;
  unreadCount: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenCentre: () => void;
  onRunEvaluationNow: () => void;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const INTELLIGENCE_OPTIONS: OptionSelectItem<NotificationIntelligenceLevel>[] = [
  { value: 'none', label: 'None', description: 'Only explicit reminders and scheduled times.' },
  { value: 'low', label: 'Low', description: 'Simple alerts with minimal pattern checks.' },
  { value: 'medium', label: 'Medium', description: 'Balanced milestone and consistency recognition.' },
  { value: 'high', label: 'High', description: 'Full context-aware insights and smart nudges.' },
];

const FREQUENCY_OPTIONS: OptionSelectItem<NotificationFrequency>[] = [
  { value: 'realtime', label: 'Realtime', description: 'As soon as relevant events happen.' },
  { value: 'hourly', label: 'Hourly', description: 'Checked at most once per hour.' },
  { value: 'daily', label: 'Daily', description: 'Delivered once per day near preferred time.' },
  { value: 'weekly', label: 'Weekly', description: 'Once a week summary or nudge.' },
  { value: 'monthly', label: 'Monthly', description: 'Monthly rollup and reflection.' },
];

const PRIORITY_OPTIONS: OptionSelectItem<NotificationPriority>[] = [
  { value: 'low', label: 'Low', description: 'Quiet, easy to group into summaries.' },
  { value: 'normal', label: 'Normal', description: 'Standard reminder priority.' },
  { value: 'high', label: 'High', description: 'Important milestones and deadlines.' },
  { value: 'critical', label: 'Critical', description: 'Allowed even in Do Not Disturb mode.' },
];

const PRIVACY_OPTIONS: OptionSelectItem<NotificationPreviewPrivacy>[] = [
  { value: 'full', label: 'Full preview', description: 'Show title and message details.' },
  { value: 'title_only', label: 'Title only', description: 'Hide body text on the lock screen.' },
  { value: 'private', label: 'Private', description: 'Show only a generic update notice.' },
];

const DELIVERY_OPTIONS: OptionSelectItem<'immediate' | 'scheduled'>[] = [
  { value: 'immediate', label: 'Immediate', description: 'Send right when triggered.' },
  { value: 'scheduled', label: 'Grouped / Scheduled', description: 'Batch ordinary alerts cleanly.' },
];

const WEEKDAY_OPTIONS: OptionSelectItem<string>[] = WEEKDAYS.map((d, idx) => ({
  value: String(idx),
  label: d,
}));

function DraftNumberInput({
  value,
  min,
  max,
  onCommit,
  className,
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  className: string;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitValue = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      setDraft(String(value));
      return;
    }
    const parsed = Math.round(Number(trimmed));
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '') return;
        const parsed = Math.round(Number(raw));
        if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
          onCommit(parsed);
        }
      }}
      onBlur={() => commitValue(draft)}
      className={className}
    />
  );
}

export const NotificationIntelligenceSettings: React.FC<NotificationIntelligenceSettingsProps> = ({
  settings,
  unreadCount,
  onUpdateSettings,
  onOpenCentre,
  onRunEvaluationNow,
}) => {
  const [expandedCat, setExpandedCat] = useState<NotificationCategoryId | null>(null);
  const [permPromptOpen, setPermPromptOpen] = useState(false);
  const [permSnap, setPermSnap] = useState<PermissionSnapshot | null>(null);
  const cfg = getEffectiveNotificationSettings(settings);
  const totalCategories = NOTIFICATION_CATEGORY_ORDER.length;
  const activeCategoriesCount = NOTIFICATION_CATEGORY_ORDER.filter(
    (id) => cfg.categories[id]?.enabled
  ).length;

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
      deliveryMode: cfg.deliveryMode,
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
    if (patch.enabled === true && !hasDismissedNotificationPrompt()) {
      void getPermissionsSnapshot().then((snap) => {
        setPermSnap(snap);
        if (snap.notifications === 'not_granted') {
          setPermPromptOpen(true);
        }
      });
    }
  };

  const native = isNativeApp();

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-base font-semibold">Notification Intelligence</h3>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Control how intelligently LEVEL UP observes real progress, prevents spam, and communicates across all {totalCategories} categories.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRunEvaluationNow}
            className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-2)] text-xs text-[var(--fg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" /> Check Now
          </button>
          <button
            type="button"
            onClick={onOpenCentre}
            className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5" /> Centre
            {unreadCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-black/15 text-[10px] font-mono-num">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mode Selector: Essential / Balanced / Proactive / Custom */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {(['essential', 'balanced', 'proactive', 'custom'] as NotificationIntelligenceMode[]).map(
          (mode) => {
            const active = cfg.mode === mode;
            const meta = MODE_DESCRIPTIONS[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => selectMode(mode)}
                className={`text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-0.5 ${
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
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3.5 space-y-3">
        <div className="text-xs font-semibold text-[var(--fg)]">Global Limits, Timing & Privacy</div>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--muted)] block">Max ordinary / day (1–30)</span>
            <DraftNumberInput
              min={1}
              max={30}
              value={cfg.maxDailyOrdinary}
              onCommit={(val) => commit({ ...cfg, maxDailyOrdinary: val })}
              className="w-20 min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)] block">Max AI insights / day (0–10)</span>
            <DraftNumberInput
              min={0}
              max={10}
              value={cfg.maxDailyAI}
              onCommit={(val) => commit({ ...cfg, maxDailyAI: val })}
              className="w-20 min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)] block">Min cooldown (5–360m)</span>
            <DraftNumberInput
              min={5}
              max={360}
              value={cfg.minCooldownMinutes}
              onCommit={(val) => commit({ ...cfg, minCooldownMinutes: val })}
              className="w-20 min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-[var(--fg)]"
            />
          </label>
          <OptionSelect
            label="Lock-screen privacy"
            title="Lock-Screen Privacy"
            value={cfg.previewPrivacy}
            options={PRIVACY_OPTIONS}
            onChange={(val) => commit({ ...cfg, previewPrivacy: val })}
            fitContent
          />
        </div>

        <div className="flex flex-wrap items-end gap-3 text-xs">
          <OptionSelect
            label="Delivery style"
            title="Delivery Style"
            value={cfg.deliveryMode}
            options={DELIVERY_OPTIONS}
            onChange={(val) => commit({ ...cfg, deliveryMode: val })}
            fitContent
          />
          <OptionSelect
            label="Weekly report day"
            title="Weekly Report Day"
            value={String(cfg.weeklyReportDay)}
            options={WEEKDAY_OPTIONS}
            onChange={(val) => commit({ ...cfg, weeklyReportDay: Number(val) })}
            fitContent
          />
          <label className="space-y-1">
            <span className="text-[var(--muted)] block">Weekly report time</span>
            <input
              type="time"
              value={cfg.weeklyReportTime}
              onChange={(e) => commit({ ...cfg, weeklyReportTime: e.target.value })}
              className="w-32 min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--muted)] block">Monthly day (1–28)</span>
            <DraftNumberInput
              min={1}
              max={28}
              value={cfg.monthlyReportDay}
              onCommit={(val) => commit({ ...cfg, monthlyReportDay: val })}
              className="w-20 min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-[var(--fg)]"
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

      {/* Category Controls */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--fg)]">
          Categories ({activeCategoriesCount}/{totalCategories} active)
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
                      <div className="text-xs font-semibold text-[var(--fg)] leading-snug break-words">{meta.label}</div>
                      <div className="text-[11px] text-[var(--muted)] leading-snug break-words mt-0.5">{meta.description}</div>
                      {id === 'wellbeing' && (
                        <div className="text-[10.5px] text-[var(--accent-2)] mt-0.5">
                          Optional alerts only — Wellbeing &amp; Personal Growth tools are always accessible regardless of this toggle.
                        </div>
                      )}
                    </div>
                  </button>
                  <label className="flex items-center gap-2 text-[11px] shrink-0 cursor-pointer">
                    <span className="hidden sm:inline text-[var(--muted)] font-mono-num">
                      {cat.enabled
                        ? meta.supportsIntelligence
                          ? `${cat.frequency} · AI ${cat.intelligence}`
                          : cat.frequency
                        : 'off'}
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
                  <div className="px-3.5 pb-3 pt-1.5 border-t border-[var(--border)]/60 flex flex-wrap items-end gap-3 text-xs bg-[var(--surface)]/50">
                    {meta.supportsIntelligence && (
                      <OptionSelect
                        label="Intelligence"
                        title={`${meta.label} — Intelligence`}
                        value={cat.intelligence}
                        options={INTELLIGENCE_OPTIONS}
                        onChange={(val) => updateCategory(id, { intelligence: val })}
                        fitContent
                        triggerClassName="min-h-[34px] bg-[var(--surface-2)]/60"
                      />
                    )}

                    <OptionSelect
                      label="Frequency"
                      title={`${meta.label} — Frequency`}
                      value={cat.frequency}
                      options={FREQUENCY_OPTIONS}
                      onChange={(val) => updateCategory(id, { frequency: val })}
                      fitContent
                      triggerClassName="min-h-[34px] bg-[var(--surface-2)]/60"
                    />

                    <label className="space-y-1">
                      <span className="text-[var(--muted)] block">Preferred time</span>
                      <input
                        type="time"
                        value={cat.preferredTime}
                        onChange={(e) => updateCategory(id, { preferredTime: e.target.value })}
                        className="w-32 min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                      />
                    </label>

                    <OptionSelect
                      label="Priority"
                      title={`${meta.label} — Priority`}
                      value={cat.priority}
                      options={PRIORITY_OPTIONS}
                      onChange={(val) => updateCategory(id, { priority: val })}
                      fitContent
                      triggerClassName="min-h-[34px] bg-[var(--surface-2)]/60"
                    />

                    {meta.thresholdLabel && (
                      <label className="space-y-1">
                        <span className="text-[var(--muted)] block">
                          {meta.thresholdLabel} ({meta.thresholdUnit})
                        </span>
                        <DraftNumberInput
                          min={1}
                          max={365}
                          value={cat.minThreshold ?? 1}
                          onCommit={(val) => updateCategory(id, { minThreshold: val })}
                          className="w-20 min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-center text-[var(--fg)]"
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

                    <label className="flex flex-col justify-center gap-0.5 cursor-pointer pt-2">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={cat.groupInSummary}
                          onChange={(e) => updateCategory(id, { groupInSummary: e.target.checked })}
                          className="accent-[var(--accent)]"
                        />
                        Group in summary
                      </span>
                      <span className="text-[10px] text-[var(--muted)] pl-5">
                        Used with Grouped / Scheduled delivery
                      </span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Privacy & Delivery Summary */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3.5 flex items-start gap-2.5 text-[11px] text-[var(--muted)] leading-relaxed">
        <ShieldCheck className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            <strong className="text-[var(--fg)]">Privacy &amp; Isolation:</strong> Secret Chamber and sensitive health logs are always excluded from ordinary notifications, lock-screen previews, and AI alerts.
          </p>
          <p>
            <strong className="text-[var(--fg)]">Delivery:</strong> Alerts appear while LEVEL UP is open and stay saved inside your Notification Centre offline.
            {native
              ? ' Manage notification and battery permissions in Settings → Permissions & Privacy for more reliable background alerts.'
              : ' Allow browser notifications to receive alerts while your browser is active.'}
          </p>
        </div>
      </div>

      <PermissionDialog
        open={permPromptOpen}
        title="Enable Notifications"
        description="Allow notifications so LEVEL UP can deliver your reminders, streak milestones, achievements, and scheduled reports."
        accessLevel="Standard notification permission. Quiet hours, Do Not Disturb, and category switches are always respected."
        deniedNote="If you choose Not now, alerts will still be saved inside your in-app Notification Centre."
        isSettingsFallback={permSnap?.notifications === 'permanently_denied'}
        onConfirm={() => {
          setPermPromptOpen(false);
          markNotificationPromptDismissed();
          void requestNotificationPermission();
        }}
        onCancel={() => {
          setPermPromptOpen(false);
          markNotificationPromptDismissed();
        }}
        onOpenSettings={() => {
          setPermPromptOpen(false);
          void openSystemPermissionSettings('notifications');
        }}
      />
    </section>
  );
};
