import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Compass,
  Footprints,
  History,
  MapPin,
  Pause,
  Pencil,
  Play,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GpsPoint, RunRecord, RunSplit, RunType, TaskItem } from '../../types/levelup';
import { makeId } from '../../lib/storage';
import { speakCue } from '../../lib/sound';
import {
  getPermissionsSnapshot,
  isNativePermissionsAvailable,
  openSystemPermissionSettings,
  requestLocationPermission,
  type PermissionSnapshot,
} from '../../lib/permissions';
import {
  getNativeRunSnapshot,
  isNativeLocationTrackingAvailable,
  pauseNativeRunTracking,
  resumeNativeRunTracking,
  startNativeRunTracking,
  stopNativeRunTracking,
  subscribeNativeRunTicks,
  type NativeLocationSnapshot,
} from '../../lib/nativeLocation';
import {
  clearWorkspaceDraft,
  loadWorkspaceDraft,
  saveWorkspaceDraft,
  type RunningDraft,
} from '../../lib/workspaceDrafts';
import {
  popTabHistory,
  pushTabHistory,
  useBackInterceptor,
} from '../../lib/backNavigation';
import { getOfflineRunRecommendation } from '../../lib/recommendations';
import { PermissionDialog } from '../PermissionDialog';
import { WorkspaceShell } from './WorkspaceShell';

