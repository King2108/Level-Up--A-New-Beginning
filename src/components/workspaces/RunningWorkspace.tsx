import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  MapPin,
  Pause,
  Play,
  Share2,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GpsPoint, RunRecord, RunSplit, RunType } from '../../types/levelup';
import { makeId } from '../../lib/storage';
import { speakCue } from '../../lib/sound';
import {
  getPermissionsSnapshot,
  isNativePermissionsAvailable,
  openSystemPermissionSettings,
  requestLocationPermission,
  type PermissionSnapshot,
} from '../../lib/permissions';
import { PermissionDialog } from '../PermissionDialog';

interface RunningWorkspaceProps {
  runs: RunRecord[];
  distanceUnit: 'km' | 'mi';
  defaultRunType?: RunType;
  linkedTaskId?: string;
  onSaveRun: (run: RunRecord, markTaskId?: string) => void;
  onOpenCardStudio: (run: RunRecord) => void;
  onBack: () => void;
}

const RUN_MODES: { id: RunType; label: string; guide: string }[] = [
  { id: 'easy', label: 'Easy Jog', guide: 'Conversational pace. Warm-up: 5 min brisk walk. Cooldown: easy walk + light calf stretch.' },
  { id: 'endurance', label: 'Endurance', guide: 'Steady aerobic rhythm. Stay relaxed in shoulders and hydrate after finishing.' },
  { id: 'tempo', label: 'Tempo', guide: 'Comfortably hard sustained effort. Warm-up 10 min easy, cooldown 8 min easy.' },
  { id: 'interval', label: 'Intervals', guide: 'Structured fast repeats with full walking/jogging recoveries between efforts.' },
  { id: 'sprint', label: 'Sprint', guide: 'High-speed neuromuscular efforts. Mandatory 10 min dynamic warm-up & full recovery.' },
];

