import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BellOff,
  CheckCheck,
  Clock,
  Inbox,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  NotificationActionDescriptor,
  NotificationCategoryId,
  NotificationDismissalStat,
  NotificationRecord,
  TaskItem,
} from '../types/levelup';
import { NOTIFICATION_CATEGORY_META } from '../lib/notifications';

interface NotificationCentreModalProps {
  records: NotificationRecord[];
  tasks?: TaskItem[];
  dismissStats: Record<string, NotificationDismissalStat>;
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDismiss: (record: NotificationRecord) => void;
  onAction: (record: NotificationRecord, action: NotificationActionDescriptor) => void;
  onClearHistory: () => void;
  onMuteCategory: (category: NotificationCategoryId) => void;
  onKeepCategory: (category: NotificationCategoryId) => void;
}

type FilterTab = 'all' | 'unread' | 'reminder' | 'achievement' | 'insight' | 'system';

export const NotificationCentreModal: React.FC<NotificationCentreModalProps> = ({
  records,
  tasks = [],
  dismissStats,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
  onAction,
  onClearHistory,
  onMuteCategory,
  onKeepCategory,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const unreadCount = useMemo(
    () => records.filter((r) => !r.read && !r.dismissed).length,
    [records]
  );

  const muteSuggestions = useMemo(
    () => Object.values(dismissStats).filter((s) => s.mutedSuggested),
    [dismissStats]
  );

  const filtered = useMemo(() => {
    const nowMs = Date.now();
    return records.filter((r) => {
      if (r.snoozedUntil && Date.parse(r.snoozedUntil) > nowMs) return false;
      if (filter === 'unread') return !r.read && !r.dismissed;
      if (filter === 'reminder') return r.kind === 'reminder';
      if (filter === 'achievement') return r.kind === 'achievement';
      if (filter === 'insight') return r.kind === 'observation' || r.kind === 'suggestion';
      if (filter === 'system') return r.kind === 'critical' || r.category === 'system';
      return true;
    });
  }, [records, filter]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center px-0 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[env(safe-area-inset-bottom,0px)] sm:pb-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-0.75rem)] rounded-t-2xl sm:rounded-2xl lu-plate-elevated flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent-text)] shrink-0">
              <Inbox className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                Notification Centre
              </h2>
              <p className="text-[11px] text-[var(--muted)]">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'} · separate from your activity history
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface-2)] text-[11px] text-[var(--fg)] flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Read all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Notification Centre"
              className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="px-4 pt-2.5 pb-2 border-b border-[var(--border)] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {([
            ['all', 'All'],
            ['unread', 'Unread'],
            ['reminder', 'Reminders'],
            ['achievement', 'Achievements'],
            ['insight', 'Insights'],
            ['system', 'System'],
          ] as [FilterTab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[32px] px-3 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-colors ${
                filter === id
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'bg-[var(--surface-2)]/60 text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Adaptive Dismissal Suggestion Banner */}
        {muteSuggestions.length > 0 && (
          <div className="mx-4 mt-2.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-2.5 sm:p-3 space-y-2 shrink-0">
            {muteSuggestions.map((s) => (
              <div key={s.category} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[var(--fg)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span>
                    You dismissed {s.dismissCount} <strong>{NOTIFICATION_CATEGORY_META[s.category].label}</strong> alerts. Reduce or mute this category?
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onMuteCategory(s.category)}
                    className="min-h-[28px] px-2.5 rounded-lg bg-[var(--surface)] text-[11px] text-[var(--danger)] flex items-center gap-1 cursor-pointer"
                  >
                    <BellOff className="w-3 h-3" /> Mute
                  </button>
                  <button
                    type="button"
                    onClick={() => onKeepCategory(s.category)}
                    className="min-h-[28px] px-2.5 rounded-lg bg-[var(--surface)] text-[11px] text-[var(--muted)] cursor-pointer"
                  >
                    Keep
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/25 p-6 text-center space-y-1.5">
              <p className="text-sm font-medium text-[var(--fg)]">No notifications here</p>
              <p className="text-xs text-[var(--muted)]">
                LEVEL UP only notifies you when something is genuinely relevant, real, and worth interrupting you.
              </p>
            </div>
          ) : (
            filtered.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.read && onMarkRead(n.id)}
                className={`rounded-2xl border p-3 sm:p-3.5 space-y-2 transition-colors ${
                  n.dismissed
                    ? 'border-[var(--border)]/60 bg-[var(--surface-2)]/20 opacity-65'
                    : n.read
                    ? 'border-[var(--border)] bg-[var(--surface-2)]/35'
                    : 'border-[var(--accent)]/50 bg-[var(--accent-soft)]/35'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--muted)] uppercase tracking-wide">
                      <span className="text-[var(--accent-2)] font-medium">
                        {NOTIFICATION_CATEGORY_META[n.category]?.label || n.category}
                      </span>
                      <span>·</span>
                      <span>{n.kind}</span>
                      {n.priority === 'critical' && (
                        <>
                          <span>·</span>
                          <span className="text-[var(--danger)] font-semibold">critical</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--fg)]">{n.title}</h3>
                  </div>
                  <span className="text-[10px] text-[var(--muted)] font-mono-num shrink-0 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(n.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <p className="text-xs text-[var(--muted)] leading-relaxed whitespace-pre-wrap">
                  {n.body}
                </p>

                {(() => {
                  if (n.dismissed) return null;
                  const visibleActions = n.actions.filter((act) => {
                    if (act.type === 'complete_task') {
                      if (!act.targetId) return false;
                      const t = taskById.get(act.targetId);
                      return Boolean(t && t.status !== 'completed');
                    }
                    if (act.type === 'open_task' && act.targetId) {
                      return taskById.has(act.targetId);
                    }
                    return true;
                  });
                  if (visibleActions.length === 0) return null;
                  return (
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {visibleActions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() =>
                            act.type === 'dismiss' ? onDismiss(n) : onAction(n, act)
                          }
                          className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                            act.type === 'dismiss'
                              ? 'bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)]'
                              : 'bg-[var(--accent)]/15 text-[var(--accent-2)] hover:bg-[var(--accent)]/25'
                          }`}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {records.length > 0 && (
          <div className="px-4 py-2.5 border-t border-[var(--border)] flex items-center justify-between gap-2 shrink-0 bg-[var(--surface)]">
            <span className="text-[11px] text-[var(--muted)] font-mono-num">
              {records.length} stored alerts
            </span>
            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[var(--muted)]">Clear history?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[var(--danger)] text-white text-[11px] font-medium cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[30px] px-2 rounded-lg bg-[var(--surface-2)] text-[11px] text-[var(--muted)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[32px] px-3 rounded-lg bg-[var(--surface-2)] text-[11px] text-[var(--muted)] hover:text-[var(--danger)] flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear History
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
