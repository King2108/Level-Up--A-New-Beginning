import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudOff,
  CloudUpload,
  GitMerge,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { LevelUpState, RecoverySnapshot, SyncStatus } from '../types/levelup';
import {
  fetchCloudBackup,
  pushCloudBackup,
  signInWithGoogle,
  signOutGoogle,
  type CloudBackupDoc,
} from '../lib/firebase';
import { CURRENT_SCHEMA_VERSION, normalizeState } from '../lib/storage';
import { mergeLevelUpStates } from '../lib/syncEngine';

interface AccountCentreModalProps {
  user: User | null;
  state: LevelUpState;
  snapshots: RecoverySnapshot[];
  syncStatus: SyncStatus;
  syncError: string;
  storageEngine: 'indexeddb' | 'localstorage-fallback';
  pendingConflict: CloudBackupDoc | null;
  onClearConflict: () => void;
  onClose: () => void;
  onReplaceState: (next: LevelUpState, label: string) => void;
  onSyncedTimestamp: (iso: string, ownerUid: string) => void;
  onSetSyncStatus: (status: SyncStatus, errorMsg?: string) => void;
}

const STATUS_META: Record<
  SyncStatus,
  { label: string; tone: string; desc: string }
> = {
  local_only: {
    label: 'Local-only',
    tone: 'text-[var(--muted)]',
    desc: 'Saved safely on this device. Sign in with Google to enable cloud backup.',
  },
  synced: {
    label: 'Synchronised',
    tone: 'text-[var(--emerald)]',
    desc: 'Latest changes are backed up to your Google account.',
  },
  pending: {
    label: 'Pending sync',
    tone: 'text-[var(--gold)]',
    desc: 'Local changes are saved and queued to upload when connected.',
  },
  syncing: {
    label: 'Syncing…',
    tone: 'text-[var(--accent-2)]',
    desc: 'Transferring encrypted backup data safely.',
  },
  error: {
    label: 'Backup failed',
    tone: 'text-[var(--danger)]',
    desc: 'Local data is safe, but the latest cloud backup did not complete.',
  },
  conflict: {
    label: 'Needs review',
    tone: 'text-[var(--gold)]',
    desc: 'Different changes exist locally and in the cloud. Nothing was overwritten.',
  },
};

