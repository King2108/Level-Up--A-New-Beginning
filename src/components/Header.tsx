import React, { useEffect, useRef } from 'react';
import { Bell, User as UserIcon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SyncStatus } from '../types/levelup';
import { LevelUpEmblem, LevelUpWordmark } from './BrandMark';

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
  syncing: 'bg-sky-400 animate-pulse',
  error: 'bg-rose-500',
  conflict: 'bg-amber-500',
};

export const Header: React.FC<HeaderProps> = React.memo(({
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
  const lastSecretTriggerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (accountTapTimerRef.current !== null) {
        window.clearTimeout(accountTapTimerRef.current);
        accountTapTimerRef.current = null;
      }
    };
  }, []);

  const handleBrandClick = () => {
    const now = Date.now();
    if (now - brandTapRef.current < 320) {
      onGoHome();
      brandTapRef.current = 0;
    } else {
      brandTapRef.current = now;
    }
  };

  // Reliable single-tap vs double-tap disambiguation on top-right Google Account icon
  const handleAccountClick = () => {
    if (Date.now() - lastSecretTriggerRef.current < 400) return;
    accountTapCountRef.current += 1;
    if (accountTapCountRef.current === 1) {
      accountTapTimerRef.current = window.setTimeout(() => {
        if (accountTapCountRef.current === 1) {
          onOpenAccount();
        }
        accountTapCountRef.current = 0;
      }, 260);
    } else if (accountTapCountRef.current >= 2) {
      if (accountTapTimerRef.current) {
        window.clearTimeout(accountTapTimerRef.current);
      }
      accountTapCountRef.current = 0;
      lastSecretTriggerRef.current = Date.now();
      onOpenSecretGate();
    }
  };

  const dotClass = user && syncStatus !== 'local_only' ? SYNC_DOT_COLOR[syncStatus] : '';

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[var(--border)] bg-[var(--bg)]/94 backdrop-blur-sm pt-safe">
      <div className="h-14 min-h-[56px] px-3.5 sm:px-6 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBrandClick}
          title="Double-tap to return to Home"
          aria-label="LEVEL UP. Double-tap to return to Home."
          className="flex items-center gap-2.5 min-h-[44px] pr-2 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg whitespace-nowrap shrink-0 lu-tactile"
        >
          <LevelUpEmblem className="w-[26px] h-[26px] shrink-0" />
          <LevelUpWordmark compact />
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={
                unreadNotifications > 0
                  ? `Open Notification Centre (${unreadNotifications} unread)`
                  : 'Open Notification Centre'
              }
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] hover:bg-[var(--surface-2)] transition-colors text-[var(--fg)]"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-md bg-[var(--accent)] text-[var(--accent-fg)] text-[9.5px] font-mono-num font-bold flex items-center justify-center ring-2 ring-[var(--bg)]">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
          )}

          {onOpenAI && (
            <button
              type="button"
              onClick={onOpenAI}
              title={aiReplyReady ? 'LEVEL UP Intelligence — New response ready' : 'Open LEVEL UP Intelligence'}
              aria-label={aiReplyReady ? 'Open LEVEL UP AI (response ready)' : 'Open LEVEL UP AI'}
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] hover:bg-[var(--surface-2)] transition-colors shrink-0"
            >
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                  aiActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent-text)]'
                }`}
              >
                {/* ASCENSION architectural intelligence apex glyph */}
                <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4" aria-hidden="true">
                  <path
                    d="M10 2.5L16.5 7.5L14 16.5H6L3.5 7.5L10 2.5Z"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinejoin="round"
                  />
                  <polygon points="10,5.5 13.5,12 6.5,12" fill="currentColor" />
                </svg>
              </div>
              {aiReplyReady && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-sm bg-emerald-400 ring-2 ring-[var(--bg)] animate-pulse"
                />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleAccountClick}
            aria-label={user ? `Google Account: ${user.displayName || user.email}` : 'Open Google Account Centre'}
            className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] hover:bg-[var(--surface-2)] transition-colors shrink-0"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt="Google Account"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover border border-[var(--border-strong)]"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border-strong)] flex items-center justify-center text-[var(--fg)]">
                <UserIcon className="w-4 h-4" />
              </div>
            )}
            {dotClass && (
              <span
                aria-hidden="true"
                className={`absolute bottom-1.5 right-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--bg)] ${dotClass}`}
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
});

Header.displayName = 'Header';
