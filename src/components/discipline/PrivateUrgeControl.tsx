import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { UrgeLogEntry, UrgeVaultData } from '../../types/levelup';
import {
  clearVaultKeyCache,
  decryptVaultPayload,
  encryptVaultPayload,
  getAutoLockMs,
  getPinLockoutRemainingMs,
  hasPinConfigured,
  permanentlyDeleteVault,
  setupVaultPin,
  verifyVaultPin,
} from '../../lib/crypto';
import {
  checkBiometricSupport,
  enableBiometricUnlock,
  hasBiometricEnabled,
  syncBiometricEnabledState,
  unlockWithBiometric,
} from '../../lib/biometric';
import { makeId, todayISO } from '../../lib/storage';
import { acquireSecureScreen } from '../../lib/nativeMedia';

const DEFAULT_TRIGGERS = [
  'Boredom',
  'Stress',
  'Loneliness',
  'Late Night',
  'Social Media',
  'Fatigue',
  'Alone Time',
  'Overwhelm',
];

const PRACTICAL_ALTERNATIVES = [
  { id: 'walk', label: 'Walk outside (5–10 min)', tip: 'Change scenery and reset physical state immediately.' },
  { id: 'workout', label: 'Short workout', tip: '20 push-ups, squats, or stretching to redirect restless energy.' },
  { id: 'read', label: 'Read a few pages', tip: 'Pick up a physical book away from your phone screen.' },
  { id: 'shower', label: 'Take a shower', tip: 'Cool or warm water breaks the automatic thought loop.' },
  { id: 'friend', label: 'Contact a friend or family', tip: 'Send a quick message or make a short call.' },
  { id: 'environment', label: 'Leave triggering room', tip: 'Put your phone in another room and move to a shared space.' },
];

const EMPTY_VAULT: UrgeVaultData = {
  profile: 'urge_control',
  delayChallengeMinutes: 10,
  customTriggers: [],
  entries: [],
  updatedAt: new Date().toISOString(),
};