export const AccountCentreModal: React.FC<AccountCentreModalProps> = ({
  user,
  state,
  snapshots,
  syncStatus,
  syncError,
  storageEngine,
  pendingConflict,
  onClearConflict,
  onClose,
  onReplaceState,
  onSyncedTimestamp,
  onSetSyncStatus,
}) => {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [localConflict, setLocalConflict] = useState<CloudBackupDoc | null>(null);

  const activeConflict = localConflict || pendingConflict;
  const meta = STATUS_META[syncStatus];

  const handleSignIn = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
      setStatus('Signed in with Google. Checking cloud backup…');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutGoogle();
      setStatus('Signed out. Local data remains safe on this device.');
      onSetSyncStatus('local_only', '');
    } finally {
      setBusy(false);
    }
  };

  const handlePush = async (force = false) => {
    if (!user) return;
    setBusy(true);
    setError('');
    setStatus('');
    onSetSyncStatus('syncing', '');
    try {
      if (!force) {
        const remote = await fetchCloudBackup(user.uid);
        if (
          remote &&
          new Date(remote.clientUpdatedAt).getTime() > new Date(state.updatedAt).getTime()
        ) {
          setLocalConflict(remote);
          onSetSyncStatus('conflict', '');
          setBusy(false);
          return;
        }
      }
      await pushCloudBackup(user.uid, state);
      const iso = new Date().toISOString();
      onSyncedTimestamp(iso, user.uid);
      setLocalConflict(null);
      onClearConflict();
      onSetSyncStatus('synced', '');
      setStatus(`Cloud backup updated (v${state.version}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud backup failed.';
      setError(msg);
      onSetSyncStatus('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handlePull = async () => {
    if (!user) return;
    setBusy(true);
    setError('');
    setStatus('');
    onSetSyncStatus('syncing', '');
    try {
      const remote = await fetchCloudBackup(user.uid);
      if (!remote) {
        setStatus('No cloud backup exists yet for this Google account.');
        onSetSyncStatus('pending', '');
        setBusy(false);
        return;
      }
      if (new Date(state.updatedAt).getTime() > new Date(remote.clientUpdatedAt).getTime()) {
        setLocalConflict(remote);
        onSetSyncStatus('conflict', '');
        setBusy(false);
        return;
      }
      const restored = normalizeState({
        ...(remote.payload as Partial<LevelUpState>),
        ownerUid: user.uid,
      });
      onReplaceState(restored, `Cloud restore (v${remote.version})`);
      onSyncedTimestamp(new Date().toISOString(), user.uid);
      setLocalConflict(null);
      onClearConflict();
      onSetSyncStatus('synced', '');
      setStatus('Restored latest cloud backup.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud restore failed.';
      setError(msg);
      onSetSyncStatus('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSmartMerge = async () => {
    if (!user || !activeConflict) return;
    setBusy(true);
    setError('');
    onSetSyncStatus('syncing', '');
    try {
      const merged = mergeLevelUpStates(
        state,
        activeConflict.payload as Partial<LevelUpState>,
        user.uid
      );
      await pushCloudBackup(user.uid, merged);
      onReplaceState(merged, `Smart merged local + cloud (v${merged.version})`);
      onSyncedTimestamp(new Date().toISOString(), user.uid);
      setLocalConflict(null);
      onClearConflict();
      onSetSyncStatus('synced', '');
      setStatus('Merged both devices without duplicates and updated cloud backup.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Smart merge failed.';
      setError(msg);
      onSetSyncStatus('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const downloadJson = (data: unknown, name: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const accountMismatch =
    Boolean(user && state.ownerUid && state.ownerUid !== user.uid);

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
      role="dialog"
      aria-modal="true"
      aria-label="Google Account Centre"
      className="fixed inset-0 z-[60] flex items-center justify-center px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-1.5rem)] overflow-y-auto overscroll-contain rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold">Google Account Centre</h2>
            <p className="text-xs text-[var(--muted)]">
              Cloud backup &amp; sync · On-device storage v{state.schemaVersion || CURRENT_SCHEMA_VERSION}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-2)] text-[var(--muted)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clear Sync State Summary */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-4 flex items-start gap-3">
          {syncStatus === 'syncing' ? (
            <Loader2 className="w-4 h-4 mt-0.5 text-[var(--accent-2)] animate-spin shrink-0" />
          ) : syncStatus === 'synced' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--emerald)] shrink-0" />
          ) : syncStatus === 'error' || syncStatus === 'conflict' ? (
            <AlertTriangle className="w-4 h-4 mt-0.5 text-[var(--gold)] shrink-0" />
          ) : (
            <CloudOff className="w-4 h-4 mt-0.5 text-[var(--muted)] shrink-0" />
          )}
          <div className="min-w-0 space-y-0.5">
            <div className={`text-xs font-semibold ${meta.tone}`}>{meta.label}</div>
            <p className="text-xs text-[var(--muted)] leading-relaxed">{meta.desc}</p>
            {syncError && <p className="text-[11px] text-[var(--danger)] break-words pt-0.5">{syncError}</p>}
          </div>
        </div>

        {!user ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-5 space-y-4">
            <p className="text-sm text-[var(--fg)]">
              Sign in with Google to automatically back up and restore your tasks, study logs, runs, gym sessions, reading history, and preferences across devices and updates.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleSignIn}
              className="w-full min-h-[46px] rounded-xl bg-[var(--accent)] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" /> Sign in with Google
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-4">
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL && (
                  <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="w-10 h-10 rounded-full object-cover" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{user.displayName || 'Google User'}</div>
                  <div className="text-xs text-[var(--muted)] truncate">{user.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={busy}
                className="min-h-[38px] px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--fg)] flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>

            {accountMismatch && (
              <div className="rounded-xl border border-[var(--gold)]/50 bg-[var(--surface-2)] p-3 text-xs text-[var(--gold)]">
                Local data on this device was previously linked to a different Google account. Auto-sync is paused until you choose Restore Cloud or Smart Merge.
              </div>
            )}

            <div className="text-xs text-[var(--muted)] flex flex-wrap gap-2">
              <span className="font-mono-num">Local v{state.version}</span>
              <span>·</span>
              <span>
                Last backup:{' '}
                {state.lastSyncedAt ? new Date(state.lastSyncedAt).toLocaleString() : 'Not backed up yet'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePush(false)}
                className="min-h-[44px] rounded-xl bg-[var(--accent)] text-white text-xs font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <CloudUpload className="w-4 h-4" /> Back Up Now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handlePull}
                className="min-h-[44px] rounded-xl bg-[var(--surface-2)] text-[var(--fg)] text-xs font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <CloudDownload className="w-4 h-4" /> Restore from Cloud
              </button>
            </div>

            {activeConflict && (
              <div className="rounded-2xl border border-[var(--gold)]/50 bg-[var(--surface-2)] p-4 space-y-3">
                <div className="text-sm font-semibold text-[var(--gold)]">Multi-Device Conflict Detected</div>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  Local (v{state.version}, {new Date(state.updatedAt).toLocaleString()}) differs from Cloud (v{activeConflict.version}, {new Date(activeConflict.clientUpdatedAt).toLocaleString()}). Nothing was overwritten automatically.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSmartMerge}
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--emerald)] text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" /> Smart Merge (Keep All)
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handlePush(true)}
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
                  >
                    Overwrite Cloud
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const restored = normalizeState({
                        ...(activeConflict.payload as Partial<LevelUpState>),
                        ownerUid: user.uid,
                      });
                      onReplaceState(restored, 'Resolved conflict: restored cloud');
                      setLocalConflict(null);
                      onClearConflict();
                      onSetSyncStatus('synced', '');
                      setStatus('Restored cloud version safely (local snapshot saved).');
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg)] cursor-pointer"
                  >
                    Restore Cloud
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadJson(state, 'levelup-local-backup.json');
                      downloadJson(activeConflict.payload, 'levelup-cloud-backup.json');
                    }}
                    className="min-h-[38px] px-3 rounded-lg text-xs text-[var(--accent-2)] cursor-pointer"
                  >
                    Download Both
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 text-[11px] text-[var(--muted)]">
              <ShieldCheck className="w-4 h-4 text-[var(--emerald)] shrink-0" />
              <span>Private Secret Chamber data is excluded from normal cloud sync and always requires your separate PIN.</span>
            </div>
          </div>
        )}

        {status && <p className="text-xs text-[var(--emerald)]">{status}</p>}
        {error && <p className="text-xs text-[var(--danger)] break-words">{error}</p>}

        {snapshots.length > 0 && (
          <div className="pt-3 border-t border-[var(--border)] space-y-2">
            <h3 className="text-xs font-semibold text-[var(--muted)]">
              Local Recovery Snapshots ({snapshots.length})
            </h3>
            <div className="divide-y divide-[var(--border)]">
              {snapshots.slice(0, 6).map((snap) => (
                <div key={snap.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-[var(--fg)] truncate">{snap.label}</div>
                    <div className="text-[var(--muted)] font-mono-num">
                      v{snap.version} · {snap.taskCount} tasks · {new Date(snap.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const parsed = normalizeState(JSON.parse(snap.payload));
                        onReplaceState(parsed, `Restored snapshot v${snap.version}`);
                        setStatus('Recovery snapshot restored safely.');
                      } catch {
                        setError('Could not read snapshot payload.');
                      }
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-2)] text-[var(--accent-2)] cursor-pointer shrink-0"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