interface RunningWorkspaceProps {
  runs: RunRecord[];
  distanceUnit: 'km' | 'mi';
  defaultRunType?: RunType;
  linkedTask?: TaskItem;
  onSaveRun: (run: RunRecord, markTaskId?: string) => void;
  onUpdateRun?: (run: RunRecord) => void;
  onDeleteRun?: (id: string) => void;
  onStartLinkedTask?: (taskId: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  onAbandonLinkedTask?: (taskId: string) => void;
  onOpenCardStudio: (run: RunRecord) => void;
  returnRouteLabel?: string;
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
  const totalSec = Math.round(secPerUnit);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function computeSplitsFromPoints(
  pts: GpsPoint[],
  unitMeters: number
): RunSplit[] {
  if (pts.length < 2) return [];
  const splits: RunSplit[] = [];
  let accumDist = 0;
  let splitStartTime = pts[0].ts;
  let nextSplitThreshold = unitMeters;
  let idx = 1;

  let prevAccumDist = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = haversineM(pts[i - 1], pts[i]);
    const segStartTs = pts[i - 1].ts;
    const segDt = Math.max(0, pts[i].ts - segStartTs);
    accumDist += d;
    while (accumDist >= nextSplitThreshold && d > 0) {
      const frac = Math.min(1, Math.max(0, (nextSplitThreshold - prevAccumDist) / d));
      const crossingTs = segStartTs + segDt * frac;
      const dur = Math.max(1, Math.round((crossingTs - splitStartTime) / 1000));
      splits.push({
        index: idx,
        distanceM: unitMeters,
        durationSec: dur,
        paceSecPerUnit: dur,
      });
      idx += 1;
      nextSplitThreshold += unitMeters;
      splitStartTime = crossingTs;
    }
    prevAccumDist = accumDist;
  }
  return splits;
}

export const RunningWorkspace: React.FC<RunningWorkspaceProps> = ({
  runs,
  distanceUnit,
  defaultRunType = 'easy',
  linkedTask,
  onSaveRun,
  onUpdateRun,
  onDeleteRun,
  onStartLinkedTask,
  onCompleteLinkedTask,
  onAbandonLinkedTask,
  onOpenCardStudio,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  type RunTab = 'dashboard' | 'live' | 'summary' | 'history';
  const unitMeters = distanceUnit === 'mi' ? 1609.344 : 1000;
  const nativeTracking = isNativeLocationTrackingAvailable();
  const initialDraft = useMemo(() => loadWorkspaceDraft<RunningDraft>('running'), []);

  const [tab, setTab] = useState<RunTab>(() => (initialDraft ? 'live' : 'dashboard'));
  const [tabHistory, setTabHistory] = useState<RunTab[]>(() =>
    initialDraft ? ['dashboard', 'live'] : ['dashboard']
  );
  const [runType, setRunType] = useState<RunType>(
    () => initialDraft?.runType || linkedTask?.runType || defaultRunType
  );
  const [title, setTitle] = useState(() => initialDraft?.title || linkedTask?.title || '');
  const [targetDist, setTargetDist] = useState(() =>
    initialDraft?.targetDist ||
    (linkedTask?.targetDistanceKm
      ? String(
          Math.round(
            (linkedTask.targetDistanceKm * 1000 / unitMeters) * 10
          ) / 10
        )
      : '')
  );
  const [autoPause, setAutoPause] = useState(() => initialDraft?.autoPause ?? true);
  const [audioEnabled, setAudioEnabled] = useState(() => initialDraft?.audioEnabled ?? true);

  const [trackingState, setTrackingState] = useState<'idle' | 'running' | 'paused'>(
    () => (initialDraft ? 'paused' : 'idle')
  );
  const [points, setPoints] = useState<GpsPoint[]>(() => initialDraft?.points || []);
  const [distanceM, setDistanceM] = useState(() => initialDraft?.distanceM || 0);
  const [elapsedSec, setElapsedSec] = useState(() => initialDraft?.elapsedSec || 0);
  const [movingSec, setMovingSec] = useState(() => initialDraft?.movingSec || 0);
  const [elevationGainM, setElevationGainM] = useState(() => initialDraft?.elevationGainM || 0);
  const [lastAccuracy, setLastAccuracy] = useState<number | null>(null);
  const [splits, setSplits] = useState<RunSplit[]>(() => initialDraft?.splits || []);
  const [gpsError, setGpsError] = useState('');
  const [selectedRun, setSelectedRun] = useState<RunRecord | null>(null);
  const [locDialogOpen, setLocDialogOpen] = useState(false);
  const [locSnap, setLocSnap] = useState<PermissionSnapshot | null>(null);
  const [tipDismissed, setTipDismissed] = useState(false);

  // Post-run / detail editing
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [rpeDraft, setRpeDraft] = useState<number | undefined>(undefined);

  const watchIdRef = useRef<number | null>(null);
  const nativeUnsubRef = useRef<(() => void) | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const lastSplitDistRef = useRef(0);
  const lastSplitTimeRef = useRef(0);
  const lastMoveTsRef = useRef<number>(Date.now());
  const pointsRef = useRef<GpsPoint[]>([]);
  const movingSecRef = useRef(0);
  const splitsCountRef = useRef(initialDraft?.splits?.length || 0);
  const audioEnabledRef = useRef(audioEnabled);

  pointsRef.current = points;
  movingSecRef.current = movingSec;
  splitsCountRef.current = splits.length;
  audioEnabledRef.current = audioEnabled;

  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (nativeUnsubRef.current) {
      nativeUnsubRef.current();
      nativeUnsubRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopGpsWatch();
  }, []);

  // Reconnect automatically if native Android foreground location service is already running
  useEffect(() => {
    if (!nativeTracking) return;
    let cancelled = false;
    void getNativeRunSnapshot().then(async (snap) => {
      if (cancelled || !snap || !snap.active) return;
      applyNativeSnapshot(snap);
      setTrackingState(snap.paused ? 'paused' : 'running');
      navigateTab('live');
      if (!snap.paused && !nativeUnsubRef.current) {
        const unsub = await subscribeNativeRunTicks((nextSnap) => applyNativeSnapshot(nextSnap));
        if (unsub && !cancelled) nativeUnsubRef.current = unsub;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [nativeTracking]);

  const applyNativeSnapshot = (snap: NativeLocationSnapshot) => {
    setPoints(snap.points || []);
    setDistanceM(snap.distanceM || 0);
    setElapsedSec(snap.elapsedSec || 0);
    setMovingSec(snap.movingSec || 0);
    setElevationGainM(snap.elevationGainM || 0);
    if (typeof snap.lastAccuracyM === 'number') setLastAccuracy(snap.lastAccuracyM);

    const computedSplits = computeSplitsFromPoints(snap.points || [], unitMeters);
    if (computedSplits.length > splitsCountRef.current && audioEnabledRef.current) {
      const latest = computedSplits[computedSplits.length - 1];
      speakCue(
        `${latest.index} ${distanceUnit === 'mi' ? 'mile' : 'kilometer'} completed. Pace ${formatPace(latest.paceSecPerUnit)}.`
      );
    }
    splitsCountRef.current = computedSplits.length;
    setSplits(computedSplits);
  };

  // Persist running draft while active or paused so background kills never lose recorded distance
  useEffect(() => {
    if (trackingState === 'idle') return;
    const draft: RunningDraft = {
      runType,
      title,
      targetDist,
      autoPause,
      audioEnabled,
      trackingState: trackingState === 'running' ? 'running' : 'paused',
      points,
      distanceM,
      elapsedSec,
      movingSec,
      elevationGainM,
      splits,
      lastTickAt: Date.now(),
      linkedTaskId: linkedTask?.id,
      updatedAt: new Date().toISOString(),
    };
    saveWorkspaceDraft('running', draft);
  }, [
    trackingState,
    runType,
    title,
    targetDist,
    autoPause,
    audioEnabled,
    points,
    distanceM,
    elapsedSec,
    movingSec,
    elevationGainM,
    splits,
    linkedTask?.id,
  ]);

  // Web/PWA clock tick (Native service handles its own clock cleanly in background)
  useEffect(() => {
    if (trackingState !== 'running' || nativeTracking) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      if (!autoPause || Date.now() - lastMoveTsRef.current < 8000) {
        setMovingSec((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [trackingState, autoPause, nativeTracking]);

  const startGpsWatchNow = async () => {
    setGpsError('');

    const isFreshStart = trackingState === 'idle';
    if (isFreshStart) {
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

    if (linkedTask && linkedTask.status === 'pending') {
      onStartLinkedTask?.(linkedTask.id);
    }

    navigateTab('live');
    lastMoveTsRef.current = Date.now();
    setTrackingState('running');

    // Use native Android Foreground Service on APK for locked-screen continuity
    if (nativeTracking) {
      const snap = isFreshStart
        ? await startNativeRunTracking({
            runType,
            title: title.trim() || `${RUN_MODES.find((m) => m.id === runType)?.label || 'Run'} Session`,
            unit: distanceUnit,
            autoPause,
          })
        : await resumeNativeRunTracking();

      if (snap && snap.error) {
        setTrackingState('idle');
        setGpsError('Location permission denied. Enable location access to record real GPS runs.');
        return;
      }

      if (!nativeUnsubRef.current) {
        const unsub = await subscribeNativeRunTicks((nextSnap) => applyNativeSnapshot(nextSnap));
        if (unsub) nativeUnsubRef.current = unsub;
      }
      return;
    }

    // Web / PWA fallback via Geolocation + Screen Wake Lock
    if (!('geolocation' in navigator)) {
      setGpsError('GPS geolocation is not available on this device.');
      setTrackingState('idle');
      return;
    }

    try {
      if ('wakeLock' in navigator) {
        wakeLockRef.current = await (
          navigator as unknown as {
            wakeLock: { request: (type: string) => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock.request('screen');
      }
    } catch {
      // Optional
    }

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

        const prevList = pointsRef.current;
        if (prevList.length > 0 && pt.accuracy > 60) return;

        if (prevList.length > 0) {
          const prev = prevList[prevList.length - 1];
          const delta = haversineM(prev, pt);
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
    if (!nativeTracking && !('geolocation' in navigator)) {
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

  const pauseTracking = async () => {
    if (nativeTracking) {
      const snap = await pauseNativeRunTracking();
      if (snap) applyNativeSnapshot(snap);
    } else {
      stopGpsWatch();
    }
    setTrackingState('paused');
    if (audioEnabled) speakCue('Run paused.');
  };

  const discardCurrentRun = async () => {
    if (nativeTracking) {
      await stopNativeRunTracking();
    }
    stopGpsWatch();
    clearWorkspaceDraft('running');
    setTrackingState('idle');
    setPoints([]);
    setDistanceM(0);
    setElapsedSec(0);
    setMovingSec(0);
    setElevationGainM(0);
    setSplits([]);
    setTab('dashboard');
    setTabHistory(['dashboard']);
  };

  const finishTracking = async () => {
    let finalPoints = points;
    let finalDistM = distanceM;
    let finalElapsed = elapsedSec;
    let finalMoving = movingSec;
    let finalElev = elevationGainM;
    let finalSplits = splits;

    if (nativeTracking) {
      const snap = await stopNativeRunTracking();
      if (snap) {
        finalPoints = snap.points || points;
        finalDistM = snap.distanceM ?? distanceM;
        finalElapsed = snap.elapsedSec ?? elapsedSec;
        finalMoving = snap.movingSec ?? movingSec;
        finalElev = snap.elevationGainM ?? elevationGainM;
        finalSplits = computeSplitsFromPoints(finalPoints, unitMeters);
      }
    }
    stopGpsWatch();

    if (finalDistM < 10 && finalPoints.length < 2) {
      clearWorkspaceDraft('running');
      setTrackingState('idle');
      setGpsError('Not enough real GPS movement recorded to save a route. No data was fabricated.');
      return;
    }

    const avgAcc =
      finalPoints.length > 0
        ? Math.round(finalPoints.reduce((s, p) => s + p.accuracy, 0) / finalPoints.length)
        : 0;
    const parsedTarget = parseFloat(targetDist);
    const targetDistanceM =
      Number.isFinite(parsedTarget) && parsedTarget > 0 ? Math.round(parsedTarget * unitMeters) : undefined;
    const modeLabel = RUN_MODES.find((m) => m.id === runType)?.label || 'Run';

    const record: RunRecord = {
      id: makeId('run'),
      taskId: linkedTask?.id,
      runType,
      title: title.trim() || `${modeLabel} Session`,
      points: finalPoints,
      distanceM: Math.round(finalDistM),
      targetDistanceM,
      elapsedSec: finalElapsed,
      movingSec: finalMoving,
      elevationGainM: Math.round(finalElev),
      splits: finalSplits,
      avgAccuracyM: avgAcc,
      createdAt: new Date().toISOString(),
    };

    onSaveRun(record, linkedTask?.id);
    clearWorkspaceDraft('running');
    setSelectedRun(record);
    setNotesDraft('');
    setRpeDraft(undefined);
    setEditingNotes(false);
    setTrackingState('idle');
    setTitle('');
    setPoints([]);
    setDistanceM(0);
    setElapsedSec(0);
    setMovingSec(0);
    setElevationGainM(0);
    setSplits([]);
    navigateTab('summary', { replaceCurrent: true });
    if (audioEnabled) speakCue('Run saved.');
  };

  const displayDist = distanceM / unitMeters;
  const avgPaceSec = displayDist > 0.02 ? movingSec / displayDist : 0;
  const parsedTargetUnit = parseFloat(targetDist);
  const targetPct =
    Number.isFinite(parsedTargetUnit) && parsedTargetUnit > 0
      ? Math.min(100, Math.round((displayDist / parsedTargetUnit) * 100))
      : null;

  const currentPaceSec = useMemo(() => {
    if (points.length < 2) return 0;
    const recent = points.slice(-6);
    let d = 0;
    for (let i = 1; i < recent.length; i++) d += haversineM(recent[i - 1], recent[i]);
    const dt = (recent[recent.length - 1].ts - recent[0].ts) / 1000;
    if (d < 8 || dt < 2) return 0;
    return (dt / d) * unitMeters;
  }, [points, unitMeters]);

  // Genuine Personal Records across recorded runs
  const runStats = useMemo(() => {
    let totalDistanceM = 0;
    let longestRun: RunRecord | null = null;
    let bestPace1k: RunRecord | null = null;
    let bestPace5k: RunRecord | null = null;
    let bestPace10k: RunRecord | null = null;

    for (const r of runs) {
      totalDistanceM += r.distanceM;
      if (!longestRun || r.distanceM > longestRun.distanceM) longestRun = r;
      if (r.distanceM >= 1000) {
        const p = r.movingSec / (r.distanceM / unitMeters);
        const bp = bestPace1k ? bestPace1k.movingSec / (bestPace1k.distanceM / unitMeters) : Infinity;
        if (p < bp) bestPace1k = r;
      }
      if (r.distanceM >= 5000) {
        const p = r.movingSec / (r.distanceM / unitMeters);
        const bp = bestPace5k ? bestPace5k.movingSec / (bestPace5k.distanceM / unitMeters) : Infinity;
        if (p < bp) bestPace5k = r;
      }
      if (r.distanceM >= 10000) {
        const p = r.movingSec / (r.distanceM / unitMeters);
        const bp = bestPace10k ? bestPace10k.movingSec / (bestPace10k.distanceM / unitMeters) : Infinity;
        if (p < bp) bestPace10k = r;
      }
    }
    return { totalDistanceM, longestRun, bestPace1k, bestPace5k, bestPace10k };
  }, [runs, unitMeters]);

  const secondaryTip = useMemo(() => getOfflineRunRecommendation(runs), [runs]);

  const renderRouteSvg = (routePts: GpsPoint[], typeForColor: RunType = runType) => {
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
          stroke={typeForColor === 'sprint' ? 'var(--gold)' : '#10b981'}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={sx} cy={sy} r="4.5" fill="var(--emerald)" />
        <circle cx={ex} cy={ey} r="4.5" fill="var(--accent)" />
      </svg>
    );
  };

  const navigateTab = (next: RunTab, options?: { replaceCurrent?: boolean }) => {
    setTab(next);
    setTabHistory((prev) => pushTabHistory(prev, next, options));
  };

  const RUN_TAB_LABELS: Record<RunTab, string> = {
    dashboard: 'Overview',
    live: 'Live Tracker',
    summary: 'Run Detail',
    history: 'History',
  };

  const handleRunBack = (): boolean => {
    if (tab === 'summary' && editingNotes) {
      setEditingNotes(false);
      return true;
    }
    const popped = popTabHistory(tabHistory);
    if (popped) {
      if (tab === 'summary' && popped.target !== 'summary') {
        setSelectedRun(null);
      }
      setTabHistory(popped.nextStack);
      setTab(popped.target);
      return true;
    }
    if (tab !== 'dashboard') {
      setSelectedRun(null);
      setTab('dashboard');
      setTabHistory(['dashboard']);
      return true;
    }
    return false;
  };

  useBackInterceptor(true, 25, handleRunBack);

  const summaryOriginTab =
    tab === 'summary' && tabHistory.length > 1 ? tabHistory[tabHistory.length - 2] : 'dashboard';
  const summaryOriginLabel = RUN_TAB_LABELS[summaryOriginTab] || 'Overview';

  const shellBackLabel = (() => {
    if (tab === 'summary' && editingNotes) return 'Run Detail';
    if (tabHistory.length > 1) return RUN_TAB_LABELS[tabHistory[tabHistory.length - 2]];
    if (tab !== 'dashboard') return 'Overview';
    return returnRouteLabel;
  })();

  return (
    <WorkspaceShell
      workspaceType="running"
      appTitle="Running & Outdoor"
      appSubtitle="Live GPS · Splits · Pace · PRs"
      accentColor="#10b981"
      icon={<Footprints className="w-5 h-5" />}
      linkedTask={linkedTask}
      hasActiveSession={trackingState !== 'idle'}
      activeSessionSummary={`Active run (${displayDist.toFixed(2)} ${distanceUnit} · ${formatDuration(movingSec)}) is saved as a draft.`}
      canGoBackInternally={tab !== 'dashboard' || editingNotes}
      backLabel={shellBackLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onAbandonLinkedTask={onAbandonLinkedTask}
      onDiscardActiveSession={() => void discardCurrentRun()}
      onBack={() => {
        if (!handleRunBack()) onBack();
      }}
      headerRight={
        <button
          type="button"
          onClick={() => setAudioEnabled((a) => !a)}
          aria-label="Toggle audio announcements"
          className="min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
        >
          {audioEnabled ? (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <VolumeX className="w-4 h-4 text-[var(--muted)]" />
          )}
          <span className="hidden sm:inline">{audioEnabled ? 'Audio On' : 'Muted'}</span>
        </button>
      }
    >
      {/* Top App Navigation */}
      <div className="flex gap-1.5 p-1 rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-x-auto">
        {([
          { id: 'dashboard' as const, label: 'Start & Overview' },
          { id: 'live' as const, label: trackingState !== 'idle' ? 'Live Tracker ●' : 'Live Tracker' },
          ...(selectedRun ? [{ id: 'summary' as const, label: 'Run Detail' }] : []),
          { id: 'history' as const, label: `History (${runs.length})` },
        ]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => navigateTab(t.id)}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
              tab === t.id
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-3.5">
          {trackingState !== 'idle' && (
            <div className="rounded-2xl border border-emerald-500/45 bg-[var(--surface)] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-semibold text-emerald-400">
                  {trackingState === 'running' ? 'Run Recording Live' : 'Paused Run Draft'}
                </div>
                <div className="font-mono-num text-lg font-semibold text-[var(--fg)]">
                  {displayDist.toFixed(2)} {distanceUnit} · {formatDuration(movingSec)}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigateTab('live')}
                  className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Open Live Tracker
                </button>
                <button
                  type="button"
                  onClick={() => void discardCurrentRun()}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--danger)] cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* Setup & Start Card */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold">Start Outdoor Run</h2>
                <p className="text-xs text-[var(--muted)]">
                  Real device GPS · automatic split alerts · zero fabricated routes
                </p>
              </div>
              <Activity className="w-5 h-5 text-emerald-400" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {RUN_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={trackingState !== 'idle'}
                  onClick={() => setRunType(m.id)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    runType === m.id
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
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

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                disabled={trackingState !== 'idle'}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Session title (optional)"
                className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
              <input
                type="number"
                min="0"
                step="0.5"
                disabled={trackingState !== 'idle'}
                value={targetDist}
                onChange={(e) => setTargetDist(e.target.value)}
                placeholder={`Target (${distanceUnit})`}
                aria-label={`Target distance in ${distanceUnit}`}
                className="w-full sm:w-36 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm font-mono-num text-[var(--fg)] sm:text-center"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
              <label className="flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPause}
                  onChange={(e) => setAutoPause(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                />
                Auto-pause when stationary
              </label>

              {trackingState === 'idle' ? (
                <button
                  type="button"
                  onClick={() => void startTracking()}
                  className="min-h-[40px] px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Start Run
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTab('live')}
                  className="min-h-[40px] px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Return to Live Run
                </button>
              )}
            </div>
          </div>

          {/* Totals & Genuine Personal Records */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-0.5">
              <div className="text-[11px] text-[var(--muted)]">Total Distance</div>
              <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                {(runStats.totalDistanceM / unitMeters).toFixed(1)} {distanceUnit}
              </div>
              <div className="text-[11px] text-[var(--muted)]">{runs.length} recorded runs</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-0.5">
              <div className="text-[11px] text-[var(--muted)]">Longest Run</div>
              <div className="font-mono-num text-xl font-semibold text-emerald-400">
                {runStats.longestRun
                  ? `${(runStats.longestRun.distanceM / unitMeters).toFixed(2)} ${distanceUnit}`
                  : '--'}
              </div>
              <div className="text-[11px] text-[var(--muted)] truncate">
                {runStats.longestRun?.title || 'No runs yet'}
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-0.5">
              <div className="text-[11px] text-[var(--muted)]">Best 1K+ Pace</div>
              <div className="font-mono-num text-xl font-semibold text-[var(--gold)]">
                {runStats.bestPace1k
                  ? formatPace(runStats.bestPace1k.movingSec / (runStats.bestPace1k.distanceM / unitMeters))
                  : '--:--'}
              </div>
              <div className="text-[11px] text-[var(--muted)]">min/{distanceUnit}</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-0.5">
              <div className="text-[11px] text-[var(--muted)]">Best 5K+ Pace</div>
              <div className="font-mono-num text-xl font-semibold text-[var(--gold)]">
                {runStats.bestPace5k
                  ? formatPace(runStats.bestPace5k.movingSec / (runStats.bestPace5k.distanceM / unitMeters))
                  : '--:--'}
              </div>
              <div className="text-[11px] text-[var(--muted)]">min/{distanceUnit}</div>
            </div>
          </div>

          {secondaryTip && !tipDismissed && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-[var(--fg)]">{secondaryTip.headline}</div>
                  <p className="text-xs text-[var(--muted)] mt-0.5">{secondaryTip.detail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTipDismissed(true)}
                aria-label="Dismiss suggestion"
                className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 2. LIVE RUN HUD */}
      {tab === 'live' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
                {RUN_MODES.find((m) => m.id === runType)?.label || 'Run'} ·{' '}
                {trackingState === 'running' ? 'Live Recording' : trackingState === 'paused' ? 'Paused' : 'Ready'}
              </div>
              <div className="font-display text-lg font-semibold text-[var(--fg)]">
                {title.trim() || `${RUN_MODES.find((m) => m.id === runType)?.label || 'Run'} Session`}
              </div>
            </div>
            {lastAccuracy !== null && (
              <div className="flex items-center gap-1.5 text-xs font-mono-num text-[var(--muted)] px-2.5 py-1 rounded-lg bg-[var(--surface-2)]">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <span>GPS ±{lastAccuracy}m</span>
              </div>
            )}
          </div>

          {/* Target Distance Progress Bar */}
          {targetPct !== null && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono-num text-[var(--muted)]">
                <span>Target Progress ({parsedTargetUnit} {distanceUnit})</span>
                <span className="text-emerald-400 font-semibold">{targetPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${targetPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Sports HUD Telemetry */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-2.5 sm:p-3">
              <div className="text-[11px] text-[var(--muted)]">Distance ({distanceUnit})</div>
              <div className="font-mono-num text-2xl font-semibold mt-0.5 text-[var(--fg)]">
                {displayDist.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-2.5 sm:p-3">
              <div className="text-[11px] text-[var(--muted)]">Moving Time</div>
              <div className="font-mono-num text-2xl font-semibold mt-0.5 text-[var(--fg)]">
                {formatDuration(movingSec)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-2.5 sm:p-3">
              <div className="text-[11px] text-[var(--muted)]">Avg Pace /{distanceUnit}</div>
              <div className="font-mono-num text-xl font-semibold mt-1 text-emerald-400">
                {formatPace(avgPaceSec)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-2.5 sm:p-3">
              <div className="text-[11px] text-[var(--muted)]">Current / Elev</div>
              <div className="font-mono-num text-base font-semibold mt-1.5 text-[var(--fg)]">
                {formatPace(currentPaceSec)} · +{Math.round(elevationGainM)}m
              </div>
            </div>
          </div>

          {renderRouteSvg(points)}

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
                className="accent-emerald-500 w-4 h-4"
              />
              Auto-pause stationary
            </label>
            <div className="flex items-center gap-2.5">
              {trackingState !== 'running' ? (
                <button
                  type="button"
                  onClick={() => void startTracking()}
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>{trackingState === 'paused' ? 'Resume GPS' : 'Start Run'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void pauseTracking()}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--surface-2)] text-[var(--fg)] text-xs font-medium flex items-center gap-2 cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </button>
              )}
              {trackingState !== 'idle' && (
                <button
                  type="button"
                  onClick={() => void finishTracking()}
                  className="min-h-[42px] px-4 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-xs font-semibold text-emerald-400 flex items-center gap-2 cursor-pointer"
                >
                  <Square className="w-4 h-4" />
                  <span>Finish & Save</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[var(--muted)]">
            {nativeTracking
              ? 'Native Android foreground GPS service keeps tracking during active runs while locked or minimized.'
              : 'Keep LEVEL UP open during your run for continuous GPS route recording. Screen wake-lock is requested automatically.'}
          </p>
        </div>
      )}

      {/* 3. RUN SUMMARY / DETAIL */}
      {tab === 'summary' && selectedRun && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--fg)]">{selectedRun.title}</h3>
              <p className="text-xs text-[var(--muted)]">
                {new Date(selectedRun.createdAt).toLocaleString()} · {selectedRun.runType} · avg accuracy ±{selectedRun.avgAccuracyM}m
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleRunBack()}
                className="min-h-[36px] px-3 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to {summaryOriginLabel}
              </button>
              <button
                type="button"
                onClick={() => onOpenCardStudio(selectedRun)}
                className="min-h-[36px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Activity Card
              </button>
              {onUpdateRun && (
                <button
                  type="button"
                  onClick={() => {
                    setNotesDraft(selectedRun.notes || '');
                    setRpeDraft(selectedRun.rpe);
                    setEditingNotes((v) => !v);
                  }}
                  aria-label="Edit notes or effort"
                  className="min-w-[36px] min-h-[36px] rounded-xl border border-[var(--border)] flex items-center justify-center text-[var(--muted)] cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[var(--surface-2)]/60 p-3">
              <div className="text-xs text-[var(--muted)]">Distance</div>
              <div className="font-mono-num text-xl font-semibold">
                {(selectedRun.distanceM / unitMeters).toFixed(2)} {distanceUnit}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/60 p-3">
              <div className="text-xs text-[var(--muted)]">Moving Time</div>
              <div className="font-mono-num text-xl font-semibold">{formatDuration(selectedRun.movingSec)}</div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/60 p-3">
              <div className="text-xs text-[var(--muted)]">Avg Pace</div>
              <div className="font-mono-num text-xl font-semibold text-emerald-400">
                {formatPace(selectedRun.movingSec / Math.max(0.01, selectedRun.distanceM / unitMeters))} /{distanceUnit}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/60 p-3">
              <div className="text-xs text-[var(--muted)]">Elevation Gain</div>
              <div className="font-mono-num text-xl font-semibold">+{selectedRun.elevationGainM}m</div>
            </div>
          </div>

          {renderRouteSvg(selectedRun.points, selectedRun.runType)}

          {editingNotes && onUpdateRun && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-4 space-y-3">
              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--fg)]">Perceived Effort (RPE 1–10)</div>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRpeDraft(val)}
                      className={`min-w-[34px] min-h-[34px] rounded-lg font-mono-num text-xs cursor-pointer ${
                        rpeDraft === val
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="How did breathing, legs, and pacing feel?"
                className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
              />
              <button
                type="button"
                onClick={() => {
                  const updated: RunRecord = {
                    ...selectedRun,
                    rpe: rpeDraft,
                    notes: notesDraft.trim() || undefined,
                  };
                  onUpdateRun(updated);
                  setSelectedRun(updated);
                  setEditingNotes(false);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Save Run Notes
              </button>
            </div>
          )}

          {(selectedRun.notes || selectedRun.rpe) && !editingNotes && (
            <div className="rounded-xl bg-[var(--surface-2)]/40 px-4 py-3 text-xs text-[var(--muted)] space-y-1">
              {selectedRun.rpe && <div className="text-[var(--fg)] font-medium">Effort RPE: {selectedRun.rpe}/10</div>}
              {selectedRun.notes && <div>{selectedRun.notes}</div>}
            </div>
          )}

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

      {/* 4. HISTORY & PRs */}
      {tab === 'history' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-400" />
              Running History
            </h3>
            {runStats.bestPace5k && (
              <span className="text-xs font-mono-num text-[var(--gold)] flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" />
                Best 5K+: {formatPace(runStats.bestPace5k.movingSec / (runStats.bestPace5k.distanceM / unitMeters))} /{distanceUnit}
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
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRun(r);
                      navigateTab('summary');
                    }}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="text-sm font-medium text-[var(--fg)] leading-snug break-words">{r.title}</div>
                    <div className="text-xs text-[var(--muted)] font-mono-num">
                      {new Date(r.createdAt).toLocaleDateString()} · {(r.distanceM / unitMeters).toFixed(2)} {distanceUnit} ·{' '}
                      {formatDuration(r.movingSec)} · {r.runType}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenCardStudio(r)}
                      className="min-h-[36px] px-3 rounded-lg text-xs text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                    >
                      Card
                    </button>
                    {onDeleteRun && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteRun(r.id);
                          if (selectedRun?.id === r.id) setSelectedRun(null);
                        }}
                        aria-label="Delete run"
                        className="min-w-[34px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <PermissionDialog
        open={locDialogOpen}
        title="Enable Running GPS"
        description="LEVEL UP needs location access to record your running route, calculate distance, and measure live pace."
        accessLevel={
          nativeTracking
            ? 'While using the app or during an active tracked run with the ongoing GPS notification.'
            : 'While using the app (foreground location).'
        }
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
    </WorkspaceShell>
  );
};
