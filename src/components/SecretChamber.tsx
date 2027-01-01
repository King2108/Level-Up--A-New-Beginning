import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Fingerprint, Loader2, Lock, ShieldAlert, Trash2, Unlock, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  FemaleCycleEntry,
  FemaleVaultData,
  HormoneLabRecord,
  MaleHealthEntry,
  MaleVaultData,
} from '../types/levelup';
import {
  clearVaultKeyCache,
  decryptExternalEnvelope,
  decryptVaultPayload,
  encryptVaultPayload,
  getAutoLockMs,
  getPinLockoutRemainingMs,
  hasPinConfigured,
  loadEncryptedEnvelope,
  permanentlyDeleteVault,
  rotateVaultPin,
  saveExternalEnvelope,
  setAutoLockMs,
  setupVaultPin,
  verifyVaultPin,
} from '../lib/crypto';
import {
  checkBiometricSupport,
  disableBiometricUnlock,
  enableBiometricUnlock,
  hasBiometricEnabled,
  isEmbeddedFrame,
  rewrapBiometricPin,
  syncBiometricEnabledState,
  unlockWithBiometric,
} from '../lib/biometric';
import {
  auth,
  deleteEncryptedVaultBackup,
  fetchEncryptedVaultBackup,
  pushEncryptedVaultBackup,
} from '../lib/firebase';
import { makeId, todayISO } from '../lib/storage';
import { addDaysToKey, dateKeyToDayNumber } from '../lib/streak';
import { apiUrl, hasConfiguredApiBase } from '../lib/api';
import { buildAIRequestHeaders } from '../lib/aiJobs';
import { acquireSecureScreen } from '../lib/nativeMedia';
import { OptionSelect } from './OptionSelect';

interface SecretChamberProps {
  user: User | null;
  cloudConsent: boolean;
  onToggleCloudConsent: (next: boolean) => void;
  onClose: () => void;
}

const MALE_EMPTY: MaleVaultData = { profile: 'male', entries: [], labs: [], updatedAt: new Date().toISOString() };
const FEMALE_EMPTY: FemaleVaultData = {
  profile: 'female',
  cycles: [],
  labs: [],
  pregnancyTrackingEnabled: false,
  updatedAt: new Date().toISOString(),
};

const MALE_MARKERS = ['Total Testosterone', 'Free Testosterone', 'SHBG', 'LH', 'FSH', 'Estradiol', 'Prolactin', 'TSH / Thyroid'];
const FEMALE_MARKERS = ['Estradiol (E2)', 'Progesterone', 'LH', 'FSH', 'Prolactin', 'TSH / Thyroid', 'AMH', 'Total Testosterone'];

