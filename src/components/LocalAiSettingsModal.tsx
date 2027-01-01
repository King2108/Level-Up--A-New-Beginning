import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  formatBytes,
  formatSpeed,
  getPerformanceProfileSettings,
  localAiBridge,
  type LocalAiPreferences,
  type LocalAiState,
  type LocalModelSpec,
} from '../lib/localAi';
import {
  fetchAndVerifyKnowledgeUpdate,
  getKnowledgeLibraryStats,
  resetDownloadedKnowledgePack,
  saveKnowledgePrefs,
  type KnowledgeLibraryStats,
} from '../lib/localRag';
import { useBackInterceptor } from '../lib/backNavigation';

interface LocalAiSettingsModalProps {
  localState: LocalAiState;
  onClose: () => void;
  onStateUpdate: (next: LocalAiState) => void;
  isOnline: boolean;
  onlineAiDisabled?: boolean;
  onToggleOnlineAiDisabled?: () => void;
}

export const LocalAiSettingsModal: React.FC<LocalAiSettingsModalProps> = ({
  localState,
  onClose,
  onStateUpdate,
  isOnline,
  onlineAiDisabled = false,
  onToggleOnlineAiDisabled,
}) => {
  const [busyAction, setBusyAction] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [confirmCellular, setConfirmCellular] = useState<{
    modelId: string;
    sizeBytes: number;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [kbStats, setKbStats] = useState<KnowledgeLibraryStats>(() => getKnowledgeLibraryStats());
  const [kbStatus, setKbStatus] = useState<string>('');
  const [kbError, setKbError] = useState<string>('');
  const [kbBusy, setKbBusy] = useState<boolean>(false);

  const handleCheckKnowledgeUpdate = async () => {
    setKbError('');
    setKbStatus('');
    setKbBusy(true);
    try {
      const res = await fetchAndVerifyKnowledgeUpdate(kbStats.prefs.updateManifestUrl);
      setKbStatus(res.message);
      setKbStats(getKnowledgeLibraryStats());
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Could not check knowledge updates.');
    } finally {
      setKbBusy(false);
    }
  };

  const handleResetKnowledgePack = () => {
    resetDownloadedKnowledgePack();
    setKbStats(getKnowledgeLibraryStats());
    setKbStatus('Reset to bundled core knowledge library.');
    setKbError('');
  };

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

  const dev = localState.device;
  const dl = localState.download;
  const prefs = localState.preferences;
  const metrics = localState.metrics;
  const isDownloading =
    dl.status === 'queued' || dl.status === 'downloading' || dl.status === 'verifying';

  // Sync authoritative native state whenever modal opens
  useEffect(() => {
    let active = true;
    void localAiBridge.getState().then((st) => {
      if (active) onStateUpdate(st);
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-clear stale "Downloading..." toast if download pauses, fails, or completes
  useEffect(() => {
    if (
      message.startsWith('Downloading ') &&
      (dl.status === 'paused' || dl.status === 'failed' || dl.status === 'ready' || dl.status === 'idle')
    ) {
      setMessage('');
    }
  }, [dl.status, message]);

  useBackInterceptor(true, 60, () => {
    onClose();
    return true;
  });

  const liveStorageUsedBytes = localState.catalog.reduce((sum, m) => {
    if (m.installed) return sum + m.installedBytes;
    if (dl.modelId === m.id && dl.downloadedBytes > m.partialBytes) {
      return sum + dl.downloadedBytes;
    }
    return sum + m.partialBytes;
  }, 0);

  const handleDownload = async (spec: LocalModelSpec, allowMetered = false) => {
    setError('');
    setMessage('');
    setBusyAction(`dl:${spec.id}`);
    try {
      const res = await localAiBridge.startModelDownload(spec.id, allowMetered);
      if (res.needsMobileDataConfirm) {
        setConfirmCellular({
          modelId: spec.id,
          sizeBytes: res.sizeBytes || spec.sizeBytes,
        });
      } else {
        setConfirmCellular(null);
        setMessage(`Downloading ${spec.shortName} in background…`);
        onStateUpdate(await localAiBridge.getState());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start model download.');
    } finally {
      setBusyAction('');
    }
  };

  const handlePause = async () => {
    setError('');
    setBusyAction('pause');
    try {
      const next = await localAiBridge.pauseModelDownload();
      onStateUpdate(next);
      setMessage('Download paused. Progress is saved so you can resume anytime.');
    } catch {
      setError('Could not pause download.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDelete = async (modelId: string) => {
    setError('');
    setMessage('');
    setConfirmDeleteId(null);
    setBusyAction(`del:${modelId}`);
    try {
      const next = await localAiBridge.deleteModel(modelId);
      onStateUpdate(next);
      setMessage('Model removed and storage freed.');
    } catch {
      setError('Could not remove model.');
    } finally {
      setBusyAction('');
    }
  };

  const handleActivate = async (modelId: string) => {
    setError('');
    setMessage('');
    setBusyAction(`act:${modelId}`);
    try {
      const next = await localAiBridge.setActiveModel(modelId);
      onStateUpdate(next);
      setMessage('Active offline model switched.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch active model.');
    } finally {
      setBusyAction('');
    }
  };

  const handleVerify = async () => {
    setError('');
    setMessage('');
    setBusyAction('verify');
    try {
      const res = await localAiBridge.verifyInstalledModel();
      onStateUpdate(await localAiBridge.getState());
      if (res.verified) {
        setMessage('Integrity check passed (SHA-256 matches official model file).');
      } else {
        setError('Integrity check failed. Please delete and re-download the model.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleLoad = async () => {
    setError('');
    setMessage('');
    setBusyAction('load');
    try {
      if (localState.modelLoaded) {
        await localAiBridge.unloadModel();
        onStateUpdate(await localAiBridge.getState());
        setMessage('Model unloaded from RAM.');
      } else {
        const next = await localAiBridge.loadModel();
        onStateUpdate(next);
        setMessage(
          next.loadedBackend
            ? `Model loaded into memory (${next.loadedBackend} backend).`
            : 'Model loaded into memory.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load local model.');
    } finally {
      setBusyAction('');
    }
  };

  const updatePref = async (patch: Partial<LocalAiPreferences>) => {
    setError('');
    try {
      const next = await localAiBridge.updatePreferences(patch);
      onStateUpdate(next);
    } catch {
      setError('Could not save preference.');
    }
  };

  const applyProfile = async (profile: 'balanced' | 'fast' | 'quality') => {
    const cfg = getPerformanceProfileSettings(profile);
    await updatePref({
      performanceProfile: profile,
      maxResponseTokens: cfg.maxResponseTokens,
      temperature: cfg.temperature,
    });
  };

  const activeSpec =
    localState.catalog.find((m) => m.id === localState.installedModelId) || null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
      role="dialog"
      aria-modal="true"
      aria-label="Local AI Model Manager"
      onClick={onClose}
    >
      <div
        className="isolate w-full max-w-xl max-h-[88vh] bg-[var(--surface)] border border-[var(--border)] rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/30 flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4 text-[var(--accent-2)]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--fg)] leading-snug break-words">
                Local AI & Offline Models
              </h2>
              <p className="text-[11px] text-[var(--muted)] leading-snug break-words">
                {localState.supported
                  ? activeSpec
                    ? `${activeSpec.shortName} · ${localState.verified ? 'Verified' : 'Installed'}`
                    : 'No local model installed yet'
                  : 'Available on Android devices'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close local AI settings"
            className="w-9 h-9 rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3">
          {!localState.supported && (
            <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/10 p-3 text-xs text-[var(--fg)] leading-relaxed">
              <strong>Offline Model Mode:</strong> Offline AI inference runs on Android devices.
              In this preview, LEVEL UP connects to your active cloud assistant. On your Android
              device, you can download a local model to chat completely offline with zero data usage.
            </div>
          )}

          {/* Device Compatibility Card */}
          {dev && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="text-xs font-semibold text-[var(--fg)] flex items-center gap-1.5 min-w-0">
                  <Smartphone className="w-3.5 h-3.5 text-[var(--accent-2)] shrink-0" />
                  <span className="truncate">{dev.manufacturer} {dev.model}</span>
                </span>
                <span className="text-[10px] font-mono-num text-[var(--muted)] shrink-0">
                  Android {dev.androidVersion} · {dev.abi}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-[var(--surface)]/70 px-2.5 py-1.5 border border-[var(--border)]/60">
                  <div className="text-[var(--muted)]">Memory (RAM)</div>
                  <div className="text-[var(--fg)] font-mono-num font-medium">
                    {formatBytes(dev.availableRamBytes)} free / {formatBytes(dev.totalRamBytes)}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--surface)]/70 px-2.5 py-1.5 border border-[var(--border)]/60">
                  <div className="text-[var(--muted)]">Storage Free</div>
                  <div className="text-[var(--fg)] font-mono-num font-medium">
                    {formatBytes(dev.availableStorageBytes)}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--surface)]/70 px-2.5 py-1.5 border border-[var(--border)]/60">
                  <div className="text-[var(--muted)]">Chipset</div>
                  <div className="text-[var(--fg)] truncate font-medium">
                    {dev.socModel || dev.hardware || 'Unknown'}
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--surface)]/70 px-2.5 py-1.5 border border-[var(--border)]/60">
                  <div className="text-[var(--muted)]">Network</div>
                  <div className="text-[var(--fg)] flex items-center gap-1 font-medium capitalize">
                    <Wifi className="w-3 h-3 text-[var(--muted)]" />
                    {!isOnline || dev.networkType === 'none' ? 'Offline' : dev.networkType}
                  </div>
                </div>
              </div>
              {liveStorageUsedBytes > 0 && (
                <div className="text-[11px] text-[var(--muted)] flex items-center gap-1.5 pt-0.5">
                  <HardDrive className="w-3 h-3" />
                  Local AI storage used:{' '}
                  <span className="text-[var(--fg)] font-mono-num">
                    {formatBytes(liveStorageUsedBytes)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Cellular confirmation modal prompt */}
          {confirmCellular && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-[var(--fg)]">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Download over mobile data?</div>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5">
                    You are currently on cellular data. This model is{' '}
                    <span className="text-[var(--fg)] font-mono-num">
                      {formatBytes(confirmCellular.sizeBytes)}
                    </span>
                    . Confirm to download now, or connect to Wi-Fi first.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmCellular(null)}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-2)] text-xs text-[var(--muted)] cursor-pointer"
                >
                  Wait for Wi-Fi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const spec = localState.catalog.find((m) => m.id === confirmCellular.modelId);
                    if (spec) void handleDownload(spec, true);
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-amber-500 text-black text-xs font-semibold cursor-pointer"
                >
                  Download on Mobile Data
                </button>
              </div>
            </div>
          )}

          {/* Status & Feedback */}
          {message && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{message}</span>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {dl.status === 'failed' && dl.error && !error && (
            <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{dl.error}</span>
            </div>
          )}

          {/* Active Model Quick Controls */}
          {localState.supported && activeSpec && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--fg)] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Active: {activeSpec.name}
                </div>
                <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--muted)]">
                  {localState.modelLoaded
                    ? `Loaded (${localState.loadedBackend || 'CPU'})`
                    : 'Ready on disk'}
                </span>
              </div>
              {(metrics.lastLoadTimeMs > 0 || metrics.lastFirstTokenMs > 0) && (
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num">
                  <div className="rounded-lg bg-[var(--surface)]/70 px-2 py-1.5 border border-[var(--border)]/60">
                    <div className="text-[10px] text-[var(--muted)]">Load time</div>
                    <div className="text-[var(--fg)]">
                      {(metrics.lastLoadTimeMs / 1000).toFixed(1)}s
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--surface)]/70 px-2 py-1.5 border border-[var(--border)]/60">
                    <div className="text-[10px] text-[var(--muted)]">First token</div>
                    <div className="text-[var(--fg)]">
                      {(metrics.lastFirstTokenMs / 1000).toFixed(1)}s
                    </div>
                  </div>
                  <div className="rounded-lg bg-[var(--surface)]/70 px-2 py-1.5 border border-[var(--border)]/60">
                    <div className="text-[10px] text-[var(--muted)]">Speed</div>
                    <div className="text-[var(--fg)]">
                      {metrics.lastTokensPerSec > 0
                        ? `${metrics.lastTokensPerSec.toFixed(1)} tok/s`
                        : '—'}
                    </div>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction !== ''}
                  onClick={() => void handleToggleLoad()}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[11px] text-[var(--fg)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'load' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Zap className="w-3 h-3 text-[var(--accent-2)]" />
                  )}
                  {localState.modelLoaded ? 'Unload RAM' : 'Preload Model'}
                </button>
                <button
                  type="button"
                  disabled={busyAction !== ''}
                  onClick={() => void handleVerify()}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[11px] text-[var(--fg)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'verify' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  Verify Checksum
                </button>
              </div>
            </div>
          )}

          {/* Available Models Catalog */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wide">
              Offline AI Models
            </h3>
            {localState.catalog.map((spec) => {
              const isActive = spec.id === localState.installedModelId;
              const isThisDownloading = isDownloading && dl.modelId === spec.id;
              const isThisPaused = dl.status === 'paused' && dl.modelId === spec.id;
              const hasPartial = spec.partialBytes > 0 && !spec.installed;
              const lowRam = dev && dev.totalRamBytes > 0 && dev.totalRamBytes < spec.minRamBytes;
              const lowStorage =
                dev &&
                dev.availableStorageBytes > 0 &&
                !spec.installed &&
                dev.availableStorageBytes < spec.sizeBytes - spec.partialBytes + 500 * 1024 * 1024;

              return (
                <div
                  key={spec.id}
                  className={`rounded-xl border p-3 space-y-2.5 ${
                    isActive
                      ? 'border-[var(--accent)]/60 bg-[var(--accent)]/5'
                      : 'border-[var(--border)] bg-[var(--surface-2)]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--fg)]">{spec.name}</span>
                        {spec.recommended && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent)]/20 text-[var(--accent-2)] font-medium">
                            Recommended
                          </span>
                        )}
                        {spec.installed && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-medium">
                            Installed
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--muted)] mt-0.5">
                        {formatBytes(spec.sizeBytes)} · {spec.quantization} · {spec.maxContextTokens}{' '}
                        ctx · {spec.license || 'Apache-2.0'} · Free
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[var(--muted)] leading-relaxed">{spec.description}</p>

                  {lowRam && (
                    <div className="text-[11px] text-amber-300 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Recommended RAM: {formatBytes(spec.minRamBytes)}+
                    </div>
                  )}
                  {lowStorage && (
                    <div className="text-[11px] text-[var(--danger)] flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Low free storage — need ~{formatBytes(spec.sizeBytes - spec.partialBytes + 500 * 1024 * 1024)} free.
                    </div>
                  )}

                  {/* Progress bar during download / pause */}
                  {(isThisDownloading || isThisPaused || hasPartial) && !spec.installed && (
                    <div className="space-y-1">
                      <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent)] transition-all duration-300"
                          style={{
                            width: `${
                              isThisDownloading || isThisPaused
                                ? dl.progressPct
                                : Math.round((spec.partialBytes / Math.max(1, spec.sizeBytes)) * 100)
                            }%`,
                          }}
                        />
                      </div>
                      <div className="flex justify-between gap-2 text-[10px] font-mono-num text-[var(--muted)]">
                        <span className="truncate">
                          {dl.status === 'verifying' && dl.modelId === spec.id
                            ? 'Verifying SHA-256 checksum…'
                            : isThisPaused
                            ? `Paused · ${dl.error || 'saved for resume'}`
                            : isThisDownloading
                            ? dl.status === 'queued'
                              ? dl.error || 'Waiting for network…'
                              : dl.error || `Downloading${formatSpeed(dl.speedBytesPerSec) ? ` · ${formatSpeed(dl.speedBytesPerSec)}` : '…'}`
                            : 'Partial download saved'}
                        </span>
                        <span className="shrink-0">
                          {formatBytes(
                            isThisDownloading || isThisPaused ? dl.downloadedBytes : spec.partialBytes
                          )}{' '}
                          / {formatBytes(spec.sizeBytes)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  {localState.supported && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {!spec.installed && !isThisDownloading && (
                        <button
                          type="button"
                          disabled={busyAction !== '' || Boolean(lowStorage)}
                          onClick={() => void handleDownload(spec, false)}
                          className="min-h-[36px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {busyAction === `dl:${spec.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : hasPartial || isThisPaused ? (
                            <Play className="w-3.5 h-3.5" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          {hasPartial || isThisPaused ? 'Resume Download' : 'Download & Install'}
                        </button>
                      )}

                      {isThisDownloading && (
                        <button
                          type="button"
                          disabled={busyAction !== ''}
                          onClick={() => void handlePause()}
                          className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          Pause
                        </button>
                      )}

                      {spec.installed && !isActive && (
                        <button
                          type="button"
                          disabled={busyAction !== ''}
                          onClick={() => void handleActivate(spec.id)}
                          className="min-h-[36px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                        >
                          Use This Model
                        </button>
                      )}

                      {(spec.installed || hasPartial) &&
                        (confirmDeleteId === spec.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDelete(spec.id)}
                              className="min-h-[36px] px-3 rounded-lg bg-[var(--danger)] text-white text-xs font-medium cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-[var(--surface)] text-xs text-[var(--muted)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction !== ''}
                            onClick={() => setConfirmDeleteId(spec.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--danger)] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Performance & Download Preferences */}
          {localState.supported && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 space-y-3">
              <h3 className="text-xs font-semibold text-[var(--muted)] uppercase tracking-wide">
                Performance & Download Preferences
              </h3>

              <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                <div>
                  <div className="text-[var(--fg)] font-medium">Download on Wi-Fi only</div>
                  <div className="text-[11px] text-[var(--muted)]">
                    Always confirm before using mobile data
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.wifiOnly}
                  onChange={(e) => void updatePref({ wifiOnly: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                <div>
                  <div className="text-[var(--fg)] font-medium">Automatic model updates</div>
                  <div className="text-[11px] text-[var(--muted)]">
                    Off by default to protect storage & battery
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.autoUpdateModels}
                  onChange={(e) => void updatePref({ autoUpdateModels: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
              </label>

              <div className="space-y-1">
                <div className="text-xs text-[var(--fg)] font-medium">Performance Profile</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['fast', 'balanced', 'quality'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void applyProfile(p)}
                      className={`min-h-[34px] rounded-lg text-xs capitalize border cursor-pointer ${
                        prefs.performanceProfile === p
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                          : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-[var(--fg)] font-medium">Compute Backend</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'auto', label: 'Auto (GPU→CPU)' },
                    { id: 'gpu', label: 'GPU Only' },
                    { id: 'cpu', label: 'CPU Only' },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        void updatePref({ backendPreference: b.id as 'auto' | 'gpu' | 'cpu' })
                      }
                      className={`min-h-[34px] px-1 rounded-lg text-[11px] border cursor-pointer ${
                        prefs.backendPreference === b.id
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                          : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--fg)] font-medium">Max reply length</span>
                  <span className="font-mono-num text-[var(--muted)]">
                    {prefs.maxResponseTokens} tokens
                  </span>
                </div>
                <input
                  type="range"
                  min={192}
                  max={1024}
                  step={64}
                  value={prefs.maxResponseTokens}
                  onChange={(e) =>
                    void updatePref({ maxResponseTokens: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            </div>
          )}

          {!localState.supported && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 space-y-1.5 text-[11px] text-[var(--muted)] leading-relaxed">
              <div className="text-xs font-semibold text-[var(--fg)]">
                AI Performance &amp; Privacy Controls
              </div>
              <p>
                Device performance profiles (Fast / Balanced / Quality) and offline compute
                controls become active on Android devices with a downloaded local model.
              </p>
              <p>
                When connected, LEVEL UP automatically optimizes answer quality and response depth
                based on your goals.
              </p>
            </div>
          )}

          {/* Local Knowledge Library Section */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--fg)] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent-2)]" />
                Local Knowledge Library
              </h3>
              <span className="text-[10px] font-mono-num text-[var(--muted)]">
                v{kbStats.version} · {formatBytes(kbStats.storageBytes)}
              </span>
            </div>
            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              {kbStats.totalCount} structured offline articles ({kbStats.bundledCount} core
              {kbStats.downloadedCount > 0 ? ` + ${kbStats.downloadedCount} downloaded` : ''})
              retrieved locally to ground answers without retraining model weights on your private
              chats.
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              {kbStats.byDomain.map((d) => (
                <div
                  key={d.key}
                  className="rounded-lg bg-[var(--surface)]/70 border border-[var(--border)]/50 px-2 py-1 flex items-center justify-between gap-1"
                >
                  <span className="text-[var(--muted)] truncate">{d.label}</span>
                  <span className="font-mono-num text-[var(--fg)] shrink-0">{d.count}</span>
                </div>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer pt-1">
              <div>
                <div className="text-[var(--fg)] font-medium">Automatic knowledge updates</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Off by default; SHA-256 verified before saving
                </div>
              </div>
              <input
                type="checkbox"
                checked={kbStats.prefs.autoUpdate}
                onChange={(e) => {
                  saveKnowledgePrefs({ autoUpdate: e.target.checked });
                  setKbStats(getKnowledgeLibraryStats());
                }}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            {kbStatus && <p className="text-[11px] text-emerald-300">{kbStatus}</p>}
            {kbError && <p className="text-[11px] text-[var(--danger)]">{kbError}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={kbBusy || !isOnline}
                onClick={() => void handleCheckKnowledgeUpdate()}
                className="min-h-[34px] px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[11px] text-[var(--fg)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {kbBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                Check Knowledge Updates
              </button>
              {kbStats.downloadedCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetKnowledgePack}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] text-[var(--muted)] cursor-pointer"
                >
                  Reset Downloaded Pack
                </button>
              )}
            </div>
          </div>

          {onToggleOnlineAiDisabled && (
            <label className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 flex items-center justify-between gap-3 text-xs cursor-pointer">
              <div>
                <div className="text-[var(--fg)] font-medium">Disable Online Gemini AI completely</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Optional privacy/data switch. Blocks all cloud AI calls &amp; Web Search even in Auto mode.
                </div>
              </div>
              <input
                type="checkbox"
                checked={onlineAiDisabled}
                onChange={onToggleOnlineAiDisabled}
                className="w-4 h-4 accent-[var(--accent)] shrink-0"
              />
            </label>
          )}

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1 text-[11px] text-[var(--muted)] leading-relaxed">
            <div className="text-[var(--fg)] font-semibold">Privacy, Licensing &amp; Zero-Cost Guarantee</div>
            <p>
              • Open-Weight &amp; Free (₹0): Local Qwen2.5 models are redistributed under Apache-2.0
              from official LiteRT Hugging Face repositories with SHA-256 checksum verification
              before loading. No subscription, payment, or API key is required.
            </p>
            <p>
              • Private Storage &amp; No Paid Fallback: Downloaded models and knowledge packs stay
              inside private device storage. Sensitive personal logs remain isolated and are never
              used for training. If free online AI quota runs out, requests stop safely with zero
              paid fallback.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
