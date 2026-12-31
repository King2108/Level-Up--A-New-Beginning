import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Dumbbell,
  RefreshCw,
  ShieldAlert,
  SwitchCamera,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import type {
  WakeUpAlarm,
  WakeUpHistoryRecord,
  WakeUpMissionType,
  WakeUpSettings,
} from '../types/levelup';
import {
  getMissionTarget,
  WAKEUP_DIFFICULTY_META,
  WAKEUP_MISSION_META,
} from '../lib/wakeupEngine';
import {
  LandmarkSmoother,
  PlankHoldTracker,
  PushUpRepCounter,
  SquatRepCounter,
} from '../lib/poseAnalysis';
import {
  drawPoseOverlay,
  estimateVideoLuminance,
  getPoseLandmarker,
  openCameraStream,
  stopCameraStream,
} from '../lib/poseDetector';
import { playAlarmTone, playRestCompleteBeep, speakCue, vibratePattern } from '../lib/sound';
import {
  isNativeAlarmAvailable,
  nativeSetWakeUpAlarmState,
  nativeStopAlarmRinging,
} from '../lib/nativeAlarm';
import { useBackInterceptor } from '../lib/backNavigation';
import { makeId } from '../lib/storage';

type OverlayPhase =
  | 'ringing'
  | 'mission_ready'
  | 'mission_in_progress'
  | 'backup_in_progress'
  | 'completed'
  | 'emergency_confirm';

interface WakeUpMissionOverlayProps {
  alarm: WakeUpAlarm;
  missionType: WakeUpMissionType;
  settings: WakeUpSettings;
  isPreview?: boolean;
  triggeredAtIso: string;
  onComplete: (record: WakeUpHistoryRecord) => void;
  onSnooze: (alarmId: string, snoozeCount: number) => void;
  onEmergencyDismiss: (record: WakeUpHistoryRecord) => void;
  onLogToGym?: (record: WakeUpHistoryRecord) => void;
  onDone?: () => void;
  onClosePreview?: () => void;
}

interface MathPrompt {
  a: number;
  b: number;
  answer: number;
  choices: number[];
}

function makeMathPrompt(): MathPrompt {
  const a = 12 + Math.floor(Math.random() * 26);
  const b = 7 + Math.floor(Math.random() * 19);
  const answer = a + b;
  const offsets = new Set<number>([answer]);
  while (offsets.size < 4) {
    const delta = (Math.floor(Math.random() * 9) - 4) || 3;
    if (answer + delta > 0) offsets.add(answer + delta);
  }
  const choices = Array.from(offsets).sort((x, y) => x - y);
  return { a, b, answer, choices };
}