function haversineM(a: GpsPoint, b: GpsPoint): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatPace(secPerUnit: number): string {
  if (!Number.isFinite(secPerUnit) || secPerUnit <= 0 || secPerUnit > 3600) return '--:--';
  const m = Math.floor(secPerUnit / 60);
  const s = Math.round(secPerUnit % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const RunningWorkspace: React.FC<RunningWorkspaceProps> = ({
  runs,
  distanceUnit,
  defaultRunType = 'easy',
  linkedTaskId,
  onSaveRun,
  onOpenCardStudio,
  onBack,
}) => {
  const unitMeters = distanceUnit === 'mi' ? 1609.344 : 1000;
  const [runType, setRunType] = useState<RunType>(defaultRunType);
  const [title, setTitle] = useState('');
  const [targetDist, setTargetDist] = useState('');
  const [autoPause, setAutoPause] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);

  const [trackingState, setTrackingState] = useState<'idle' | 'running' | 'paused'>('idle');
  const [points, setPoints] = useState<GpsPoint[]>([]);
  const [distanceM, setDistanceM] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [movingSec, setMovingSec] = useState(0);
  const [elevationGainM, setElevationGainM] = useState(0);
  const [lastAccuracy, setLastAccuracy] = useState<number | null>(null);
  const [splits, setSplits] = useState<RunSplit[]>([]);
  const [gpsError, setGpsError] = useState('');
  const [selectedRun, setSelectedRun] = useState<RunRecord | null>(null);
  const [locDialogOpen, setLocDialogOpen] = useState(false);
  const [locSnap, setLocSnap] = useState<PermissionSnapshot | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const lastSplitDistRef = useRef(0);
  const lastSplitTimeRef = useRef(0);
  const lastMoveTsRef = useRef<number>(Date.now());
  const pointsRef = useRef<GpsPoint[]>([]);
  const movingSecRef = useRef(0);
  const elapsedSecRef = useRef(0);

  pointsRef.current = points;
  movingSecRef.current = movingSec;
  elapsedSecRef.current = elapsedSec;

  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopGpsWatch();
  }, []);

  // Active clock tick
  useEffect(() => {
    if (trackingState !== 'running') return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      if (!autoPause || Date.now() - lastMoveTsRef.current < 8000) {
        setMovingSec((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [trackingState, autoPause]);

  const startGpsWatchNow = async () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError('GPS geolocation is not available on this device.');
      return;
    }

    // Request Screen Wake Lock so phone keeps GPS alive while screen is open
    try {
      if ('wakeLock' in navigator) {
        wakeLockRef.current = await (navigator as unknown as { wakeLock: { request: (type: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock.request('screen');
      }
    } catch {
      // Optional enhancement
    }

    if (trackingState === 'idle') {
      setPoints([]);
      setDistanceM(0);
      setElapsedSec(0);
      setMovingSec(0);
      setElevationGainM(0);
      setSplits([]);
      lastSplitDistRef.current = 0;
      lastSplitTimeRef.current = 0;
      if (audioEnabled) speakCue(`Starting ${runType} run. GPS tracking active.`);
    }

    lastMoveTsRef.current = Date.now();
    setTrackingState('running');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const pt: GpsPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          alt: typeof pos.coords.altitude === 'number' ? pos.coords.altitude : null,
          ts: pos.timestamp || Date.now(),
          accuracy: Math.round(pos.coords.accuracy || 0),
        };
        setLastAccuracy(pt.accuracy);

        // Ignore wildly inaccurate initial fixes > 60m when we already have points
        const prevList = pointsRef.current;
        if (prevList.length > 0 && pt.accuracy > 60) return;

        if (prevList.length > 0) {
          const prev = prevList[prevList.length - 1];
          const delta = haversineM(prev, pt);
          // Filter GPS jitter under 2.5m
          if (delta < 2.5) return;
          lastMoveTsRef.current = Date.now();

          if (pt.alt !== null && prev.alt !== null && pt.alt > prev.alt) {
            setElevationGainM((e) => e + (pt.alt! - prev.alt!));
          }

          setDistanceM((prevDist) => {
            const nextDist = prevDist + delta;
            const splitCount = Math.floor(nextDist / unitMeters);
            const prevSplitCount = Math.floor(lastSplitDistRef.current / unitMeters);
            if (splitCount > prevSplitCount) {
              const splitDur = Math.max(1, movingSecRef.current - lastSplitTimeRef.current);
              const split: RunSplit = {
                index: splitCount,
                distanceM: unitMeters,
                durationSec: splitDur,
                paceSecPerUnit: splitDur,
              };
              setSplits((s) => [...s, split]);
              lastSplitDistRef.current = nextDist;
              lastSplitTimeRef.current = movingSecRef.current;
              if (audioEnabled) {
                speakCue(
                  `${splitCount} ${distanceUnit === 'mi' ? 'mile' : 'kilometer'} completed. Pace ${formatPace(splitDur)}.`
                );
              }
            }
            return nextDist;
          });
        }

        setPoints((prev) => [...prev, pt]);
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Location permission denied. Enable location access to record real GPS runs.'
            : 'Waiting for a clearer GPS signal… Move outdoors with sky visibility.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
  };

  const startTracking = async () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError('GPS geolocation is not available on this device.');
      return;
    }
    const snap = await getPermissionsSnapshot();
    setLocSnap(snap);
    if (snap.location === 'granted' || snap.location === 'approximate') {
      if (!snap.locationServicesEnabled) {
        setGpsError('Please turn on your device Location / GPS switch before starting a run.');
        return;
      }
      await startGpsWatchNow();
      return;
    }
    // Explain purpose before invoking OS permission dialog
    setLocDialogOpen(true);
  };

  const handleConfirmLocation = async () => {
    setLocDialogOpen(false);
    if (isNativePermissionsAvailable()) {
      const next = await requestLocationPermission();
      setLocSnap(next);
      if (next.location === 'granted' || next.location === 'approximate') {
        if (!next.locationServicesEnabled) {
          setGpsError('Location is allowed, but device GPS is switched off. Turn on Location to start.');
          return;
        }
        await startGpsWatchNow();
      } else {
        setGpsError('Location permission was not granted. You can enable it anytime in Settings → Permissions & Privacy.');
      }
      return;
    }
    await startGpsWatchNow();
  };

  const pauseTracking = () => {
    stopGpsWatch();
    setTrackingState('paused');
    if (audioEnabled) speakCue('Run paused.');
  };

  const finishTracking = () => {
    stopGpsWatch();
    if (distanceM < 10 && points.length < 2) {
      setTrackingState('idle');
      setGpsError('Not enough real GPS movement recorded to save a route. No data was fabricated.');
      return;
    }

    const avgAcc =
      points.length > 0
        ? Math.round(points.reduce((s, p) => s + p.accuracy, 0) / points.length)
        : 0;
    const modeLabel = RUN_MODES.find((m) => m.id === runType)?.label || 'Run';
    const record: RunRecord = {
      id: makeId('run'),
      taskId: linkedTaskId,
      runType,
      title: title.trim() || `${modeLabel} Session`,
      points,
      distanceM: Math.round(distanceM),
      elapsedSec,
      movingSec,
      elevationGainM: Math.round(elevationGainM),
      splits,
      avgAccuracyM: avgAcc,
      createdAt: new Date().toISOString(),
    };

    onSaveRun(record, linkedTaskId);
    setSelectedRun(record);
    setTrackingState('idle');
    setTitle('');
    setPoints([]);
    setDistanceM(0);
    setElapsedSec(0);
    setMovingSec(0);
    setElevationGainM(0);
    setSplits([]);
    if (audioEnabled) speakCue('Run saved.');
  };

  const displayDist = distanceM / unitMeters;
  const avgPaceSec = displayDist > 0.02 ? movingSec / displayDist : 0;

  // Compute current pace from last ~100m or last 20s
  const currentPaceSec = useMemo(() => {
    if (points.length < 2) return 0;
    const recent = points.slice(-6);
    let d = 0;
    for (let i = 1; i < recent.length; i++) d += haversineM(recent[i - 1], recent[i]);
    const dt = (recent[recent.length - 1].ts - recent[0].ts) / 1000;
    if (d < 8 || dt < 2) return 0;
    return (dt / d) * unitMeters;
  }, [points, unitMeters]);

  const personalBest5k = useMemo(() => {
    const fiveKs = runs.filter((r) => r.distanceM >= 5000);
    if (fiveKs.length === 0) return null;
    return fiveKs.reduce((best, r) => {
      const p = r.movingSec / (r.distanceM / unitMeters);
      const bp = best.movingSec / (best.distanceM / unitMeters);
      return p < bp ? r : best;
    });
  }, [runs, unitMeters]);

  const renderRouteSvg = (routePts: GpsPoint[]) => {
    if (routePts.length < 2) {
      return (
        <div className="h-44 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/50 flex flex-col items-center justify-center gap-2 text-center p-4">
          <Compass className="w-6 h-6 text-[var(--muted)]" />
          <p className="text-xs text-[var(--muted)]">
            Live GPS route polyline appears here once real coordinates are received.
          </p>
        </div>
      );
    }
    const lats = routePts.map((p) => p.lat);
    const lngs = routePts.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = maxLat - minLat || 0.0005;
    const lngSpan = maxLng - minLng || 0.0005;

    const poly = routePts
      .map((p) => {
        const x = 16 + ((p.lng - minLng) / lngSpan) * 288;
        const y = 144 - ((p.lat - minLat) / latSpan) * 124;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const startPt = routePts[0];
    const endPt = routePts[routePts.length - 1];
    const sx = 16 + ((startPt.lng - minLng) / lngSpan) * 288;
    const sy = 144 - ((startPt.lat - minLat) / latSpan) * 124;
    const ex = 16 + ((endPt.lng - minLng) / lngSpan) * 288;
    const ey = 144 - ((endPt.lat - minLat) / latSpan) * 124;

    return (
      <svg viewBox="0 0 320 160" className="w-full h-44 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70">
        <polyline
          points={poly}
          fill="none"
          stroke={runType === 'sprint' ? 'var(--gold)' : 'var(--accent-2)'}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={sx} cy={sy} r="4.5" fill="var(--emerald)" />
        <circle cx={ex} cy={ey} r="4.5" fill="var(--accent)" />
      </svg>
    );
  };

  return (
    <div className="space-y-5 animate-lu-rise">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Tasks</span>
        </button>
        <button
          type="button"
          onClick={() => setAudioEnabled((a) => !a)}
          aria-label="Toggle audio announcements"
          className="min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
        >
          {audioEnabled ? <Volume2 className="w-4 h-4 text-[var(--accent-2)]" /> : <VolumeX className="w-4 h-4 text-[var(--muted)]" />}
          <span>{audioEnabled ? 'Audio cues on' : 'Muted'}</span>
        </button>
      </div>

      {/* Mode Selector */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">Running GPS Tracker</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Real device geolocation · zero fabricated routes or pace data
            </p>
          </div>
          {lastAccuracy !== null && (
            <div className="flex items-center gap-1.5 text-xs font-mono-num text-[var(--muted)]">
              <MapPin className="w-3.5 h-3.5 text-[var(--emerald)]" />
              <span>±{lastAccuracy}m</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {RUN_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={trackingState !== 'idle'}
              onClick={() => setRunType(m.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                runType === m.id
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-[var(--muted)] leading-relaxed">
          {RUN_MODES.find((m) => m.id === runType)?.guide}
        </p>

        {trackingState === 'idle' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Session title (optional)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
            />
            <input
              type="number"
              min="0"
              step="0.5"
              value={targetDist}
              onChange={(e) => setTargetDist(e.target.value)}
              placeholder={`Target distance (${distanceUnit}, optional)`}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
            />
          </div>
        )}

        {/* Live Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
            <div className="text-xs text-[var(--muted)]">Distance ({distanceUnit})</div>
            <div className="font-mono-num text-2xl font-semibold mt-1">{displayDist.toFixed(2)}</div>
          </div>
          <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
            <div className="text-xs text-[var(--muted)]">Moving Time</div>
            <div className="font-mono-num text-2xl font-semibold mt-1">{formatDuration(movingSec)}</div>
          </div>
          <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
            <div className="text-xs text-[var(--muted)]">Avg Pace /{distanceUnit}</div>
            <div className="font-mono-num text-2xl font-semibold mt-1">{formatPace(avgPaceSec)}</div>
          </div>
          <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
            <div className="text-xs text-[var(--muted)]">Current / Elev</div>
            <div className="font-mono-num text-lg font-semibold mt-1.5">
              {formatPace(currentPaceSec)} · +{Math.round(elevationGainM)}m
            </div>
          </div>
        </div>

        {renderRouteSvg(selectedRun && trackingState === 'idle' ? selectedRun.points : points)}

        {gpsError && (
          <p className="text-xs text-[var(--danger)] bg-[var(--surface-2)] rounded-xl px-3.5 py-2.5">
            {gpsError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={autoPause}
              onChange={(e) => setAutoPause(e.target.checked)}
              className="accent-[var(--accent)] w-4 h-4"
            />
            Auto-pause when stationary
          </label>
          <div className="flex items-center gap-2.5">
            {trackingState !== 'running' ? (
              <button
                type="button"
                onClick={startTracking}
                className="min-h-[46px] px-6 rounded-xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{trackingState === 'paused' ? 'Resume GPS' : 'Start Run'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={pauseTracking}
                className="min-h-[46px] px-5 rounded-xl bg-[var(--surface-2)] text-[var(--fg)] text-sm font-medium flex items-center gap-2 cursor-pointer"
              >
                <Pause className="w-4 h-4" />
                <span>Pause</span>
              </button>
            )}
            {trackingState !== 'idle' && (
              <button
                type="button"
                onClick={finishTracking}
                className="min-h-[46px] px-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--emerald)] flex items-center gap-2 cursor-pointer"
              >
                <Square className="w-4 h-4" />
                <span>Finish & Save</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-[11px] text-[var(--muted)]">
          Keep LEVEL UP open during your run for continuous GPS route recording. Screen sleep is
          paused automatically while tracking.
        </p>
      </div>

      <PermissionDialog
        open={locDialogOpen}
        title="Enable Running GPS"
        description="LEVEL UP needs location access to record your running route, calculate distance, and measure live pace."
        accessLevel="While using the app only (foreground location). LEVEL UP does not request background location."
        deniedNote={
          locSnap?.location === 'permanently_denied'
            ? 'Location is currently turned off in system settings. Enable it there to record outdoor GPS routes.'
            : 'If you decline, all other features—Gym, Study, Planning, and manual logs—remain available.'
        }
        isSettingsFallback={locSnap?.location === 'permanently_denied'}
        onConfirm={() => void handleConfirmLocation()}
        onCancel={() => setLocDialogOpen(false)}
        onOpenSettings={() => {
          setLocDialogOpen(false);
          void openSystemPermissionSettings('app');
        }}
      />

      {/* Selected Run Summary */}
      {selectedRun && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold">{selectedRun.title}</h3>
              <p className="text-xs text-[var(--muted)]">
                {new Date(selectedRun.createdAt).toLocaleString()} · {selectedRun.runType} · avg accuracy ±{selectedRun.avgAccuracyM}m
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenCardStudio(selectedRun)}
              className="min-h-[42px] px-4 rounded-xl bg-[var(--accent-soft)] text-[var(--fg)] text-xs font-medium flex items-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[var(--accent)]" />
              <span>Generate Activity Card</span>
            </button>
          </div>
          {selectedRun.splits.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--muted)] border-b border-[var(--border)]">
                  <tr>
                    <th className="py-2 pr-4">Split ({distanceUnit})</th>
                    <th className="py-2 pr-4">Duration</th>
                    <th className="py-2">Pace /{distanceUnit}</th>
                  </tr>
                </thead>
                <tbody className="font-mono-num">
                  {selectedRun.splits.map((s) => (
                    <tr key={s.index} className="border-b border-[var(--border)]/60">
                      <td className="py-2 pr-4">{s.index}</td>
                      <td className="py-2 pr-4">{formatDuration(s.durationSec)}</td>
                      <td className="py-2">{formatPace(s.paceSecPerUnit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* History & PRs */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold">Running History</h3>
          {personalBest5k && (
            <span className="text-xs font-mono-num text-[var(--gold)]">
              Best 5K+ pace: {formatPace(personalBest5k.movingSec / (personalBest5k.distanceM / unitMeters))} /{distanceUnit}
            </span>
          )}
        </div>
        {runs.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            No runs recorded yet. Start a live outdoor GPS session to build your history.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {[...runs].reverse().map((r) => (
              <div
                key={r.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => setSelectedRun(r)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="text-sm font-medium text-[var(--fg)] truncate">{r.title}</div>
                  <div className="text-xs text-[var(--muted)] font-mono-num">
                    {(r.distanceM / unitMeters).toFixed(2)} {distanceUnit} · {formatDuration(r.movingSec)} · {r.runType}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCardStudio(r)}
                  className="min-h-[38px] px-3 rounded-lg text-xs text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer shrink-0"
                >
                  Card
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