export const SecretChamber: React.FC<SecretChamberProps> = ({
  user,
  cloudConsent,
  onToggleCloudConsent,
  onClose,
}) => {
  const [pinConfigured, setPinConfigured] = useState(() => hasPinConfigured());
  const [unlockedPin, setUnlockedPin] = useState<string | null>(null);

  useEffect(() => acquireSecureScreen(), []);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [authError, setAuthError] = useState('');

  // Strict male / female isolation — only active profile is loaded into memory
  const [profile, setProfile] = useState<'male' | 'female'>('male');
  const [maleData, setMaleData] = useState<MaleVaultData | null>(null);
  const [femaleData, setFemaleData] = useState<FemaleVaultData | null>(null);
  const [vaultVersion, setVaultVersion] = useState(0);
  const [activeTab, setActiveTab] = useState<'log' | 'labs' | 'ai' | 'privacy'>('log');
  const [statusMsg, setStatusMsg] = useState('');
  const [autoLockMs, setAutoLockMsState] = useState<number>(() => getAutoLockMs());
  const [lockoutSec, setLockoutSec] = useState<number>(() => Math.ceil(getPinLockoutRemainingMs() / 1000));
  const [oldPinChange, setOldPinChange] = useState('');
  const [newPinChange, setNewPinChange] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(() => hasBiometricEnabled());
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [bioReason, setBioReason] = useState('');
  const [bioBusy, setBioBusy] = useState(false);
  const [enableBioOnUnlock, setEnableBioOnUnlock] = useState(true);
  const [enableBioOnSetup, setEnableBioOnSetup] = useState(true);
  const [showPinFallback, setShowPinFallback] = useState(false);
  const autoBioStartedRef = useRef(false);
  const bioPromptActiveRef = useRef(false);

  // Male entry form
  const [mDate, setMDate] = useState(todayISO());
  const [mMast, setMMast] = useState(0);
  const [mSex, setMSex] = useState(0);
  const [mLibido, setMLibido] = useState(3);
  const [mErection, setMErection] = useState<'unspecified' | 'yes' | 'no'>('unspecified');
  const [mEnergy, setMEnergy] = useState(3);
  const [mSleep, setMSleep] = useState(7.5);
  const [mMood, setMMood] = useState('Balanced');
  const [mStress, setMStress] = useState(2);
  const [mSymptoms, setMSymptoms] = useState('');

  // Female cycle form
  const [fStart, setFStart] = useState(todayISO());
  const [fEnd, setFEnd] = useState('');
  const [fPain, setFPain] = useState(2);
  const [fMood, setFMood] = useState('Calm');
  const [fEnergy, setFEnergy] = useState(3);
  const [fSymptoms, setFSymptoms] = useState('');
  const [fPregNotes, setFPregNotes] = useState('');

  // Hormone lab form
  const [labDate, setLabDate] = useState(todayISO());
  const [labMarker, setLabMarker] = useState(MALE_MARKERS[0]);
  const [labValue, setLabValue] = useState('');
  const [labUnit, setLabUnit] = useState('ng/dL');
  const [labRange, setLabRange] = useState('');
  const [labNotes, setLabNotes] = useState('');

  // Health AI Q&A
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const lockChamber = () => {
    clearVaultKeyCache();
    setUnlockedPin(null);
    setMaleData(null);
    setFemaleData(null);
    setPinInput('');
    setAiAnswer('');
    onClose();
  };

  // Wipe cached derived encryption keys whenever Secret Chamber unmounts
  useEffect(() => {
    return () => {
      clearVaultKeyCache();
    };
  }, []);

  // Live PIN lockout countdown
  useEffect(() => {
    if (lockoutSec <= 0) return;
    const id = window.setInterval(() => {
      const rem = Math.ceil(getPinLockoutRemainingMs() / 1000);
      setLockoutSec(rem);
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockoutSec]);

  // Check native Android BiometricPrompt / WebAuthn availability and reconcile enabled state
  useEffect(() => {
    let active = true;
    void Promise.all([checkBiometricSupport(), syncBiometricEnabledState()]).then(
      ([res, enabled]) => {
        if (!active) return;
        setBioSupported(res.supported);
        setBioReason(res.reason || '');
        setBioEnabled(enabled);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  // Auto-lock when app goes to background or after configurable period of inactivity
  useEffect(() => {
    if (!unlockedPin) return;
    let inactivityTimer: number;
    const resetTimer = () => {
      window.clearTimeout(inactivityTimer);
      inactivityTimer = window.setTimeout(lockChamber, autoLockMs);
    };
    const onVisibility = () => {
      // Android OEM biometric sheets can briefly pause the Activity; never lock mid-scan
      if (document.hidden && !bioPromptActiveRef.current) lockChamber();
    };
    resetTimer();
    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(inactivityTimer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [unlockedPin, autoLockMs]);

  // Instant auto-fingerprint prompt on open (0ms delay, StrictMode-safe ref)
  useEffect(() => {
    if (!unlockedPin && pinConfigured && bioEnabled && !autoBioStartedRef.current && lockoutSec <= 0) {
      autoBioStartedRef.current = true;
      void handleBiometricUnlock();
    }
  }, [unlockedPin, pinConfigured, bioEnabled, lockoutSec]);

  const loadActiveProfile = async (targetProfile: 'male' | 'female', pin: string) => {
    // Wipe the other profile from memory immediately for strict isolation
    if (targetProfile === 'male') {
      setFemaleData(null);
      setLabMarker(MALE_MARKERS[0]);
      const res = await decryptVaultPayload<MaleVaultData>('male', pin);
      setMaleData(res.data || { ...MALE_EMPTY });
      setVaultVersion(res.version);
    } else {
      setMaleData(null);
      setLabMarker(FEMALE_MARKERS[0]);
      const res = await decryptVaultPayload<FemaleVaultData>('female', pin);
      setFemaleData(res.data || { ...FEMALE_EMPTY });
      setVaultVersion(res.version);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (pinInput.length < 4) {
      setAuthError('Please enter at least 4 digits.');
      return;
    }

    if (!pinConfigured) {
      if (pinInput !== pinConfirm) {
        setAuthError('PIN entries do not match.');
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
            setStatusMsg('Vault PIN created & Fingerprint unlock activated!');
          } else {
            setStatusMsg(res.error || 'Fingerprint could not be linked yet. You can enable it in Privacy & Backup.');
          }
        } catch {
          setStatusMsg('Fingerprint could not be linked yet. You can enable it in Privacy & Backup.');
        } finally {
          bioPromptActiveRef.current = false;
          setBioBusy(false);
        }
      }

      await loadActiveProfile(profile, pinInput);
      return;
    }

    const result = await verifyVaultPin(pinInput);
    if (!result.ok) {
      if (result.lockoutMs && result.lockoutMs > 0) {
        const secs = Math.ceil(result.lockoutMs / 1000);
        setLockoutSec(secs);
        setAuthError(`Too many attempts. Vault locked for ${secs}s.`);
      } else {
        setAuthError(
          result.attemptsRemaining !== undefined
            ? `Incorrect PIN (${result.attemptsRemaining} attempts left before cooldown).`
            : 'Incorrect PIN.'
        );
      }
      return;
    }

    // Unlock vault immediately after PIN check so user can enter right away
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
          bioMsg = res.error || 'Fingerprint could not be linked. You can retry in Privacy & Backup.';
        } else {
          bioMsg = 'Fingerprint setup skipped. Enable it anytime in Privacy & Backup.';
        }
      } catch {
        bioMsg = 'Fingerprint could not be linked. You can retry in Privacy & Backup.';
      } finally {
        bioPromptActiveRef.current = false;
        setBioBusy(false);
      }
    }

    setUnlockedPin(pinInput);
    await loadActiveProfile(profile, pinInput);
    if (bioMsg) setStatusMsg(bioMsg);
  };

  const handleBiometricUnlock = async () => {
    if (lockoutSec > 0 || bioBusy) return;
    setAuthError('');
    setBioBusy(true);
    bioPromptActiveRef.current = true;
    try {
      const res = await unlockWithBiometric({
        title: 'Unlock Secret Chamber',
        subtitle: 'Touch fingerprint sensor to enter',
      });
      if (res.invalidated) {
        setBioEnabled(false);
      }
      if (!res.ok || !res.pin) {
        setAuthError(res.error || 'Fingerprint unlock failed. Enter your PIN below.');
        setShowPinFallback(true);
        return;
      }

      // Fast path: if an encrypted vault envelope exists, AES-GCM decryption already proves
      // the PIN cryptographically—skipping a redundant 120k PBKDF2 verifyVaultPin pass.
      const hasEnvelope = Boolean(loadEncryptedEnvelope(profile));
      if (hasEnvelope) {
        try {
          await loadActiveProfile(profile, res.pin);
          setUnlockedPin(res.pin);
          return;
        } catch {
          setAuthError('Stored fingerprint key no longer matches your PIN. Unlock with your PIN and re-enable fingerprint.');
          setShowPinFallback(true);
          return;
        }
      }

      const verified = await verifyVaultPin(res.pin);
      if (!verified.ok) {
        setAuthError('Stored fingerprint key no longer matches your PIN. Unlock with your PIN and re-enable fingerprint.');
        setShowPinFallback(true);
        return;
      }
      setUnlockedPin(res.pin);
      await loadActiveProfile(profile, res.pin);
    } finally {
      bioPromptActiveRef.current = false;
      setBioBusy(false);
    }
  };

  const saveProfileData = async (nextProfile: 'male' | 'female', payload: MaleVaultData | FemaleVaultData) => {
    if (!unlockedPin) return;
    const envelope = await encryptVaultPayload(nextProfile, payload, unlockedPin, vaultVersion);
    setVaultVersion(envelope.version);
    if (nextProfile === 'male') setMaleData(payload as MaleVaultData);
    else setFemaleData(payload as FemaleVaultData);
    setStatusMsg('Saved encrypted locally.');
    if (cloudConsent && user) {
      try {
        await pushEncryptedVaultBackup(user.uid, nextProfile, envelope);
        setStatusMsg('Saved & encrypted cloud copy updated.');
      } catch {
        setStatusMsg('Saved locally (encrypted cloud backup failed).');
      }
    }
  };

  const estimateNextCycle = () => {
    if (!femaleData || femaleData.cycles.length < 2) return null;
    const sorted = [...femaleData.cycles].sort((a, b) => a.startDate.localeCompare(b.startDate));
    const diffs: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const d = dateKeyToDayNumber(sorted[i].startDate) - dateKeyToDayNumber(sorted[i - 1].startDate);
      if (d >= 18 && d <= 55) diffs.push(d);
    }
    if (diffs.length === 0) return null;
    const avgLen = Math.round(diffs.reduce((s, d) => s + d, 0) / diffs.length);
    const irregular = Math.max(...diffs) - Math.min(...diffs) > 7;
    const nextStart = addDaysToKey(sorted[sorted.length - 1].startDate, avgLen);
    const estOvulation = addDaysToKey(nextStart, -14);
    return {
      avgLen,
      irregular,
      nextStart,
      estOvulation,
    };
  };

  const handleAskHealthAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuestion.trim()) return;
    if (!hasConfiguredApiBase()) {
      setAiAnswer('No AI server origin is configured for this native build. Set VITE_API_BASE_URL or consult a qualified healthcare professional.');
      return;
    }
    setAiLoading(true);
    setAiAnswer('');
    try {
      const headers = await buildAIRequestHeaders(auth.currentUser);
      const res = await fetch(apiUrl('/api/ai/health'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          profileType: profile,
          question: aiQuestion.trim(),
        }),
      });
      const data = await res.json();
      setAiAnswer(res.ok ? data.reply : data.error || 'Health AI unavailable.');
    } catch {
      setAiAnswer('Network unavailable. Please consult a qualified healthcare professional.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!unlockedPin) {
    const inIframe = isEmbeddedFrame();

    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-[70] flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] bg-[#050710]/95 backdrop-blur-md"
      >
        <div className="w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-violet-500/15 text-violet-400">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--fg)]">Secret Chamber</h2>
                <span className="text-[10px] text-[var(--muted)] font-mono-num uppercase tracking-wider">
                  Isolated Encrypted Vault
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--muted)] hover:text-[var(--fg)] rounded-lg cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* SCENARIO 1: PIN Configured AND Fingerprint Enabled */}
          {pinConfigured && bioEnabled && (
            <div className="space-y-4 pt-1">
              <div className="text-center space-y-3 py-2">
                <button
                  type="button"
                  onClick={handleBiometricUnlock}
                  disabled={lockoutSec > 0 || bioBusy}
                  className="relative group mx-auto flex items-center justify-center w-24 h-24 rounded-3xl bg-gradient-to-b from-violet-500/20 to-violet-600/10 border-2 border-violet-500/50 hover:border-violet-400 cursor-pointer transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
                  aria-label="Unlock with Fingerprint"
                >
                  <Fingerprint className={`w-12 h-12 text-violet-400 transition-transform ${bioBusy ? 'scale-110 animate-pulse text-violet-300' : 'group-hover:text-violet-300'}`} />
                  {bioBusy && (
                    <span className="absolute inset-0 rounded-3xl border-2 border-violet-400 animate-ping opacity-50 pointer-events-none" />
                  )}
                  <span className="absolute -bottom-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-violet-600 text-white shadow-md">
                    {bioBusy ? 'Scanning...' : 'Touch Sensor'}
                  </span>
                </button>
                <div className="space-y-1">
                  <div className="text-xs font-medium text-[var(--fg)]">
                    {bioBusy ? 'Waiting for device fingerprint verification…' : 'Tap or use your device fingerprint sensor'}
                  </div>
                  <p className="text-[11px] text-[var(--muted)]">
                    One-tap biometric access to your encrypted vault
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleBiometricUnlock}
                disabled={lockoutSec > 0 || bioBusy}
                className="w-full min-h-[46px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-violet-600/25 transition-all disabled:opacity-50"
              >
                {bioBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Fingerprint className="w-4 h-4" />}
                <span>{bioBusy ? 'Verifying Fingerprint...' : 'Unlock with Fingerprint'}</span>
              </button>

              {authError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs space-y-2">
                  <p className="text-rose-400">{authError}</p>
                  <button
                    type="button"
                    onClick={handleBiometricUnlock}
                    disabled={bioBusy || lockoutSec > 0}
                    className="w-full min-h-[36px] px-3 rounded-lg bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 font-medium text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>Tap to Retry Fingerprint Scan</span>
                  </button>
                </div>
              )}

              {/* PIN Fallback section */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowPinFallback((prev) => !prev)}
                  className="w-full py-1 text-center text-xs text-violet-400 hover:text-violet-300 font-medium cursor-pointer"
                >
                  {showPinFallback ? 'Hide PIN Keypad' : 'Or unlock with Private PIN →'}
                </button>

                {showPinFallback && (
                  <form onSubmit={handlePinSubmit} className="mt-3 space-y-3 pt-3 border-t border-[var(--border)]">
                    <input
                      type="password"
                      inputMode="numeric"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="Enter 4+ digit PIN"
                      className="w-full min-h-[46px] px-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] font-mono-num text-center tracking-widest text-base text-[var(--fg)] focus:outline-none focus:border-violet-500"
                    />
                    <button
                      type="submit"
                      disabled={lockoutSec > 0}
                      className="w-full min-h-[44px] rounded-xl bg-[var(--surface-2)] hover:bg-[var(--border)] border border-[var(--border)] text-sm font-medium text-[var(--fg)] cursor-pointer"
                    >
                      Unlock with PIN
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* SCENARIO 2: PIN Configured BUT Fingerprint Not Yet Enabled */}
          {pinConfigured && !bioEnabled && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-[var(--surface-2)] text-[var(--accent-text)] shrink-0">
                  <Fingerprint className="w-4 h-4" />
                </div>
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-[var(--fg)]">
                    Fingerprint Unlock Available
                  </div>
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    Enter your PIN once to unlock and link your phone&apos;s fingerprint sensor for instant 1-tap entry.
                  </p>
                </div>
              </div>

              <form onSubmit={handlePinSubmit} className="space-y-3">
                <div>
                  <label className="text-[11px] font-medium text-[var(--muted)] block mb-1.5">
                    Private Vault PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Enter PIN"
                    className="w-full min-h-[46px] px-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] font-mono-num text-center tracking-widest text-base text-[var(--fg)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                {bioSupported !== false && (
                  <label className="flex items-center gap-2.5 text-xs text-[var(--muted)] cursor-pointer select-none py-1">
                    <input
                      type="checkbox"
                      checked={enableBioOnUnlock}
                      onChange={(e) => setEnableBioOnUnlock(e.target.checked)}
                      className="w-4 h-4 rounded border-[var(--border)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                    />
                    <span className="flex items-center gap-1.5 text-[var(--fg)] font-medium">
                      <Fingerprint className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      Link Fingerprint unlock on this device
                    </span>
                  </label>
                )}

                {authError && (
                  <p className="text-xs text-rose-400">{authError}</p>
                )}
                {lockoutSec > 0 && (
                  <p className="text-xs text-amber-400">Cooldown active: try again in {lockoutSec}s.</p>
                )}

                <button
                  type="submit"
                  disabled={lockoutSec > 0 || bioBusy}
                  className="w-full min-h-[46px] rounded-xl bg-[var(--accent)] hover:opacity-90 text-[var(--accent-fg)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                >
                  {bioBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                  <span>{enableBioOnUnlock ? 'Unlock & Link Fingerprint' : 'Unlock Vault'}</span>
                </button>
              </form>
            </div>
          )}

          {/* SCENARIO 3: PIN Not Configured Yet (First-Time Setup) */}
          {!pinConfigured && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-[var(--surface-2)] text-[var(--accent-text)] shrink-0">
                  <Fingerprint className="w-4 h-4" />
                </div>
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-[var(--fg)]">
                    Create Secret Chamber Access
                  </div>
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    Set a private PIN to derive client-side AES-GCM encryption, with optional 1-tap fingerprint unlocking.
                  </p>
                </div>
              </div>

              <form onSubmit={handlePinSubmit} className="space-y-3">
                <div>
                  <label className="text-[11px] font-medium text-[var(--muted)] block mb-1">
                    Create PIN (4+ digits)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Create PIN"
                    className="w-full min-h-[46px] px-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] font-mono-num text-center tracking-widest text-base text-[var(--fg)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[var(--muted)] block mb-1">
                    Confirm PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value)}
                    placeholder="Confirm PIN"
                    className="w-full min-h-[46px] px-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] font-mono-num text-center tracking-widest text-base text-[var(--fg)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                {bioSupported !== false && (
                  <label className="flex items-center gap-2.5 text-xs text-[var(--muted)] cursor-pointer select-none py-1">
                    <input
                      type="checkbox"
                      checked={enableBioOnSetup}
                      onChange={(e) => setEnableBioOnSetup(e.target.checked)}
                      className="w-4 h-4 rounded border-[var(--border)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                    />
                    <span className="flex items-center gap-1.5 text-[var(--fg)] font-medium">
                      <Fingerprint className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      Enable Fingerprint unlock on this device
                    </span>
                  </label>
                )}

                {authError && (
                  <p className="text-xs text-rose-400">{authError}</p>
                )}

                <button
                  type="submit"
                  disabled={lockoutSec > 0 || bioBusy}
                  className="w-full min-h-[46px] rounded-xl bg-[var(--accent)] hover:opacity-90 text-[var(--accent-fg)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                >
                  {bioBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                  <span>{enableBioOnSetup ? 'Set PIN & Enable Fingerprint' : 'Set PIN & Open'}</span>
                </button>
              </form>
            </div>
          )}

          {inIframe && (
            <p className="text-[10px] text-[var(--muted)] text-center leading-relaxed">
              Note: Device fingerprint sensors activate natively when LEVEL UP is opened in Chrome on your phone or installed as an app.
            </p>
          )}
        </div>
      </div>,
      document.body
    );
  }

  const est = profile === 'female' ? estimateNextCycle() : null;
  const currentLabs = profile === 'male' ? maleData?.labs || [] : femaleData?.labs || [];

  return createPortal(
    <div className="fixed inset-0 z-[70] bg-[var(--bg)] text-[var(--fg)] overflow-y-auto overscroll-contain select-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      <div className="max-w-4xl mx-auto p-3.5 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[var(--fg)]">Secret Chamber</h2>
              <p className="text-[11px] text-[var(--muted)]">Encrypted AES-GCM · Isolated from Home, Tasks, Stats &amp; normal AI</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <OptionSelect<'male' | 'female'>
              title="Isolated Profile"
              value={profile}
              options={[
                { value: 'male', label: 'Male Profile (Isolated)' },
                { value: 'female', label: 'Female Profile (Isolated)' },
              ]}
              onChange={(next) => {
                setProfile(next);
                setLabMarker((next === 'male' ? MALE_MARKERS : FEMALE_MARKERS)[0]);
                void loadActiveProfile(next, unlockedPin);
              }}
              className="w-48 text-xs"
              triggerClassName="min-h-[38px] border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] text-xs"
            />
            <button
              type="button"
              onClick={lockChamber}
              className="min-h-[38px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer hover:bg-[var(--surface)] transition-colors"
            >
              Lock &amp; Exit
            </button>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {([
            { id: 'log', label: profile === 'male' ? 'Health Log' : 'Cycle & Health' },
            { id: 'labs', label: 'Hormone Labs' },
            { id: 'ai', label: 'Evidence-Based AI' },
            { id: 'privacy', label: 'Privacy & Backup' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === t.id
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                  : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {statusMsg && <p className="text-xs text-emerald-400">{statusMsg}</p>}

        {activeTab === 'log' && profile === 'male' && maleData && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-4 space-y-3">
              <h3 className="font-display text-base font-semibold">Optional Male Health Entry</h3>
              <div className="flex flex-wrap items-end gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400 block">Date</span>
                  <input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} className="w-36 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 text-slate-100" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Masturbation / day</span>
                  <input type="number" min="0" value={mMast} onChange={(e) => setMMast(parseInt(e.target.value, 10) || 0)} className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Sexual activity</span>
                  <input type="number" min="0" value={mSex} onChange={(e) => setMSex(parseInt(e.target.value, 10) || 0)} className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
                <OptionSelect<MaleHealthEntry['morningErection']>
                  fitContent
                  label="Morning erection"
                  title="Morning Erection"
                  value={mErection}
                  options={[
                    { value: 'unspecified', label: 'Skip' },
                    { value: 'yes', label: 'Yes' },
                    { value: 'no', label: 'No' },
                  ]}
                  onChange={(val) => setMErection(val)}
                  triggerClassName="min-h-[34px] border-slate-700 bg-slate-950 text-slate-100 text-xs"
                />
                <label className="space-y-1">
                  <span className="text-slate-400 block">Libido (1–5)</span>
                  <input type="number" min="1" max="5" value={mLibido} onChange={(e) => setMLibido(parseInt(e.target.value, 10) || 3)} className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Energy (1–5)</span>
                  <input type="number" min="1" max="5" value={mEnergy} onChange={(e) => setMEnergy(parseInt(e.target.value, 10) || 3)} className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Sleep (hrs)</span>
                  <input type="number" min="0" max="16" step="0.5" value={mSleep} onChange={(e) => setMSleep(parseFloat(e.target.value) || 0)} className="w-20 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Stress (1–5)</span>
                  <input type="number" min="1" max="5" value={mStress} onChange={(e) => setMStress(parseInt(e.target.value, 10) || 2)} className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input value={mMood} onChange={(e) => setMMood(e.target.value)} placeholder="Mood" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
                <input value={mSymptoms} onChange={(e) => setMSymptoms(e.target.value)} placeholder="Optional symptoms / notes" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
              </div>
              <p className="text-[11px] text-slate-400">
                Note: Masturbation frequency is not a reliable measure of testosterone, and there is no universal medically established ideal frequency.
              </p>
              <button
                type="button"
                onClick={() =>
                  saveProfileData('male', {
                    ...maleData,
                    entries: [
                      {
                        id: makeId('mh'),
                        date: mDate,
                        masturbationCount: mMast,
                        sexualActivityCount: mSex,
                        libido: mLibido,
                        morningErection: mErection,
                        energy: mEnergy,
                        sleepHours: mSleep,
                        mood: mMood,
                        stress: mStress,
                        symptoms: mSymptoms,
                        createdAt: new Date().toISOString(),
                      },
                      ...maleData.entries,
                    ],
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="min-h-[42px] px-5 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
              >
                Save Encrypted Entry
              </button>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-300">Saved Male Entries ({maleData.entries.length})</h4>
              {maleData.entries.slice(0, 10).map((e) => (
                <div key={e.id} className="text-xs text-slate-400 flex justify-between border-b border-slate-800/70 py-2">
                  <span>{e.date} · Libido {e.libido}/5 · Energy {e.energy}/5 · Sleep {e.sleepHours}h</span>
                  <span className="font-mono-num">M:{e.masturbationCount} S:{e.sexualActivityCount}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'log' && profile === 'female' && femaleData && (
          <div className="space-y-4">
            {est && (
              <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/70 p-4 text-xs space-y-1">
                <div className="font-medium text-cyan-300">
                  Cycle Estimates Only ({est.irregular ? 'Irregular pattern observed' : `avg ~${est.avgLen} days`})
                </div>
                <div className="text-slate-300 font-mono-num">
                  Estimated next start: {est.nextStart} · Estimated ovulation: {est.estOvulation}
                </div>
                <p className="text-[11px] text-slate-400">
                  Estimates are approximate and never assume regular cycles or serve as contraception.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold">Menstrual & Health Record</h3>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={femaleData.pregnancyTrackingEnabled}
                    onChange={(e) =>
                      saveProfileData('female', {
                        ...femaleData,
                        pregnancyTrackingEnabled: e.target.checked,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="accent-violet-500"
                  />
                  Optional pregnancy tracking
                </label>
              </div>

              <div className="flex flex-wrap items-end gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400 block">Start Date</span>
                  <input type="date" value={fStart} onChange={(e) => setFStart(e.target.value)} className="w-36 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">End Date</span>
                  <input type="date" value={fEnd} onChange={(e) => setFEnd(e.target.value)} className="w-36 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Pain (0–10)</span>
                  <input type="number" min="0" max="10" value={fPain} onChange={(e) => setFPain(parseInt(e.target.value, 10) || 0)} className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Energy (1–5)</span>
                  <input type="number" min="1" max="5" value={fEnergy} onChange={(e) => setFEnergy(parseInt(e.target.value, 10) || 3)} className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-700 bg-slate-950 font-mono-num text-center" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input value={fMood} onChange={(e) => setFMood(e.target.value)} placeholder="Mood" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
                <input value={fSymptoms} onChange={(e) => setFSymptoms(e.target.value)} placeholder="Symptoms (cramps, fatigue, etc.)" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
              </div>
              {femaleData.pregnancyTrackingEnabled && (
                <input value={fPregNotes} onChange={(e) => setFPregNotes(e.target.value)} placeholder="Optional pregnancy-related notes or appointment reminders" className="w-full min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950 text-xs" />
              )}
              <button
                type="button"
                onClick={() => {
                  const entry: FemaleCycleEntry = {
                    id: makeId('fc'),
                    startDate: fStart,
                    endDate: fEnd || undefined,
                    painLevel: fPain,
                    mood: fMood,
                    energy: fEnergy,
                    symptoms: fSymptoms,
                    pregnancyMode: femaleData.pregnancyTrackingEnabled,
                    pregnancyNotes: fPregNotes || undefined,
                    createdAt: new Date().toISOString(),
                  };
                  saveProfileData('female', {
                    ...femaleData,
                    cycles: [entry, ...femaleData.cycles],
                    updatedAt: new Date().toISOString(),
                  });
                  setFSymptoms('');
                  setFPregNotes('');
                }}
                className="min-h-[42px] px-5 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
              >
                Save Encrypted Cycle Record
              </button>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-300">Saved Cycle Records ({femaleData.cycles.length})</h4>
              {femaleData.cycles.slice(0, 10).map((c) => (
                <div key={c.id} className="text-xs text-slate-400 flex justify-between border-b border-slate-800/70 py-2">
                  <span>{c.startDate}{c.endDate ? ` → ${c.endDate}` : ''} · Pain {c.painLevel}/10 · {c.mood}</span>
                  <span>{c.symptoms || '—'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'labs' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-4 space-y-2.5">
              <h3 className="font-display text-base font-semibold">Hormone & Laboratory Record</h3>
              <p className="text-xs text-slate-400">Always record test date, units, and your lab’s reference range together.</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <OptionSelect
                  title="Laboratory Marker"
                  value={labMarker}
                  options={(profile === 'male' ? MALE_MARKERS : FEMALE_MARKERS).map((m) => ({
                    value: m,
                    label: m,
                  }))}
                  onChange={(val) => setLabMarker(val)}
                  triggerClassName="min-h-[38px] border-slate-700 bg-slate-950 text-slate-100 text-xs"
                />
                <input type="date" value={labDate} onChange={(e) => setLabDate(e.target.value)} className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
                <input value={labValue} onChange={(e) => setLabValue(e.target.value)} placeholder="Result value" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950 font-mono-num" />
                <input value={labUnit} onChange={(e) => setLabUnit(e.target.value)} placeholder="Units (e.g., ng/dL, pg/mL)" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
                <input value={labRange} onChange={(e) => setLabRange(e.target.value)} placeholder="Reference range (e.g., 264–916)" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
                <input value={labNotes} onChange={(e) => setLabNotes(e.target.value)} placeholder="Notes (fasting/time)" className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950" />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!labValue.trim() || !labUnit.trim() || !labRange.trim()) {
                    setStatusMsg('Please enter result value, units, and laboratory reference range.');
                    return;
                  }
                  const lab: HormoneLabRecord = {
                    id: makeId('lab'),
                    testDate: labDate,
                    marker: labMarker,
                    value: labValue.trim(),
                    unit: labUnit.trim(),
                    referenceRange: labRange.trim(),
                    notes: labNotes.trim(),
                    createdAt: new Date().toISOString(),
                  };
                  if (profile === 'male' && maleData) {
                    saveProfileData('male', { ...maleData, labs: [lab, ...maleData.labs], updatedAt: new Date().toISOString() });
                  } else if (profile === 'female' && femaleData) {
                    saveProfileData('female', { ...femaleData, labs: [lab, ...femaleData.labs], updatedAt: new Date().toISOString() });
                  }
                  setLabValue('');
                  setLabNotes('');
                }}
                className="min-h-[42px] px-5 rounded-xl bg-violet-600 text-white text-xs font-medium cursor-pointer"
              >
                Save Lab Record
              </button>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-2">
              {currentLabs.length === 0 ? (
                <p className="text-xs text-slate-400">No laboratory records saved for this profile yet.</p>
              ) : (
                currentLabs.map((l) => (
                  <div key={l.id} className="text-xs flex flex-wrap justify-between gap-2 border-b border-slate-800/70 py-2">
                    <div>
                      <span className="font-medium text-slate-100">{l.marker}</span>
                      <span className="text-slate-400"> · {l.testDate} {l.notes ? `· ${l.notes}` : ''}</span>
                    </div>
                    <span className="font-mono-num text-cyan-300">
                      {l.value} {l.unit} (ref: {l.referenceRange})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-4 space-y-3">
            <h3 className="font-display text-base font-semibold">Cautious, Evidence-Based Health Q&A</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Educational guidance only — never diagnoses, never promotes hormone myths, and never automatically forwards your saved records without consent.
            </p>
            <form onSubmit={handleAskHealthAI} className="flex gap-2">
              <input
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Ask an evidence-based health question..."
                className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-700 bg-slate-950 text-sm text-slate-100"
              />
              <button type="submit" disabled={aiLoading} className="min-h-[38px] px-4 rounded-xl bg-violet-600 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
                {aiLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Ask
              </button>
            </form>
            {aiAnswer && (
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                {aiAnswer}
              </div>
            )}
          </div>
        )}

        {activeTab === 'privacy' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-4 space-y-3.5">
            <label className="flex items-start gap-3 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={cloudConsent}
                onChange={(e) => onToggleCloudConsent(e.target.checked)}
                className="mt-0.5 accent-violet-500 w-4 h-4"
              />
              <span className="text-slate-300 leading-relaxed">
                <strong>Explicit Cloud Backup Consent:</strong> Store client-encrypted AES-GCM blobs in my private Firestore vault when signed in. (Disabled by default; PIN never leaves this device.)
              </span>
            </label>

            <div className="flex flex-wrap items-end gap-3 text-xs pt-2 border-t border-slate-800">
              <OptionSelect
                fitContent
                label="Auto-lock inactivity timeout"
                title="Auto-Lock Timeout"
                value={String(autoLockMs)}
                options={[
                  { value: '30000', label: '30 seconds' },
                  { value: '60000', label: '1 minute' },
                  { value: '120000', label: '2 minutes' },
                  { value: '300000', label: '5 minutes' },
                ]}
                onChange={(val) => {
                  const nextMs = Number(val);
                  setAutoLockMsState(nextMs);
                  setAutoLockMs(nextMs);
                  setStatusMsg(`Auto-lock timeout updated to ${nextMs / 1000}s.`);
                }}
                triggerClassName="min-h-[36px] border-slate-700 bg-slate-950 text-slate-100 text-xs"
              />

              {user && (
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!unlockedPin) return;
                      try {
                        const remote = await fetchEncryptedVaultBackup(user.uid, profile);
                        if (!remote) {
                          setStatusMsg(`No encrypted cloud backup found for ${profile} profile.`);
                          return;
                        }
                        const decrypted = await decryptExternalEnvelope<MaleVaultData | FemaleVaultData>(
                          remote,
                          unlockedPin
                        );
                        saveExternalEnvelope(profile, remote);
                        setVaultVersion(remote.version);
                        if (profile === 'male') setMaleData(decrypted as MaleVaultData);
                        else setFemaleData(decrypted as FemaleVaultData);
                        setStatusMsg(`Restored encrypted ${profile} vault from cloud (v${remote.version}).`);
                      } catch {
                        setStatusMsg('Could not decrypt cloud vault — verify you are using the original PIN.');
                      }
                    }}
                    className="w-full min-h-[38px] px-3 rounded-lg bg-slate-800 text-cyan-300 font-medium cursor-pointer"
                  >
                    Restore Encrypted Cloud Vault
                  </button>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-200">
                    <Fingerprint className="w-4 h-4 text-violet-400" />
                    <span>Fingerprint / Biometric Unlock</span>
                  </div>
                  <p className="text-[11px] text-slate-400 max-w-md leading-relaxed">
                    {bioEnabled
                      ? 'Enabled on this device. Uses hardware-backed biometric verification (Android BiometricPrompt / Keystore on app, WebAuthn on web) — your PIN is never stored in plaintext and stays your fallback key.'
                      : bioSupported === false
                        ? bioReason || 'Biometric authentication is unavailable on this device.'
                        : 'Unlock Secret Chamber with your device fingerprint instead of typing your PIN every time. Your PIN stays as your fallback and cloud-recovery key.'}
                  </p>
                </div>
                {bioEnabled ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={bioBusy}
                      onClick={async () => {
                        setBioBusy(true);
                        bioPromptActiveRef.current = true;
                        try {
                          const test = await unlockWithBiometric({
                            title: 'Test Fingerprint Sensor',
                            subtitle: 'Verify your Secret Chamber fingerprint lock',
                          });
                          if (test.invalidated) setBioEnabled(false);
                          if (test.ok) {
                            setStatusMsg('Fingerprint sensor test passed successfully!');
                          } else {
                            setStatusMsg(test.error || 'Fingerprint test failed.');
                          }
                        } finally {
                          bioPromptActiveRef.current = false;
                          setBioBusy(false);
                        }
                      }}
                      className="min-h-[38px] px-3.5 rounded-lg border border-violet-500/40 bg-violet-500/15 text-violet-300 font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {bioBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Fingerprint className="w-4 h-4" />}
                      Test Sensor
                    </button>
                    <button
                      type="button"
                      disabled={bioBusy}
                      onClick={async () => {
                        setBioBusy(true);
                        try {
                          await disableBiometricUnlock();
                          setBioEnabled(false);
                          setStatusMsg('Fingerprint unlock disabled on this device.');
                        } finally {
                          setBioBusy(false);
                        }
                      }}
                      className="min-h-[38px] px-3.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 font-medium cursor-pointer disabled:opacity-50"
                    >
                      Disable
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={bioBusy || bioSupported === false}
                    onClick={async () => {
                      if (!unlockedPin) return;
                      setBioBusy(true);
                      bioPromptActiveRef.current = true;
                      try {
                        const res = await enableBiometricUnlock(unlockedPin);
                        if (!res.ok) {
                          setStatusMsg(res.error || 'Could not enable fingerprint unlock.');
                          return;
                        }
                        setBioEnabled(true);
                        setStatusMsg('Fingerprint unlock enabled! Double-tap the account icon next time to unlock instantly.');
                      } finally {
                        bioPromptActiveRef.current = false;
                        setBioBusy(false);
                      }
                    }}
                    className="min-h-[38px] px-4 rounded-lg bg-violet-600 text-white font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {bioBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Fingerprint className="w-4 h-4" />}
                    Enable Fingerprint
                  </button>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
              <h4 className="font-semibold text-slate-200">Change Private PIN</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  value={oldPinChange}
                  onChange={(e) => setOldPinChange(e.target.value)}
                  placeholder="Current PIN"
                  className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950 font-mono-num"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  value={newPinChange}
                  onChange={(e) => setNewPinChange(e.target.value)}
                  placeholder="New PIN (4+ digits)"
                  className="min-h-[38px] px-3 rounded-lg border border-slate-700 bg-slate-950 font-mono-num"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (newPinChange.length < 4) {
                      setStatusMsg('New PIN must be at least 4 digits.');
                      return;
                    }
                    const ok = await verifyVaultPin(oldPinChange);
                    if (!ok.ok) {
                      setStatusMsg('Current PIN is incorrect.');
                      return;
                    }
                    await rotateVaultPin(oldPinChange, newPinChange);
                    let nextBioMsg = '';
                    if (bioEnabled) {
                      const rewrap = await rewrapBiometricPin(newPinChange);
                      if (rewrap.needsReenroll) {
                        bioPromptActiveRef.current = true;
                        try {
                          const re = await enableBiometricUnlock(newPinChange);
                          if (re.ok) {
                            setBioEnabled(true);
                            nextBioMsg = ' Fingerprint updated too.';
                          } else {
                            await disableBiometricUnlock();
                            setBioEnabled(false);
                            nextBioMsg = ' Tap Enable Fingerprint to re-link your new PIN.';
                          }
                        } finally {
                          bioPromptActiveRef.current = false;
                        }
                      } else {
                        setBioEnabled(hasBiometricEnabled());
                      }
                    }
                    setUnlockedPin(newPinChange);
                    setOldPinChange('');
                    setNewPinChange('');
                    setStatusMsg(`Private PIN rotated and both isolated vaults re-encrypted.${nextBioMsg}`);
                  }}
                  className="min-h-[38px] px-4 rounded-lg bg-violet-600 text-white font-medium cursor-pointer"
                >
                  Update PIN
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const data = profile === 'male' ? maleData : femaleData;
                  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `levelup-private-${profile}.json`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-slate-800 text-xs text-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Export {profile} JSON
              </button>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] px-4 rounded-xl border border-rose-500/40 text-xs text-rose-400 flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Delete {profile} Vault
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      permanentlyDeleteVault(profile);
                      if (user && cloudConsent) {
                        try {
                          await deleteEncryptedVaultBackup(user.uid, profile);
                        } catch {
                          // ignore if none exists remotely
                        }
                      }
                      if (profile === 'male') setMaleData({ ...MALE_EMPTY });
                      else setFemaleData({ ...FEMALE_EMPTY });
                      setConfirmDelete(false);
                      setStatusMsg(`Permanently deleted ${profile} profile vault (local${user && cloudConsent ? ' and cloud' : ''}).`);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-rose-600 text-white text-xs font-medium cursor-pointer"
                  >
                    Confirm Permanent Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-[11px] text-slate-400 flex gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Your vault is encrypted on this device with your separate PIN and optional
                fingerprint or biometric unlock. On Android, screenshots and recent-app previews are
                automatically blocked while Secret Chamber is open (normal screens stay screenshot-friendly).
              </span>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