export const WakeUpMissionOverlay: React.FC<WakeUpMissionOverlayProps> = ({
  alarm,
  missionType,
  settings,
  isPreview = false,
  triggeredAtIso,
  onComplete,
  onSnooze,
  onEmergencyDismiss,
  onLogToGym,
  onDone,
  onClosePreview,
}) => {
  const [phase, setPhase] = useState<OverlayPhase>(isPreview ? 'mission_ready' : 'ringing');
  const [snoozeCount, setSnoozeCount] = useState<number>(isPreview ? 0 : alarm.snoozeCount ?? 0);
  const [warmupRemaining, setWarmupRemaining] = useState<number>(
    isPreview ? 0 : settings.gentleWarmupSec
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  // Camera + pose runtime state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [lightingWarning, setLightingWarning] = useState<string | null>(null);

  const targetValue = useMemo(() => getMissionTarget(alarm, missionType), [alarm, missionType]);
  const missionMeta = WAKEUP_MISSION_META[missionType];
  const diffMeta = WAKEUP_DIFFICULTY_META[alarm.difficulty];

  const [achievedValue, setAchievedValue] = useState(0);
  const [feedback, setFeedback] = useState('Position your body in the camera frame.');
  const [plankValidForm, setPlankValidForm] = useState(false);

  // Completion + gym opt-in state
  const [finishedRecord, setFinishedRecord] = useState<WakeUpHistoryRecord | null>(null);
  const [loggedToGymDone, setLoggedToGymDone] = useState(false);

  // Backup mission state
  const breathingTotal = diffMeta.breathingCycles;
  const [breathCycle, setBreathCycle] = useState(1);
  const [breathPhase, setBreathPhase] = useState<'Inhale slowly' | 'Hold steadily' | 'Exhale gently'>('Inhale slowly');
  const [breathSecLeft, setBreathSecLeft] = useState(4);
  const [mathStep, setMathStep] = useState(1);
  const [mathPrompt, setMathPrompt] = useState<MathPrompt>(() => makeMathPrompt());
  const [mathFeedback, setMathFeedback] = useState<string | null>(null);

  // Emergency confirmation state
  const [emergencyReason, setEmergencyReason] = useState('');
  const [phaseBeforeEmergency, setPhaseBeforeEmergency] = useState<OverlayPhase>('ringing');

  // Trackers
  const smootherRef = useRef(new LandmarkSmoother(0.45));
  const pushupRef = useRef(new PushUpRepCounter());
  const squatRef = useRef(new SquatRepCounter());
  const plankRef = useRef(new PlankHoldTracker());
  const completedLockRef = useRef(false);
  const soundLoopRef = useRef<number | null>(null);

  // Prevent accidental Android Back press from silently dismissing an active alarm
  useBackInterceptor(true, 75, () => {
    if (isPreview && onClosePreview) {
      cleanupCamera();
      onClosePreview();
      return true;
    }
    if (phase === 'completed') return false;
    return true;
  });

  const stopSoundAndNativeAlarm = useCallback(async () => {
    if (soundLoopRef.current !== null) {
      window.clearInterval(soundLoopRef.current);
      soundLoopRef.current = null;
    }
    try {
      if ('vibrate' in navigator) navigator.vibrate(0);
    } catch {
      // Ignore
    }
    if (!isPreview) {
      await nativeStopAlarmRinging(alarm.id, 'mission_resolved');
    }
  }, [alarm.id, isPreview]);

  const cleanupCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      stopCameraStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      cleanupCamera();
      if (soundLoopRef.current !== null) {
        window.clearInterval(soundLoopRef.current);
        soundLoopRef.current = null;
      }
      try {
        if ('vibrate' in navigator) navigator.vibrate(0);
      } catch {
        // Ignore
      }
    };
  }, [cleanupCamera]);

  // Audible web ringing loop when phase === 'ringing' on web browsers only.
  // On native Android, AlarmForegroundService already rings on USAGE_ALARM + VibrationAttributes.USAGE_ALARM.
  useEffect(() => {
    if (isPreview || phase !== 'ringing' || isNativeAlarmAvailable()) {
      if (soundLoopRef.current !== null) {
        window.clearInterval(soundLoopRef.current);
        soundLoopRef.current = null;
      }
      return;
    }
    const webTone: 'bell' | 'pulse' | 'rise' =
      alarm.sound === 'alarm_default' ? 'bell' : alarm.sound;

    playAlarmTone(webTone);
    if (alarm.vibrate) vibratePattern([350, 200, 350]);

    soundLoopRef.current = window.setInterval(() => {
      playAlarmTone(webTone);
      if (alarm.vibrate) vibratePattern([350, 200, 350]);
    }, 2600);

    return () => {
      if (soundLoopRef.current !== null) {
        window.clearInterval(soundLoopRef.current);
        soundLoopRef.current = null;
      }
    };
  }, [alarm.sound, alarm.vibrate, isPreview, phase]);

  // Sync runtime alarm state back to Android service
  useEffect(() => {
    if (isPreview) return;
    if (phase === 'mission_ready') {
      void nativeSetWakeUpAlarmState(alarm.id, 'mission_ready');
    } else if (phase === 'mission_in_progress' || phase === 'backup_in_progress') {
      void nativeSetWakeUpAlarmState(alarm.id, 'mission_in_progress');
    }
  }, [alarm.id, isPreview, phase]);

  // Gentle warmup countdown inside mission_ready
  useEffect(() => {
    if (phase !== 'mission_ready' || warmupRemaining <= 0) return;
    const t = window.setTimeout(() => {
      setWarmupRemaining((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [phase, warmupRemaining]);

  const finishMissionSuccess = useCallback(
    async (outcome: 'mission_completed' | 'backup_completed', finalValue: number) => {
      if (completedLockRef.current) return;
      completedLockRef.current = true;
      cleanupCamera();
      await stopSoundAndNativeAlarm();
      playRestCompleteBeep();
      if (settings.voiceCuesEnabled) {
        speakCue('Wake-up mission completed. Alarm dismissed.');
      }

      const nowIso = new Date().toISOString();
      const startedMs = new Date(triggeredAtIso).getTime() || Date.now();
      const durationSec = Math.max(1, Math.round((Date.now() - startedMs) / 1000));

      const record: WakeUpHistoryRecord = {
        id: makeId('wuh'),
        alarmId: alarm.id,
        alarmLabel: alarm.label,
        scheduledTime: alarm.time,
        triggeredAt: triggeredAtIso,
        completedAt: nowIso,
        durationSec,
        outcome,
        missionType: outcome === 'mission_completed' ? missionType : undefined,
        difficulty: alarm.difficulty,
        targetValue: outcome === 'mission_completed' ? targetValue : undefined,
        achievedValue: outcome === 'mission_completed' ? finalValue : undefined,
        unit: outcome === 'mission_completed' ? missionMeta.unit : undefined,
        snoozeCount,
        loggedToGym: false,
      };
      setFinishedRecord(record);
      setPhase('completed');
      if (!isPreview) {
        onComplete(record);
      }
    },
    [
      alarm.difficulty,
      alarm.id,
      alarm.label,
      alarm.time,
      cleanupCamera,
      isPreview,
      missionMeta.unit,
      missionType,
      onComplete,
      settings.voiceCuesEnabled,
      snoozeCount,
      stopSoundAndNativeAlarm,
      targetValue,
      triggeredAtIso,
    ]
  );

  // Camera + MediaPipe Pose detection loop ONLY active during 'mission_in_progress'
  useEffect(() => {
    if (phase !== 'mission_in_progress') {
      cleanupCamera();
      return;
    }

    let cancelled = false;
    completedLockRef.current = false;
    smootherRef.current.reset();
    pushupRef.current.reset();
    squatRef.current.reset();
    plankRef.current.reset();
    setAchievedValue(0);
    setCameraError(null);
    setLightingWarning(null);
    setFeedback(missionMeta.cameraPlacement);

    async function startCameraAndPose() {
      setCameraLoading(true);
      setModelLoading(true);
      try {
        const [stream, landmarker] = await Promise.all([
          openCameraStream({ facingMode }),
          getPoseLandmarker('VIDEO'),
        ]);
        if (cancelled) {
          stopCameraStream(stream);
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraLoading(false);
        setModelLoading(false);

        if (!scratchCanvasRef.current) {
          scratchCanvasRef.current = document.createElement('canvas');
        }

        let frameIndex = 0;
        let lastTs = -1;

        const tick = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;

          if (!video || video.readyState < 2 || video.videoWidth === 0) {
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          if (canvas && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }

          const nowMs = performance.now();
          if (nowMs <= lastTs) {
            rafRef.current = requestAnimationFrame(tick);
            return;
          }
          lastTs = nowMs;

          // Periodic luminance check (every ~20 frames)
          frameIndex++;
          if (frameIndex % 20 === 1 && scratchCanvasRef.current) {
            const lum = estimateVideoLuminance(video, scratchCanvasRef.current);
            if (lum !== null && lum < 32) {
              setLightingWarning('Room looks very dark — turn on a light or switch to the backup mission.');
            } else {
              setLightingWarning(null);
            }
          }

          const poseResult = landmarker.detectForVideo(video, nowMs);
          const landmarks = poseResult.landmarks?.[0] || null;
          if (cancelled) return;

          if (!landmarks) {
            if (canvas) {
              const ctx = canvas.getContext('2d');
              ctx?.clearRect(0, 0, canvas.width, canvas.height);
            }
            if (missionType === 'plank') {
              const pl = plankRef.current.update([], nowMs);
              setPlankValidForm(false);
              setFeedback(pl.feedback);
              setAchievedValue(Math.floor(pl.activeHoldSec));
            } else {
              setFeedback('Step cleanly into frame so your body landmarks become visible.');
            }
          } else {
            const smoothed = smootherRef.current.smooth(landmarks);
            if (canvas && settings.showLivePoseSkeleton) {
              drawPoseOverlay(canvas, smoothed, { mirrored: facingMode === 'user' });
            } else if (canvas) {
              const ctx = canvas.getContext('2d');
              ctx?.clearRect(0, 0, canvas.width, canvas.height);
            }

            if (missionType === 'pushup') {
              const prevCount = pushupRef.current.getReps();
              const res = pushupRef.current.update(smoothed, nowMs);
              setAchievedValue(res.repsCompleted);
              setFeedback(res.feedback);
              if (res.repsCompleted > prevCount) {
                playRestCompleteBeep();
                if (settings.voiceCuesEnabled) speakCue(`${res.repsCompleted}`);
              }
              if (res.repsCompleted >= targetValue) {
                void finishMissionSuccess('mission_completed', res.repsCompleted);
                return;
              }
            } else if (missionType === 'squat') {
              const prevCount = squatRef.current.getReps();
              const res = squatRef.current.update(smoothed, nowMs);
              setAchievedValue(res.repsCompleted);
              setFeedback(res.feedback);
              if (res.repsCompleted > prevCount) {
                playRestCompleteBeep();
                if (settings.voiceCuesEnabled) speakCue(`${res.repsCompleted}`);
              }
              if (res.repsCompleted >= targetValue) {
                void finishMissionSuccess('mission_completed', res.repsCompleted);
                return;
              }
            } else {
              const res = plankRef.current.update(smoothed, nowMs);
              const secs = Math.floor(res.activeHoldSec);
              setPlankValidForm(res.formValid);
              setAchievedValue(secs);
              setFeedback(res.feedback);
              if (res.activeHoldSec >= targetValue) {
                void finishMissionSuccess('mission_completed', targetValue);
                return;
              }
            }
          }

          if (!cancelled) {
            rafRef.current = requestAnimationFrame(tick);
          }
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        if (cancelled) return;
        setCameraLoading(false);
        setModelLoading(false);
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Camera could not start. You can retry camera or use the non-camera backup mission.'
        );
      }
    }

    void startCameraAndPose();

    return () => {
      cancelled = true;
      cleanupCamera();
    };
  }, [
    cleanupCamera,
    facingMode,
    finishMissionSuccess,
    missionMeta.cameraPlacement,
    missionType,
    phase,
    settings.showLivePoseSkeleton,
    settings.voiceCuesEnabled,
    targetValue,
  ]);

  // Breathing hold backup mission timer (pure transition without side effects inside state updaters)
  useEffect(() => {
    if (phase !== 'backup_in_progress' || alarm.backupMissionType !== 'breathing_hold') return;
    const timer = window.setTimeout(() => {
      if (breathSecLeft > 1) {
        setBreathSecLeft(breathSecLeft - 1);
        return;
      }
      if (breathPhase === 'Inhale slowly') {
        setBreathPhase('Hold steadily');
        setBreathSecLeft(3);
        return;
      }
      if (breathPhase === 'Hold steadily') {
        setBreathPhase('Exhale gently');
        setBreathSecLeft(4);
        return;
      }
      if (breathCycle >= breathingTotal) {
        setBreathSecLeft(0);
        void finishMissionSuccess('backup_completed', breathingTotal);
        return;
      }
      setBreathCycle((c) => c + 1);
      setBreathPhase('Inhale slowly');
      setBreathSecLeft(4);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    alarm.backupMissionType,
    breathCycle,
    breathPhase,
    breathSecLeft,
    breathingTotal,
    finishMissionSuccess,
    phase,
  ]);

  const handleSnoozeClick = async () => {
    if (!alarm.snoozeEnabled || snoozeCount >= alarm.maxSnoozes) return;
    const nextCount = snoozeCount + 1;
    setSnoozeCount(nextCount);
    await stopSoundAndNativeAlarm();
    onSnooze(alarm.id, nextCount);
  };

  const handleOpenEmergencyConfirm = () => {
    if (settings.requireExplicitEmergencyConfirm) {
      setPhaseBeforeEmergency(phase);
      setPhase('emergency_confirm');
    } else {
      void executeEmergencyDismiss();
    }
  };

  const executeEmergencyDismiss = async () => {
    cleanupCamera();
    await stopSoundAndNativeAlarm();
    const nowIso = new Date().toISOString();
    const startedMs = new Date(triggeredAtIso).getTime() || Date.now();
    const record: WakeUpHistoryRecord = {
      id: makeId('wuh'),
      alarmId: alarm.id,
      alarmLabel: alarm.label,
      scheduledTime: alarm.time,
      triggeredAt: triggeredAtIso,
      completedAt: nowIso,
      durationSec: Math.max(1, Math.round((Date.now() - startedMs) / 1000)),
      outcome: 'emergency_dismissal',
      difficulty: alarm.difficulty,
      snoozeCount,
      emergencyReason: emergencyReason.trim() || undefined,
    };
    if (isPreview && onClosePreview) {
      onClosePreview();
    } else {
      onEmergencyDismiss(record);
    }
  };

  const handleMathChoice = (choice: number) => {
    if (choice !== mathPrompt.answer) {
      setMathFeedback('Not quite — check the sum carefully.');
      return;
    }
    setMathFeedback(null);
    playRestCompleteBeep();
    if (mathStep >= 3) {
      void finishMissionSuccess('backup_completed', 3);
      return;
    }
    setMathStep((s) => s + 1);
    setMathPrompt(makeMathPrompt());
  };

  const progressPct = Math.min(100, Math.round((achievedValue / Math.max(1, targetValue)) * 100));

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`Wake-Up Mission: ${alarm.label}`}
      className="fixed inset-0 z-[80] flex flex-col bg-[#060812]/96 backdrop-blur-lg pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] px-4 overflow-y-auto"
    >
      {/* Top Status Strip */}
      <div className="max-w-xl w-full mx-auto flex items-center justify-between gap-3 py-2 border-b border-[var(--border)]/70">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-[var(--accent-2)] font-semibold">
            {isPreview ? 'Mission Practice Preview' : 'Wake-Up Mission Alarm'}
          </div>
          <div className="text-sm font-medium text-[var(--fg)] break-words">
            {alarm.label} · {alarm.time}
          </div>
        </div>
        {isPreview && onClosePreview && (
          <button
            type="button"
            onClick={() => {
              cleanupCamera();
              onClosePreview();
            }}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" /> Exit Preview
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 max-w-xl w-full mx-auto flex flex-col justify-center py-3 space-y-3.5">
        {phase === 'ringing' && (
          <div className="lu-surface rounded-3xl p-4 sm:p-5 text-center space-y-4 border border-[var(--accent)]/40">
            <div className="w-16 h-16 mx-auto rounded-full bg-[var(--accent-soft)] text-[var(--accent-2)] flex items-center justify-center animate-pulse">
              <BellRing className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <div className="font-mono-num text-4xl font-bold text-[var(--fg)] tracking-tight">
                {alarm.time}
              </div>
              <h2 className="font-display text-lg font-semibold text-[var(--fg)] break-words">
                {alarm.label}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Assigned mission: <span className="text-[var(--fg)] font-semibold">{missionMeta.label}</span>{' '}
                ({targetValue} {missionMeta.unit})
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setPhase('mission_ready')}
                className="w-full min-h-[44px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Start Wake-Up Mission
              </button>

              {alarm.snoozeEnabled && snoozeCount < alarm.maxSnoozes && (
                <button
                  type="button"
                  onClick={() => void handleSnoozeClick()}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-sm font-medium text-[var(--fg)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Clock className="w-4 h-4 text-[var(--muted)]" />
                  Snooze {alarm.snoozeMinutes} min ({alarm.maxSnoozes - snoozeCount} left)
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenEmergencyConfirm}
                className="w-full min-h-[40px] rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                Emergency Dismiss Alarm
              </button>
            </div>
          </div>
        )}

        {phase === 'mission_ready' && (
          <div className="lu-surface rounded-3xl p-4 sm:p-5 space-y-3.5 border border-[var(--border)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-2)]">
                  Assigned Mission · {diffMeta.label}
                </div>
                <h2 className="font-display text-xl font-bold text-[var(--fg)] mt-0.5">
                  {missionMeta.label}
                </h2>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono-num text-2xl font-bold text-[var(--fg)]">{targetValue}</div>
                <div className="text-[11px] text-[var(--muted)]">{missionMeta.unit}</div>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 space-y-1.5 text-xs">
              <div className="font-semibold text-[var(--fg)]">Camera Framing Guide</div>
              <p className="text-[var(--muted)] leading-relaxed">{missionMeta.prepCue}</p>
              <p className="text-[var(--muted)] leading-relaxed">{missionMeta.cameraPlacement}</p>
              <p className="text-[var(--fg)]/90 leading-relaxed pt-1 border-t border-[var(--border)]/60">
                {missionMeta.formSummary}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              <span className="text-xs text-[var(--muted)]">Camera lens</span>
              <button
                type="button"
                onClick={() => setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))}
                className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
              >
                <SwitchCamera className="w-3.5 h-3.5" />
                {facingMode === 'user' ? 'Front Camera' : 'Rear Camera'}
              </button>
            </div>

            {warmupRemaining > 0 && (
              <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 px-3.5 py-2 text-center text-xs text-[var(--accent-2)]">
                Gentle morning prep: ready in <span className="font-mono-num font-bold">{warmupRemaining}s</span> (or start immediately)
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setPhase('mission_in_progress')}
                className="w-full min-h-[44px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Open Camera & Begin Verification
              </button>

              <button
                type="button"
                onClick={() => setPhase('backup_in_progress')}
                className="w-full min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Wind className="w-4 h-4 text-[var(--muted)]" />
                Use Non-Camera Backup Mission Instead
              </button>

              {!isPreview && (
                <button
                  type="button"
                  onClick={handleOpenEmergencyConfirm}
                  className="w-full min-h-[40px] rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-medium text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4" />
                  Emergency Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {phase === 'mission_in_progress' && (
          <div className="space-y-3">
            {/* Live Camera + Skeleton Overlay */}
            <div className="relative w-full aspect-[3/4] max-h-[54vh] mx-auto rounded-3xl overflow-hidden border border-[var(--border)] bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />

              {/* Progress HUD */}
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                <div className="px-3.5 py-2 rounded-2xl bg-black/75 border border-white/15 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-300">
                    {missionMeta.shortLabel}
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-white">
                    {achievedValue} <span className="text-sm font-normal text-slate-300">/ {targetValue} {missionMeta.unit}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))}
                  className="min-h-[42px] px-3 rounded-xl bg-black/75 border border-white/15 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <SwitchCamera className="w-4 h-4" />
                  Flip
                </button>
              </div>

              {(cameraLoading || modelLoading) && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-center p-4 space-y-2">
                  <RefreshCw className="w-6 h-6 text-[var(--accent-2)] animate-spin" />
                  <p className="text-xs text-slate-200">
                    {cameraLoading ? 'Starting camera stream...' : 'Loading offline pose verifier...'}
                  </p>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 text-center p-5 space-y-3">
                  <AlertTriangle className="w-8 h-8 text-amber-400" />
                  <p className="text-xs text-slate-200 leading-relaxed max-w-xs">{cameraError}</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPhase('mission_ready');
                        window.setTimeout(() => setPhase('mission_in_progress'), 80);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[var(--accent)] text-xs font-semibold text-[var(--accent-fg)] cursor-pointer"
                    >
                      Retry Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('backup_in_progress')}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[var(--surface-2)] border border-white/20 text-xs font-medium text-white cursor-pointer"
                    >
                      Backup Mission
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Live Form & Progress Bar */}
            <div className="lu-surface rounded-2xl p-4 space-y-2.5 border border-[var(--border)]">
              <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-start justify-between gap-2 text-xs">
                <p className="text-[var(--fg)] font-medium leading-snug">{feedback}</p>
                {missionType === 'plank' && (
                  <span
                    className={`shrink-0 text-[11px] font-semibold ${
                      plankValidForm ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {plankValidForm ? 'Timer Active' : 'Timer Paused'}
                  </span>
                )}
              </div>
              {lightingWarning && (
                <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {lightingWarning}
                </p>
              )}
            </div>

            {/* Safe Escape Controls Always Visible */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPhase('backup_in_progress')}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--fg)] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Wind className="w-4 h-4 text-[var(--muted)]" />
                Backup Mission
              </button>
              <button
                type="button"
                onClick={handleOpenEmergencyConfirm}
                className="min-h-[44px] px-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                Emergency Dismiss
              </button>
            </div>
          </div>
        )}

        {phase === 'backup_in_progress' && (
          <div className="lu-surface rounded-3xl p-4 sm:p-5 space-y-4 border border-[var(--border)]">
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                Non-Camera Backup Mission
              </div>
              <h2 className="font-display text-lg font-bold text-[var(--fg)]">
                {alarm.backupMissionType === 'breathing_hold'
                  ? 'Guided Grounding Breath Sequence'
                  : 'Morning Alertness Focus Check'}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Completing this non-camera sequence cleanly stops the alarm and records a backup completion.
              </p>
            </div>

            {alarm.backupMissionType === 'breathing_hold' ? (
              <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-4 sm:p-5 text-center space-y-2.5">
                <div className="text-xs text-[var(--muted)]">
                  Cycle {breathCycle} of {breathingTotal}
                </div>
                <div className="font-display text-2xl font-bold text-[var(--accent-2)]">
                  {breathPhase}
                </div>
                <div className="font-mono-num text-4xl font-bold text-[var(--fg)]">
                  {breathSecLeft}s
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-4 space-y-3">
                <div className="text-xs text-[var(--muted)]">
                  Focus Check {mathStep} of 3
                </div>
                <div className="font-mono-num text-3xl font-bold text-center text-[var(--fg)]">
                  {mathPrompt.a} + {mathPrompt.b} = ?
                </div>
                {mathFeedback && (
                  <p className="text-xs text-amber-300 text-center">{mathFeedback}</p>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  {mathPrompt.choices.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleMathChoice(c)}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] font-mono-num text-lg font-semibold text-[var(--fg)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPhase('mission_ready')}
                className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--fg)] cursor-pointer"
              >
                Back to Camera Mission
              </button>
              <button
                type="button"
                onClick={handleOpenEmergencyConfirm}
                className="min-h-[42px] rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-200 cursor-pointer"
              >
                Emergency Dismiss
              </button>
            </div>
          </div>
        )}

        {phase === 'emergency_confirm' && (
          <div className="lu-surface rounded-3xl p-4 sm:p-5 space-y-4 border border-amber-500/40">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[var(--fg)]">
                  Emergency Alarm Dismissal
                </h2>
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  This will immediately stop alarm sound and vibration. It will be recorded honestly in Wake-Up History as an Emergency Dismissal rather than a completed mission.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--muted)] block">
                Optional note (injury, travel, urgent situation)
              </label>
              <input
                type="text"
                value={emergencyReason}
                onChange={(e) => setEmergencyReason(e.target.value)}
                placeholder="e.g., Needed to leave early"
                className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--fg)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPhase(phaseBeforeEmergency)}
                className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeEmergencyDismiss()}
                className="min-h-[42px] rounded-xl bg-amber-500 text-slate-950 font-semibold text-xs cursor-pointer"
              >
                Stop Alarm Now
              </button>
            </div>
          </div>
        )}

        {phase === 'completed' && finishedRecord && (
          <div className="lu-surface rounded-3xl p-4 sm:p-5 text-center space-y-4 border border-emerald-500/40">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-[var(--fg)]">
                {finishedRecord.outcome === 'mission_completed'
                  ? 'Wake-Up Mission Completed'
                  : 'Backup Check Completed'}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Alarm stopped cleanly · Completed in {finishedRecord.durationSec}s
              </p>
            </div>

            {finishedRecord.outcome === 'mission_completed' && (
              <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 flex items-center justify-around">
                <div>
                  <div className="text-[11px] text-[var(--muted)]">{missionMeta.shortLabel}</div>
                  <div className="font-mono-num text-xl font-bold text-[var(--fg)]">
                    {finishedRecord.achievedValue} {finishedRecord.unit}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--muted)]">Snoozes</div>
                  <div className="font-mono-num text-xl font-bold text-[var(--fg)]">
                    {finishedRecord.snoozeCount}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {!isPreview &&
                finishedRecord.outcome === 'mission_completed' &&
                onLogToGym &&
                !loggedToGymDone && (
                  <button
                    type="button"
                    onClick={() => {
                      onLogToGym(finishedRecord);
                      setLoggedToGymDone(true);
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Dumbbell className="w-4 h-4 text-[var(--accent-2)]" />
                    Also Log {finishedRecord.achievedValue} {finishedRecord.unit} to Gym Calisthenics
                  </button>
                )}

              {loggedToGymDone && (
                <div className="text-xs text-emerald-400">
                  Logged separately into Gym Calisthenics history.
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isPreview && onClosePreview) onClosePreview();
                  else onDone?.();
                }}
                className="w-full min-h-[44px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold cursor-pointer"
              >
                {isPreview ? 'Finish Preview' : 'Done'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
