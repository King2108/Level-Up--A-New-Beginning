import React, { useRef } from 'react';
import { Bell, Sparkles, User as UserIcon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SyncStatus } from '../types/levelup';

interface HeaderProps {
  user: User | null;
  syncStatus?: SyncStatus;
  unreadNotifications?: number;
  aiActive?: boolean;
  aiReplyReady?: boolean;
  onOpenNotifications?: () => void;
  onOpenAI?: () => void;
  onGoHome: () => void;
  onOpenAccount: () => void;
  onOpenSecretGate: () => void;
}

const SYNC_DOT_COLOR: Record<SyncStatus, string> = {
  local_only: '',
  synced: 'bg-emerald-400',
  pending: 'bg-amber-400',
  syncing: 'bg-cyan-400 animate-pulse',
  error: 'bg-rose-500',
  conflict: 'bg-amber-500',
};

export const Header: React.FC<HeaderProps> = ({
  user,
  syncStatus = 'local_only',
  unreadNotifications = 0,
  aiActive = false,
  aiReplyReady = false,
  onOpenNotifications,
  onOpenAI,
  onGoHome,
  onOpenAccount,
  onOpenSecretGate,
}) => {
  const brandTapRef = useRef<number>(0);
  const accountTapTimerRef = useRef<number | null>(null);
  const accountTapCountRef = useRef<number>(0);

  const handleBrandClick = () => {
    const now = Date.now();
    if (now - brandTapRef.current < 340) {
      onGoHome();
      brandTapRef.current = 0;
    } else {
      brandTapRef.current = now;
    }
  };

  // Reliable single-tap vs double-tap disambiguation on top-right Google Account icon
  const handleAccountClick = () => {
    accountTapCountRef.current += 1;
    if (accountTapCountRef.current === 1) {
      accountTapTimerRef.current = window.setTimeout(() => {
        if (accountTapCountRef.current === 1) {
          onOpenAccount();
        }
        accountTapCountRef.current = 0;
      }, 280);
    } else if (accountTapCountRef.current >= 2) {
      if (accountTapTimerRef.current) {
        window.clearTimeout(accountTapTimerRef.current);
      }
      accountTapCountRef.current = 0;
      onOpenSecretGate();
    }
  };

  const dotClass = user && syncStatus !== 'local_only' ? SYNC_DOT_COLOR[syncStatus] : '';

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md pt-safe">
      <div className="h-14 min-h-[56px] px-3.5 sm:px-6 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBrandClick}
          title="Double-tap to return to Home"
          aria-label="LEVEL UP. Double-tap to return to Home."
          className="flex items-center gap-2.5 min-h-[44px] pr-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg whitespace-nowrap shrink-0"
        >
          <svg viewBox="0 0 32 32" className="w-6 h-6 shrink-0" aria-hidden="true">
            <path d="M16 5L5 22h5.2L16 13.1z" fill="var(--accent-2)" />
            <path d="M16 5l11 17h-5.2L16 13.1z" fill="var(--accent)" />
            <path d="M16 18l-4.5 7h9z" fill="var(--gold)" />
          </svg>
          <span className="font-display text-lg font-bold tracking-wider text-[var(--fg)]">
            LEVEL UP
          </span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={
                unreadNotifications > 0
                  ? `Open Notification Centre (${unreadNotifications} unread)`
                  : 'Open Notification Centre'
              }
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] hover:bg-[var(--surface-2)] transition-colors text-[var(--fg)]"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-white text-[9px] font-mono-num font-semibold flex items-center justify-center ring-2 ring-[var(--surface)]">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
          )}

          {onOpenAI && (
            <button
              type="button"
              onClick={onOpenAI}
              title={aiReplyReady ? 'LEVEL UP AI — New response ready' : 'Open LEVEL UP AI'}
              aria-label={aiReplyReady ? 'Open LEVEL UP AI (response ready)' : 'Open LEVEL UP AI'}
              className={`relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors shrink-0 ${
                aiActive
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--fg)] hover:bg-[var(--surface-2)]'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                  aiActive
                    ? 'border-[var(--accent)]/60 bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </div>
              {aiReplyReady && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[var(--surface)] animate-pulse"
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleAccountClick}
            aria-label={user ? `Google Account: ${user.displayName || user.email}` : 'Open Google Account Centre'}
            className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] hover:bg-[var(--surface-2)] transition-colors shrink-0"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt="Google Account"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[var(--border)]"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--fg)]">
                <UserIcon className="w-4 h-4" />
              </div>
            )}
            {dotClass && (
              <span
                aria-hidden="true"
                className={`absolute bottom-1.5 right-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--surface)] ${dotClass}`}
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