export const PrivateUrgeControl: React.FC = () => {
  const [pinConfigured, setPinConfigured] = useState(() => hasPinConfigured());
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);

  useEffect(() => acquireSecureScreen(), []);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [authError, setAuthError] = useState('');
  const [lockoutSec, setLockoutSec] = useState(() => Math.ceil(getPinLockoutRemainingMs() / 1000));
  const [bioEnabled, setBioEnabled] = useState(() => hasBiometricEnabled());
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [enableBioOnUnlock, setEnableBioOnUnlock] = useState(true);
  const [enableBioOnSetup, setEnableBioOnSetup] = useState(true);
  const [showPinFallback, setShowPinFallback] = useState(false);
  const autoBioStartedRef = useRef(false);
  const bioPromptActiveRef = useRef(false);

  const [vault, setVault] = useState<UrgeVaultData | null>(null);
  const [vaultVersion, setVaultVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Delay Challenge Timer
  const [delayActive, setDelayActive] = useState(false);
  const [delayLeftSec, setDelayLeftSec] = useState(600);

  // Log Form
  const [intensity, setIntensity] = useState(3);
  const [selectedTriggers, setSelectedTriggers] = useState<string[]>([]);
  const [customTrigger, setCustomTrigger] = useState('');
  const [outcome, setOutcome] = useState<'managed' | 'delayed' | 'slipped'>('managed');
  const [altUsed, setAltUsed] = useState('');
  const [recoveryNote, setRecoveryNote] = useState('');

  const lockVault = () => {
    clearVaultKeyCache();
    setUnlockedPin(null);
    setVault(null);
    setPinInput('');
    setDelayActive(false);
  };

  useEffect(() => {
    return () => {
      clearVaultKeyCache();
    };
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([checkBiometricSupport(), syncBiometricEnabledState()]).then(
      ([res, enabled]) => {
        if (!active) return;
        setBioSupported(res.supported);
        setBioEnabled(enabled);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const id = window.setInterval(() => {
      setLockoutSec(Math.ceil(getPinLockoutRemainingMs() / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockoutSec]);

  // Instant auto-prompt biometric unlock on open (0ms delay, StrictMode-safe ref)
  useEffect(() => {
    if (!unlockedPin && pinConfigured && bioEnabled && !autoBioStartedRef.current && lockoutSec <= 0) {
      autoBioStartedRef.current = true;
      void handleBiometricUnlock();
    }
  }, [unlockedPin, pinConfigured, bioEnabled, lockoutSec]);

  // Auto-lock on backgrounding or inactivity matching Secret Chamber security
  useEffect(() => {
    if (!unlockedPin) return;
    const autoLockMs = getAutoLockMs();
    let timer: number;
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(lockVault, autoLockMs);
    };
    const onVis = () => {
      if (document.hidden && !bioPromptActiveRef.current) lockVault();
    };
    reset();
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [unlockedPin]);

  // Live delay countdown
  useEffect(() => {
    if (!delayActive) return;
    const id = window.setInterval(() => {
      setDelayLeftSec((prev) => {
        if (prev <= 1) {
          setDelayActive(false);
          setStatusMsg('Delay challenge complete. Notice how the wave softened.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [delayActive]);

  const loadUrgeVault = async (pin: string) => {
    const res = await decryptVaultPayload<UrgeVaultData>('urge', pin);
    const loaded = res.data || { ...EMPTY_VAULT };
    setVault(loaded);
    setVaultVersion(res.version);
    setDelayLeftSec((loaded.delayChallengeMinutes || 10) * 60);
  };

  const persistUrgeVault = async (next: UrgeVaultData) => {
    if (!unlockedPin) return;
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    const env = await encryptVaultPayload('urge', stamped, unlockedPin, vaultVersion);
    setVault(stamped);
    setVaultVersion(env.version);
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (pinInput.length < 4) {
      setAuthError('Enter at least 4 digits.');
      return;
    }
    if (!pinConfigured) {
      if (pinInput !== pinConfirm) {
        setAuthError('PINs do not match.');
        return;
      }
      await setupVaultPin(pinInput);
      setPinConfigured(true);
      setUnlockedPin(pinInput);

      if (enableBioOnSetup && bioSupported !== false) {
        setBioBusy(true);
        bioPromptActiveRef.current = true;
        try {
          const res = await enableBiometricUnlock(pinInput);
          if (res.ok) {
            setBioEnabled(true);
            setStatusMsg('Vault created & Fingerprint unlock activated!');
          } else {
            setStatusMsg(res.error || 'Fingerprint could not be linked yet. Enable it inside Secret Chamber → Privacy.');
          }
        } catch {
          setStatusMsg('Fingerprint could not be linked yet. Enable it inside Secret Chamber → Privacy.');
        } finally {
          bioPromptActiveRef.current = false;
          setBioBusy(false);
        }
      }

      await loadUrgeVault(pinInput);
      setPinInput('');
      setPinConfirm('');
      return;
    }
    const check = await verifyVaultPin(pinInput);
    if (!check.ok) {
      if (check.lockoutMs) {
        setLockoutSec(Math.ceil(check.lockoutMs / 1000));
        setAuthError('Too many attempts. Locked briefly for safety.');
      } else {
        setAuthError(`Incorrect PIN (${check.attemptsRemaining ?? 0} attempts remaining).`);
      }
      return;
    }

    let bioMsg = '';
    if (enableBioOnUnlock && !bioEnabled && bioSupported !== false) {
      setBioBusy(true);
      bioPromptActiveRef.current = true;
      try {
        const res = await enableBiometricUnlock(pinInput);
        if (res.ok) {
          setBioEnabled(true);
          bioMsg = 'Fingerprint unlock linked successfully!';
        } else if (!res.canceled) {
          bioMsg = res.error || 'Fingerprint could not be linked. Enable it inside Secret Chamber → Privacy.';
        }
      } catch {
        bioMsg = 'Fingerprint could not be linked. Enable it inside Secret Chamber → Privacy.';
      } finally {
        bioPromptActiveRef.current = false;
        setBioBusy(false);
      }
    }

    setUnlockedPin(pinInput);
    await loadUrgeVault(pinInput);
    if (bioMsg) setStatusMsg(bioMsg);
    setPinInput('');
  };

  const handleBiometricUnlock = async () => {
    if (lockoutSec > 0 || bioBusy) return;
    setAuthError('');
    setBioBusy(true);
    bioPromptActiveRef.current = true;
    try {
      const res = await unlockWithBiometric({
        title: 'Unlock Urge Control Vault',
        subtitle: 'Touch fingerprint sensor to enter',
      });
      if (res.invalidated) {
        setBioEnabled(false);
      }
      if (!res.ok || !res.pin) {
        setAuthError(res.error || 'Biometric unlock unavailable. Use your PIN.');
        setShowPinFallback(true);
        return;
      }
      try {
        await loadUrgeVault(res.pin);
        setUnlockedPin(res.pin);
      } catch {
        setAuthError('Stored fingerprint key no longer matches your PIN. Unlock with your PIN and re-link.');
        setShowPinFallback(true);
      }
    } finally {
      bioPromptActiveRef.current = false;
      setBioBusy(false);
    }
  };

  const toggleTrigger = (t: string) => {
    setSelectedTriggers((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
    );
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vault) return;
    const now = new Date();
    const trimmedCustom = customTrigger.trim();
    const triggers = trimmedCustom
      ? Array.from(new Set([...selectedTriggers, trimmedCustom]))
      : selectedTriggers;
    const entry: UrgeLogEntry = {
      id: makeId('ug'),
      date: todayISO(),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      intensity,
      triggers,
      outcome,
      alternativeUsed: altUsed || undefined,
      recoveryNote: recoveryNote.trim() || undefined,
      createdAt: now.toISOString(),
    };
    const nextCustomTriggers = trimmedCustom
      ? Array.from(new Set([...vault.customTriggers, trimmedCustom]))
      : vault.customTriggers;
    await persistUrgeVault({
      ...vault,
      customTriggers: nextCustomTriggers,
      entries: [entry, ...vault.entries].slice(0, 300),
    });
    setSelectedTriggers([]);
    setCustomTrigger('');
    setAltUsed('');
    setRecoveryNote('');
    setStatusMsg(
      outcome === 'slipped'
        ? 'Logged privately with zero judgment. One moment does not erase your progress—reset calmly.'
        : 'Private check-in encrypted and saved locally.'
    );
  };

  const triggerStats = useMemo(() => {
    if (!vault) return [];
    const counts = new Map<string, number>();
    for (const entry of vault.entries) {
      for (const trig of entry.triggers) {
        counts.set(trig, (counts.get(trig) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [vault]);

  const managedCount = vault?.entries.filter((e) => e.outcome !== 'slipped').length || 0;
  const totalCount = vault?.entries.length || 0;

  if (!unlockedPin || !vault) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6 max-w-lg mx-auto">
        <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-4">
          <Lock className="w-5 h-5" />
        </div>
        <h3 className="font-display text-lg font-semibold text-[var(--fg)]">
          Private Urge Control Vault
        </h3>
        <p className="text-xs text-[var(--muted)] mt-1.5 leading-relaxed">
          Optional, non-judgmental space to manage unwanted compulsive urges. Everything here is
          AES-256 encrypted locally inside an isolated vault using your private Secret Chamber PIN.
          It never appears in Progress, Statistics, Activity Cards, notifications, or normal AI chats.
        </p>

        {pinConfigured && bioEnabled ? (
          <div className="mt-5 space-y-4">
            <div className="text-center py-2 space-y-3">
              <button
                type="button"
                onClick={handleBiometricUnlock}
                disabled={lockoutSec > 0 || bioBusy}
                className="relative group mx-auto flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-b from-[var(--accent)]/20 to-[var(--accent)]/5 border-2 border-[var(--accent)]/40 hover:border-[var(--accent)] cursor-pointer transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <Fingerprint className={`w-10 h-10 text-[var(--accent)] ${bioBusy ? 'animate-pulse scale-110' : ''}`} />
                {bioBusy && (
                  <span className="absolute inset-0 rounded-2xl border-2 border-[var(--accent)] animate-ping opacity-50 pointer-events-none" />
                )}
              </button>
              <div className="text-xs text-[var(--muted)]">
                {bioBusy ? 'Scanning fingerprint...' : 'Touch sensor or tap button to unlock'}
              </div>
            </div>

            <button
              type="button"
              onClick={handleBiometricUnlock}
              disabled={bioBusy || lockoutSec > 0}
              className="w-full min-h-[46px] rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-medium flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[var(--accent)]/20 disabled:opacity-50"
            >
              <Fingerprint className="w-4 h-4" />
              <span>{bioBusy ? 'Verifying…' : 'Unlock with Fingerprint'}</span>
            </button>

            {authError && (
              <div className="space-y-2">
                <p className="text-xs text-rose-400 text-center">{authError}</p>
                <button
                  type="button"
                  onClick={handleBiometricUnlock}
                  disabled={bioBusy || lockoutSec > 0}
                  className="w-full min-h-[36px] px-3 rounded-lg bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 text-[var(--accent)] font-medium text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Fingerprint className="w-3.5 h-3.5" />
                  <span>Tap to Retry Fingerprint Scan</span>
                </button>
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowPinFallback((prev) => !prev)}
                className="w-full py-1 text-center text-xs text-[var(--accent)] hover:underline font-medium cursor-pointer"
              >
                {showPinFallback ? 'Hide PIN Input' : 'Or unlock with PIN →'}
              </button>

              {showPinFallback && (
                <form onSubmit={handleUnlock} className="mt-3 space-y-3 pt-3 border-t border-[var(--border)]">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    disabled={lockoutSec > 0}
                    placeholder="Enter PIN"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--fg)] text-center font-mono-num tracking-widest focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={lockoutSec > 0}
                    className="w-full min-h-[42px] rounded-xl bg-[var(--surface-2)] hover:bg-[var(--border)] border border-[var(--border)] text-sm font-medium text-[var(--fg)] cursor-pointer"
                  >
                    Unlock with PIN
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleUnlock} className="mt-5 space-y-3">
            <div>
              <label className="text-[11px] font-medium text-[var(--muted)] block mb-1">
                {pinConfigured ? 'Enter Private Vault PIN' : 'Create Private Vault PIN (4+ digits)'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                disabled={lockoutSec > 0}
                placeholder="••••"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
            {!pinConfigured && (
              <div>
                <label className="text-[11px] font-medium text-[var(--muted)] block mb-1">
                  Confirm PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinConfirm}
                  onChange={(e) => setPinConfirm(e.target.value)}
                  placeholder="••••"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
            )}

            {bioSupported !== false && (
              <label className="flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer select-none py-1">
                <input
                  type="checkbox"
                  checked={pinConfigured ? enableBioOnUnlock : enableBioOnSetup}
                  onChange={(e) => {
                    if (pinConfigured) setEnableBioOnUnlock(e.target.checked);
                    else setEnableBioOnSetup(e.target.checked);
                  }}
                  className="w-4 h-4 rounded border-[var(--border)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                />
                <span className="flex items-center gap-1.5 text-[var(--fg)] font-medium">
                  <Fingerprint className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Enable Fingerprint unlock on this device
                </span>
              </label>
            )}

            {authError && (
              <p className="text-xs text-rose-400">{authError}</p>
            )}
            {lockoutSec > 0 && (
              <p className="text-xs text-amber-400">Try again in {lockoutSec}s.</p>
            )}

            <button
              type="submit"
              disabled={lockoutSec > 0 || bioBusy}
              className="w-full min-h-[44px] rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Unlock className="w-4 h-4" />
              <span>{pinConfigured ? (enableBioOnUnlock && bioSupported !== false ? 'Unlock & Link Fingerprint' : 'Unlock Private Section') : (enableBioOnSetup && bioSupported !== false ? 'Set PIN & Enable Fingerprint' : 'Protect & Set Up Vault')}</span>
            </button>
          </form>
        )}
      </div>
    );
  }

  const allTriggers = Array.from(new Set([...DEFAULT_TRIGGERS, ...vault.customTriggers]));
  const delayMin = Math.floor(delayLeftSec / 60);
  const delaySec = String(delayLeftSec % 60).padStart(2, '0');

  return (
    <div className="space-y-3.5">
      {/* Privacy Header */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-[var(--fg)]">Encrypted &amp; Isolated</div>
            <div className="text-[11px] text-[var(--muted)]">
              Auto-locks on background · excluded from Statistics, Cards, AI &amp; Notifications
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={lockVault}
          className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" /> Lock Now
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-[var(--fg)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Delay Challenge + Practical Alternatives */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
            <Clock className="w-4 h-4 text-[var(--accent)]" />
            <span>Delay Challenge</span>
          </div>
          <p className="text-xs text-[var(--muted)] mt-1">
            Pause before reacting. Most intense urges peak and fade when given a short window.
          </p>

          <div className="my-4 text-center">
            <div className="font-mono-num text-4xl font-bold text-[var(--fg)] tracking-wider">
              {delayMin}:{delaySec}
            </div>
            <div className="flex items-center justify-center gap-1.5 mt-3">
              {[5, 10, 15, 20].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={async () => {
                    setDelayActive(false);
                    setDelayLeftSec(m * 60);
                    await persistUrgeVault({ ...vault, delayChallengeMinutes: m });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs cursor-pointer border ${
                    vault.delayChallengeMinutes === m
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                      : 'border-[var(--border)] text-[var(--muted)]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDelayActive((a) => !a)}
              className="flex-1 min-h-[42px] rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{delayActive ? 'Pause' : 'Start Delay'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDelayActive(false);
                setDelayLeftSec((vault.delayChallengeMinutes || 10) * 60);
              }}
              aria-label="Reset timer"
              className="min-w-[42px] min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-center text-[var(--muted)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
          <h4 className="text-sm font-semibold text-[var(--fg)]">Healthy Redirects</h4>
          <p className="text-xs text-[var(--muted)] mt-1">
            Focus is managing compulsive patterns without shame. Pick one practical step:
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            {PRACTICAL_ALTERNATIVES.map((alt) => (
              <button
                key={alt.id}
                type="button"
                onClick={() => {
                  setAltUsed(alt.label);
                  setStatusMsg(`Selected redirect: ${alt.label} — ${alt.tip}`);
                }}
                className={`text-left rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer ${
                  altUsed === alt.label
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)] hover:border-[var(--accent)]/50'
                }`}
              >
                <div className="font-medium">{alt.label}</div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5">{alt.tip}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Private Log Form */}
      <form
        onSubmit={handleSaveEntry}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3"
      >
        <h4 className="text-sm font-semibold text-[var(--fg)]">Private Check-In Log</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] text-[var(--muted)] block mb-1.5">
              Urge Intensity ({intensity}/5)
            </label>
            <input
              type="range"
              min={1}
              max={5}
              value={intensity}
              onChange={(e) => setIntensity(Number(e.target.value))}
              className="w-full accent-[var(--accent)]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[var(--muted)] block mb-1.5">Outcome</label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['managed', 'Managed'],
                ['delayed', 'Delayed'],
                ['slipped', 'Setback'],
              ] as const).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setOutcome(val)}
                  className={`min-h-[38px] rounded-xl text-xs font-medium border cursor-pointer ${
                    outcome === val
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                      : 'border-[var(--border)] text-[var(--muted)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="text-[11px] text-[var(--muted)] block mb-1.5">
            Personal Triggers (optional)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {allTriggers.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => toggleTrigger(t)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                  selectedTriggers.includes(t)
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                    : 'border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={customTrigger}
            onChange={(e) => setCustomTrigger(e.target.value)}
            placeholder="Add custom trigger…"
            className="mt-2 w-full min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
          />
        </div>

        <div>
          <label className="text-[11px] text-[var(--muted)] block mb-1">
            {outcome === 'slipped'
              ? 'Non-judgmental reset note (what can help next time?)'
              : 'Private note (optional)'}
          </label>
          <textarea
            rows={2}
            value={recoveryNote}
            onChange={(e) => setRecoveryNote(e.target.value)}
            placeholder={
              outcome === 'slipped'
                ? 'Example: Was stressed late at night. Next time leave phone outside bedroom.'
                : 'What helped you notice and respond calmly?'
            }
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--fg)]"
          />
        </div>

        <button
          type="submit"
          className="min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
        >
          Save Encrypted Entry
        </button>
      </form>

      {/* Private Patterns & History */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-[var(--fg)]">Private History &amp; Patterns</h4>
            <p className="text-[11px] text-[var(--muted)]">
              {totalCount === 0
                ? 'No private entries logged yet.'
                : `${managedCount}/${totalCount} managed or delayed calmly`}
            </p>
          </div>
          {totalCount > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear((c) => !c)}
              className="text-[11px] text-rose-400 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Vault
            </button>
          )}
        </div>

        {confirmClear && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--fg)]">Delete all private urge-control records on this device?</span>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] text-[var(--fg)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  permanentlyDeleteVault('urge');
                  setVault({ ...EMPTY_VAULT });
                  setVaultVersion(0);
                  setConfirmClear(false);
                  setStatusMsg('Isolated urge vault cleared.');
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-500 text-white cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {triggerStats.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-[var(--muted)]">Top Reported Triggers</div>
            <div className="flex flex-wrap gap-2">
              {triggerStats.map(([name, count]) => (
                <span
                  key={name}
                  className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] text-[11px] text-[var(--fg)] font-mono-num"
                >
                  {name}: {count}
                </span>
              ))}
            </div>
          </div>
        )}

        {vault.entries.length > 0 && (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {vault.entries.slice(0, 20).map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--fg)]">
                    {entry.date} · {entry.time} · Intensity {entry.intensity}/5
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                      entry.outcome === 'slipped'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {entry.outcome === 'slipped' ? 'Setback' : entry.outcome}
                  </span>
                </div>
                {entry.triggers.length > 0 && (
                  <div className="text-[11px] text-[var(--muted)] mt-1">
                    Triggers: {entry.triggers.join(', ')}
                  </div>
                )}
                {entry.alternativeUsed && (
                  <div className="text-[11px] text-[var(--accent)] mt-0.5">
                    Redirect: {entry.alternativeUsed}
                  </div>
                )}
                {entry.recoveryNote && (
                  <div className="text-[11px] text-[var(--fg)]/85 mt-1">{entry.recoveryNote}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
