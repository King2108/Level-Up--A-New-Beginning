import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Dumbbell,
  Eye,
  GitCompare,
  History,
  ImagePlus,
  Lock,
  RefreshCw,
  Ruler,
  ScanLine,
  Settings2,
  Shirt,
  Sparkles,
  SwitchCamera,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BodyMeasurementEntry,
  BodyScanSettings,
  ExerciseDefinition,
  LevelUpState,
  OutfitOccasion,
  OutfitScanRecord,
  PostureScanRecord,
  PostureViewMode,
} from '../types/levelup';
import { BUNDLED_EXERCISE_LIBRARY } from '../data/exerciseLibrary';
import { apiUrl, hasConfiguredApiBase } from '../lib/api';
import { buildAIRequestHeaders } from '../lib/aiJobs';
import { auth } from '../lib/firebase';
import {
  analyzePostureFromLandmarks,
  comparePostureScans,
  LandmarkSmoother,
  type RawLandmark,
} from '../lib/poseAnalysis';
import { analyzeOutfitColorsOffline } from '../lib/outfitColorAnalyzer';
import {
  compressImageToJpegDataUrl,
  drawPoseOverlay,
  estimateVideoLuminance,
  getPoseLandmarker,
  loadImageElement,
  openCameraStream,
  stopCameraStream,
} from '../lib/poseDetector';
import { clearAllScanPhotos, loadScanPhoto } from '../lib/scanMediaDb';
import { makeId, normalizeBodyScanSettings } from '../lib/storage';
import { OptionSelect } from './OptionSelect';
import { SectionHeader } from './BrandMark';
import { BodyMetricsPanel } from './BodyMetricsPanel';

interface BodyScansViewProps {
  state: LevelUpState;
  onSavePostureScan: (scan: PostureScanRecord, photoDataUrl?: string) => void;
  onSaveOutfitScan: (scan: OutfitScanRecord, photoDataUrl?: string) => void;
  onDeletePostureScan: (scanId: string) => void;
  onDeleteOutfitScan: (scanId: string) => void;
  onClearAllScans: () => void;
  onClearStoredPhotosOnly: () => void;
  onUpdateSettings: (next: BodyScanSettings) => void;
  onOpenExercise: (exercise: ExerciseDefinition) => void;
  onSaveBodyMeasurement?: (entry: BodyMeasurementEntry) => void;
  onDeleteBodyMeasurement?: (entryId: string) => void;
}

type ScansTab = 'posture' | 'outfit' | 'metrics' | 'history' | 'settings';

const OCCASION_OPTIONS: { value: OutfitOccasion; label: string; description: string }[] = [
  { value: 'casual', label: 'Casual', description: 'Relaxed everyday styling and balance' },
  { value: 'smart_casual', label: 'Smart Casual', description: 'Polished relaxed look for dinners or meetups' },
  { value: 'formal', label: 'Formal / Interview', description: 'Tailored proportions, crisp layering, clean shoes' },
  { value: 'gym_activewear', label: 'Gym / Activewear', description: 'Training comfort, movement clearance, coordination' },
  { value: 'streetwear', label: 'Streetwear', description: 'Silhouettes, texture contrast, statement proportions' },
  { value: 'everyday', label: 'Everyday / Errands', description: 'Practical comfort with cohesive palette' },
  { value: 'special_occasion', label: 'Special Occasion', description: 'Elevated evening or celebration attire' },
];

export const BodyScansView: React.FC<BodyScansViewProps> = ({
  state,
  onSavePostureScan,
  onSaveOutfitScan,
  onDeletePostureScan,
  onDeleteOutfitScan,
  onClearAllScans,
  onClearStoredPhotosOnly,
  onUpdateSettings,
  onOpenExercise,
  onSaveBodyMeasurement,
  onDeleteBodyMeasurement,
}) => {
  const settings = useMemo(
    () => normalizeBodyScanSettings(state.bodyScanSettings),
    [state.bodyScanSettings]
  );
  const postureScans = state.postureScans || [];
  const outfitScans = state.outfitScans || [];

  const [tab, setTab] = useState<ScansTab>('posture');
  const [viewMode, setViewMode] = useState<PostureViewMode>(settings.preferredPostureView || 'front');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');

  // Shared camera runtime (only opens when user taps Start Camera)
  const [cameraMode, setCameraMode] = useState<'idle' | 'posture' | 'outfit'>('idle');
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lightingHint, setLightingHint] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const latestLandmarksRef = useRef<RawLandmark[] | null>(null);
  const smootherRef = useRef(new LandmarkSmoother(0.45));

  // Posture analysis state
  const [postureProcessing, setPostureProcessing] = useState(false);
  const [postureError, setPostureError] = useState<string | null>(null);
  const [activePostureResult, setActivePostureResult] = useState<PostureScanRecord | null>(
    postureScans[0] || null
  );
  const [livePostureSummary, setLivePostureSummary] = useState<string | null>(null);

  // Outfit scan state
  const [occasion, setOccasion] = useState<OutfitOccasion>('casual');
  const [outfitPreviewUrl, setOutfitPreviewUrl] = useState<string | null>(null);
  const [outfitSource, setOutfitSource] = useState<'camera' | 'gallery'>('gallery');
  const [outfitLoading, setOutfitLoading] = useState(false);
  const [outfitError, setOutfitError] = useState<string | null>(null);
  const [activeOutfitResult, setActiveOutfitResult] = useState<OutfitScanRecord | null>(
    outfitScans[0] || null
  );

  // History + Comparison state
  const [historyFilter, setHistoryFilter] = useState<'all' | 'posture' | 'outfit'>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [loadedPhotos, setLoadedPhotos] = useState<Record<string, string>>({});
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const exerciseById = useMemo(
    () => new Map(BUNDLED_EXERCISE_LIBRARY.map((e) => [e.id, e])),
    []
  );

  // Keep active result synced if the currently viewed scan is deleted from History
  useEffect(() => {
    if (activePostureResult && !postureScans.some((s) => s.id === activePostureResult.id)) {
      setActivePostureResult(postureScans[0] || null);
    }
  }, [activePostureResult, postureScans]);

  useEffect(() => {
    if (activeOutfitResult && !outfitScans.some((s) => s.id === activeOutfitResult.id)) {
      setActiveOutfitResult(outfitScans[0] || null);
    }
  }, [activeOutfitResult, outfitScans]);

  const stopCamera = useCallback(() => {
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
    latestLandmarksRef.current = null;
    setCameraMode('idle');
    setCameraLoading(false);
    setLivePostureSummary(null);
  }, []);

  // Stop camera automatically on tab change or unmount
  useEffect(() => {
    if ((tab === 'posture' && cameraMode === 'outfit') || (tab === 'outfit' && cameraMode === 'posture') || (tab !== 'posture' && tab !== 'outfit' && cameraMode !== 'idle')) {
      stopCamera();
    }
  }, [tab, cameraMode, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Camera stream & optional live posture pose loop
  useEffect(() => {
    if (cameraMode === 'idle') return;
    let cancelled = false;
    setCameraError(null);
    setLightingHint(null);
    setCameraLoading(true);
    latestLandmarksRef.current = null;
    smootherRef.current.reset();

    async function initCam() {
      try {
        const stream = await openCameraStream({ facingMode });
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

        if (cameraMode !== 'posture') return;

        const landmarker = await getPoseLandmarker('VIDEO');
        if (cancelled) return;
        if (!scratchCanvasRef.current) {
          scratchCanvasRef.current = document.createElement('canvas');
        }

        let frame = 0;
        let lastTs = -1;

        const loop = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || video.readyState < 2 || video.videoWidth === 0) {
            rafRef.current = requestAnimationFrame(loop);
            return;
          }
          if (canvas && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }

          const nowMs = performance.now();
          if (nowMs <= lastTs) {
            rafRef.current = requestAnimationFrame(loop);
            return;
          }
          lastTs = nowMs;

          frame++;
          if (frame % 25 === 1 && scratchCanvasRef.current) {
            const lum = estimateVideoLuminance(video, scratchCanvasRef.current);
            if (lum !== null && lum < 36) {
              setLightingHint('Lighting looks low — move toward brighter even light for better accuracy.');
            } else {
              setLightingHint(null);
            }
          }

          const result = landmarker.detectForVideo(video, nowMs);
          const raw = result.landmarks?.[0] || null;
          if (!raw) {
            latestLandmarksRef.current = null;
            setLivePostureSummary('Waiting for full-body landmarks inside guide frame...');
            if (canvas) {
              canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
            }
          } else {
            const smoothed = smootherRef.current.smooth(raw);
            latestLandmarksRef.current = smoothed;
            setLivePostureSummary('Body landmarks locked — hold steady & tap Capture & Analyze.');
            if (canvas && settings.showPoseLandmarksOverlay) {
              drawPoseOverlay(canvas, smoothed, { mirrored: facingMode === 'user' });
            } else if (canvas) {
              canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
            }
          }

          if (!cancelled) {
            rafRef.current = requestAnimationFrame(loop);
          }
        };

        rafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        if (cancelled) return;
        setCameraLoading(false);
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Camera unavailable or permission denied. You can also upload a standing photo below.'
        );
      }
    }

    void initCam();
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        stopCameraStream(streamRef.current);
        streamRef.current = null;
      }
    };
  }, [cameraMode, facingMode, settings.showPoseLandmarksOverlay]);

  const handleCaptureAndAnalyzePosture = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      setPostureError('Camera frame not ready yet. Wait a second and try again.');
      return;
    }
    setPostureError(null);
    setPostureProcessing(true);
    try {
      const mirrored = facingMode === 'user';
      const dataUrl = await compressImageToJpegDataUrl(video, {
        maxDimension: 960,
        quality: 0.82,
        mirrored,
      });

      let landmarks = latestLandmarksRef.current;
      if (!landmarks) {
        const img = await loadImageElement(dataUrl);
        const imgDetector = await getPoseLandmarker('IMAGE');
        const res = imgDetector.detect(img);
        landmarks = res.landmarks?.[0] || null;
      }

      if (!landmarks || landmarks.length === 0) {
        setPostureError(
          'No person/landmarks were clearly detected in that frame. Step further back so your whole body fits cleanly and retry.'
        );
        setPostureProcessing(false);
        return;
      }

      const analyzed = analyzePostureFromLandmarks(landmarks, viewMode);
      const record: PostureScanRecord = {
        ...analyzed,
        hasStoredPhoto: settings.storePhotosLocally,
      };
      onSavePostureScan(record, settings.storePhotosLocally ? dataUrl : undefined);
      setActivePostureResult(record);
      stopCamera();
    } catch (err) {
      setPostureError(err instanceof Error ? err.message : 'Posture capture failed.');
    } finally {
      setPostureProcessing(false);
    }
  };

  const handlePostureFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setPostureError(null);
    setPostureProcessing(true);
    try {
      const reader = new FileReader();
      const rawUrl: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected photo.'));
        reader.readAsDataURL(file);
      });
      const img = await loadImageElement(rawUrl);
      const dataUrl = await compressImageToJpegDataUrl(img, { maxDimension: 960, quality: 0.82 });
      const resizedImg = await loadImageElement(dataUrl);
      const detector = await getPoseLandmarker('IMAGE');
      const res = detector.detect(resizedImg);
      const landmarks = res.landmarks?.[0];

      if (!landmarks || landmarks.length === 0) {
        setPostureError(
          'No clear full-body pose could be detected in that photo. Choose a clear head-to-toe image with good contrast.'
        );
        setPostureProcessing(false);
        return;
      }

      const analyzed = analyzePostureFromLandmarks(landmarks, viewMode);
      const record: PostureScanRecord = {
        ...analyzed,
        hasStoredPhoto: settings.storePhotosLocally,
      };
      onSavePostureScan(record, settings.storePhotosLocally ? dataUrl : undefined);
      setActivePostureResult(record);
    } catch (err) {
      setPostureError(err instanceof Error ? err.message : 'Failed to analyze posture image.');
    } finally {
      setPostureProcessing(false);
    }
  };

  const handleCaptureOutfitFromCamera = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) {
      setOutfitError('Camera frame not ready yet.');
      return;
    }
    try {
      const dataUrl = await compressImageToJpegDataUrl(video, {
        maxDimension: 960,
        quality: 0.82,
        mirrored: facingMode === 'user',
      });
      setOutfitPreviewUrl(dataUrl);
      setOutfitSource('camera');
      setOutfitError(null);
      stopCamera();
    } catch (err) {
      setOutfitError(err instanceof Error ? err.message : 'Could not capture photo.');
    }
  };

  const handleOutfitFilePick = async (file: File | undefined) => {
    if (!file) return;
    setOutfitError(null);
    try {
      const reader = new FileReader();
      const rawUrl: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected photo.'));
        reader.readAsDataURL(file);
      });
      const img = await loadImageElement(rawUrl);
      const compressed = await compressImageToJpegDataUrl(img, { maxDimension: 960, quality: 0.82 });
      setOutfitPreviewUrl(compressed);
      setOutfitSource('gallery');
    } catch (err) {
      setOutfitError(err instanceof Error ? err.message : 'Failed to load image.');
    }
  };

  const handleRunOutfitScan = async () => {
    if (!settings.externalOutfitAiConsent) {
      setOutfitError('Enable explicit external AI consent above before analyzing an outfit photo.');
      return;
    }
    if (!outfitPreviewUrl) {
      setOutfitError('Capture or choose an outfit photo first.');
      return;
    }
    if (!hasConfiguredApiBase()) {
      setOutfitError('No AI server origin is configured for this native build. Set VITE_API_BASE_URL or use the web workspace.');
      return;
    }
    setOutfitLoading(true);
    setOutfitError(null);

    try {
      const headers = await buildAIRequestHeaders(auth.currentUser);
      const res = await fetch(apiUrl('/api/ai/outfit-scan'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          consentConfirmed: true,
          dataUrl: outfitPreviewUrl,
          occasion,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || `AI analysis failed (${res.status}).`);
      }

      const record: OutfitScanRecord = {
        id: makeId('out'),
        createdAt: new Date().toISOString(),
        occasion,
        source: outfitSource,
        visibleItems: Array.isArray(payload.visibleItems) ? payload.visibleItems : [],
        occasionFit: typeof payload.occasionFit === 'string' ? payload.occasionFit : undefined,
        harmonyType: typeof payload.harmonyType === 'string' ? payload.harmonyType : undefined,
        paletteSwatches: Array.isArray(payload.paletteSwatches) ? payload.paletteSwatches : undefined,
        contrastLabel: typeof payload.contrastLabel === 'string' ? payload.contrastLabel : undefined,
        colorAnalysis: String(payload.colorAnalysis || ''),
        fitAndProportions: String(payload.fitAndProportions || ''),
        silhouetteBalance: typeof payload.silhouetteBalance === 'string' ? payload.silhouetteBalance : undefined,
        layeringAndAccessories: String(payload.layeringAndAccessories || ''),
        fabricAndTextureNotes: typeof payload.fabricAndTextureNotes === 'string' ? payload.fabricAndTextureNotes : undefined,
        footwearAndGroomingNote: typeof payload.footwearAndGroomingNote === 'string' ? payload.footwearAndGroomingNote : undefined,
        seasonAndWeatherFit: typeof payload.seasonAndWeatherFit === 'string' ? payload.seasonAndWeatherFit : undefined,
        whatWorksWell: Array.isArray(payload.whatWorksWell) ? payload.whatWorksWell : [],
        improvements: Array.isArray(payload.improvements) ? payload.improvements : [],
        quickUpgrades: Array.isArray(payload.quickUpgrades) ? payload.quickUpgrades : undefined,
        colorPairingIdeas: Array.isArray(payload.colorPairingIdeas) ? payload.colorPairingIdeas : undefined,
        alternativeIdeas: Array.isArray(payload.alternativeIdeas) ? payload.alternativeIdeas : [],
        missingOrUncertain: Array.isArray(payload.missingOrUncertain) ? payload.missingOrUncertain : undefined,
        imageQualityNote: typeof payload.imageQualityNote === 'string' ? payload.imageQualityNote : undefined,
        processedVia: 'server_ai',
        hasStoredPhoto: settings.storePhotosLocally,
      };

      onSaveOutfitScan(record, settings.storePhotosLocally ? outfitPreviewUrl : undefined);
      setActiveOutfitResult(record);
    } catch (err) {
      setOutfitError(
        err instanceof Error
          ? err.message
          : 'Outfit AI service could not be reached. Please try again when online.'
      );
    } finally {
      setOutfitLoading(false);
    }
  };

  const handleRunOfflineOutfitCheck = async () => {
    if (!outfitPreviewUrl) {
      setOutfitError('Capture or choose an outfit photo first.');
      return;
    }
    setOutfitLoading(true);
    setOutfitError(null);
    try {
      const img = await loadImageElement(outfitPreviewUrl);
      const localRecord = analyzeOutfitColorsOffline(img, occasion, outfitSource);
      const record: OutfitScanRecord = {
        ...localRecord,
        hasStoredPhoto: settings.storePhotosLocally,
      };
      onSaveOutfitScan(record, settings.storePhotosLocally ? outfitPreviewUrl : undefined);
      setActiveOutfitResult(record);
    } catch (err) {
      setOutfitError(err instanceof Error ? err.message : 'Offline color check failed.');
    } finally {
      setOutfitLoading(false);
    }
  };

  const handleToggleCompare = (scanId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(scanId)) return prev.filter((id) => id !== scanId);
      if (prev.length >= 2) return [prev[1], scanId];
      return [...prev, scanId];
    });
  };

  const handleLoadStoredPhoto = async (scanId: string) => {
    const dataUrl = await loadScanPhoto(scanId);
    if (dataUrl) {
      setLoadedPhotos((prev) => ({ ...prev, [scanId]: dataUrl }));
    }
  };

  const comparisonResult = useMemo(() => {
    if (compareIds.length !== 2) return null;
    const a = postureScans.find((s) => s.id === compareIds[0]);
    const b = postureScans.find((s) => s.id === compareIds[1]);
    if (!a || !b) return null;
    const [earlier, latest] = a.createdAt <= b.createdAt ? [a, b] : [b, a];
    return {
      earlier,
      latest,
      summary: comparePostureScans(earlier, latest),
    };
  }, [compareIds, postureScans]);

  return (
    <div className="space-y-3.5 pb-20 animate-lu-rise">
      <SectionHeader
        kicker="On-Device Pose & Consent-Gated Style"
        title="Body, Posture & Outfit Scans"
        right={
          <div className="flex flex-wrap items-center gap-1 lu-plate rounded-xl p-1 self-start">
            {(
              [
                { id: 'posture', label: 'Posture Scan', icon: ScanLine },
                { id: 'outfit', label: 'Outfit Scan', icon: Shirt },
                { id: 'metrics', label: 'Metrics', icon: Ruler },
                { id: 'history', label: 'History', icon: History },
                { id: 'settings', label: 'Privacy', icon: Settings2 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        }
      />

      {/* TAB 1: POSTURE & BODY POSITION SCAN */}
      {tab === 'posture' && (
        <div className="space-y-3">
          <div className="lu-plate rounded-xl p-3.5 sm:p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--fg)]">
                  Capture Setup (100% On-Device)
                </h2>
              </div>
              <div className="flex items-center gap-1.5 bg-[var(--surface-2)] border border-[var(--border)] rounded-xl p-1 self-start">
                {(['front', 'side'] as PostureViewMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setViewMode(m)}
                    className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                      viewMode === m ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                    }`}
                  >
                    {m} View
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[var(--muted)] bg-[var(--surface-2)] border border-[var(--border)] rounded-xl p-3.5">
              <div>• Stand 2–2.5m back with head, shoulders, hips, knees & ankles in frame.</div>
              <div>• Prop phone upright at chest/waist height instead of holding at an angle.</div>
              <div>• Wear fitted athletic clothing so shoulders & hips aren't hidden.</div>
              <div>• Face even lighting; avoid strong windows directly behind you.</div>
            </div>

            {cameraMode === 'posture' ? (
              <div className="space-y-3">
                <div className="relative w-full max-w-md mx-auto aspect-[3/4] rounded-2xl overflow-hidden border border-[var(--border)] bg-black">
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
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-lg bg-black/75 border border-white/15 text-[11px] font-medium text-white">
                      {viewMode === 'front' ? 'Front Alignment Guide' : 'Side Plumb-Line Guide'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))}
                      className="min-h-[36px] px-2.5 rounded-lg bg-black/75 border border-white/15 text-xs text-white flex items-center gap-1 cursor-pointer"
                    >
                      <SwitchCamera className="w-3.5 h-3.5" /> Flip
                    </button>
                  </div>

                  {cameraLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-xs text-slate-200 gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-[var(--accent-2)]" />
                      Starting camera & offline pose detector...
                    </div>
                  )}
                </div>

                {livePostureSummary && (
                  <p className="text-xs text-center text-[var(--fg)]">{livePostureSummary}</p>
                )}
                {lightingHint && (
                  <p className="text-xs text-center text-amber-300">{lightingHint}</p>
                )}
                {cameraError && (
                  <p className="text-xs text-center text-rose-300">{cameraError}</p>
                )}

                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={postureProcessing || cameraLoading}
                    onClick={() => void handleCaptureAndAnalyzePosture()}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <ScanLine className="w-4 h-4" />
                    {postureProcessing ? 'Analyzing...' : 'Capture & Analyze Posture'}
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" /> Close Camera
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPostureError(null);
                    setCameraMode('posture');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Start Live Posture Camera
                </button>

                <label className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-2 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[var(--accent-2)]" />
                  {postureProcessing ? 'Analyzing Photo...' : 'Analyze Standing Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={postureProcessing}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      void handlePostureFileUpload(f);
                    }}
                  />
                </label>
              </div>
            )}

            {postureError && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{postureError}</span>
              </div>
            )}
          </div>

          {/* Active Posture Analysis Report */}
          {activePostureResult && (
            <div className="lu-surface rounded-2xl p-3.5 sm:p-4 border border-[var(--border)] space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[var(--accent-2)] font-semibold">
                    {activePostureResult.viewMode === 'front' ? 'Front View' : 'Side View'} Observations ·{' '}
                    {new Date(activePostureResult.createdAt).toLocaleString()}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[var(--fg)] mt-0.5">
                    Body Alignment & Posture Summary
                  </h3>
                </div>
                <div className="text-xs font-mono-num px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] self-start">
                  Confidence: {Math.round(activePostureResult.overallConfidence * 100)}% (
                  {activePostureResult.confidenceLevel})
                </div>
              </div>

              <p className="text-xs text-[var(--fg)]/90 leading-relaxed">
                {activePostureResult.summary}
              </p>

              {/* Key Posture Data Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {typeof activePostureResult.alignmentBalancePct === 'number' && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Visual Balance</div>
                    <div className="font-mono-num text-base font-bold text-[var(--accent-2)] mt-0.5">
                      {activePostureResult.alignmentBalancePct}%
                    </div>
                  </div>
                )}
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                    {activePostureResult.viewMode === 'side' ? 'Profile Side' : 'Landmarks'}
                  </div>
                  <div className="font-semibold text-sm text-[var(--fg)] capitalize mt-0.5">
                    {activePostureResult.viewMode === 'side'
                      ? activePostureResult.dominantSide || 'Auto'
                      : activePostureResult.visibilitySummary.split(' ')[0]}
                  </div>
                </div>
                {activePostureResult.framingQuality && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Camera Framing</div>
                    <div
                      className={`text-sm font-semibold capitalize mt-0.5 ${
                        activePostureResult.framingQuality === 'good' ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {activePostureResult.framingQuality.replace('_', ' ')}
                    </div>
                  </div>
                )}
                {typeof activePostureResult.metrics.earShoulderAngleDeg === 'number' ? (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Head Angle</div>
                    <div className="font-mono-num text-base font-bold text-[var(--fg)] mt-0.5">
                      ~{activePostureResult.metrics.earShoulderAngleDeg}°
                    </div>
                  </div>
                ) : typeof activePostureResult.metrics.shoulderHipWidthRatio === 'number' ? (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Shoulder / Hip</div>
                    <div className="font-mono-num text-base font-bold text-[var(--fg)] mt-0.5">
                      {activePostureResult.metrics.shoulderHipWidthRatio}×
                    </div>
                  </div>
                ) : null}
              </div>

              {activePostureResult.focusAreas && activePostureResult.focusAreas.length > 0 && (
                <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 p-3 text-xs">
                  <span className="font-semibold text-[var(--accent)]">Primary Focus Areas: </span>
                  <span className="text-[var(--fg)]/90">{activePostureResult.focusAreas.join(' · ')}</span>
                </div>
              )}

              {activePostureResult.warnings.length > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-1">
                  {activePostureResult.warnings.map((w, idx) => (
                    <div key={idx} className="text-[11px] text-amber-200 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activePostureResult.indicators.map((ind) => (
                  <div
                    key={ind.key}
                    className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--fg)]">{ind.label}</span>
                      <span
                        className={`text-[11px] font-medium ${
                          ind.status === 'balanced'
                            ? 'text-emerald-400'
                            : ind.status === 'unavailable'
                              ? 'text-[var(--muted)]'
                              : 'text-amber-300'
                        }`}
                      >
                        {ind.metricLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                      {ind.observation}
                    </p>
                    {ind.cue && (
                      <p className="text-[11px] text-[var(--accent-2)] leading-relaxed pt-1 border-t border-[var(--border)]/60">
                        Daily cue: {ind.cue}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Linked Gym / Mobility Guidelines */}
              {activePostureResult.recommendedExerciseIds.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                  <div className="text-xs font-semibold text-[var(--fg)] flex items-center gap-1.5">
                    <Dumbbell className="w-4 h-4 text-[var(--accent-2)]" />
                    Supportive Mobility & Posture Exercises (Open Guidelines)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {activePostureResult.recommendedExerciseIds.map((exId) => {
                      const ex = exerciseById.get(exId);
                      if (!ex) return null;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => onOpenExercise(ex)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60 text-left flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--fg)] break-words">
                              {ex.name}
                            </div>
                            <div className="text-[10px] text-[var(--muted)]">
                              {ex.muscleGroup}
                            </div>
                          </div>
                          <span className="text-[11px] text-[var(--accent-2)] shrink-0 font-medium">
                            Guide
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[var(--muted)]">
                Non-medical disclaimer: Visual camera landmarks estimate surface positioning only. Consult a qualified clinician or physical therapist for pain, injury, or medical concerns.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OUTFIT & STYLE SCAN */}
      {tab === 'outfit' && (
        <div className="space-y-4">
          {/* Explicit External AI Consent Banner */}
          <div
            className={`lu-surface rounded-2xl p-4 border space-y-3 ${
              settings.externalOutfitAiConsent
                ? 'border-emerald-500/35'
                : 'border-amber-500/45 bg-amber-500/5'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Lock
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    settings.externalOutfitAiConsent ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                />
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[var(--fg)]">
                    Explicit External Outfit AI Permission
                  </div>
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    Unlike offline Posture Scans, Outfit Analysis sends your selected compressed photo over HTTPS to the Gemini outfit stylist endpoint (with server storage disabled) strictly when you tap Analyze.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    externalOutfitAiConsent: !settings.externalOutfitAiConsent,
                    externalAiConsentTimestamp: !settings.externalOutfitAiConsent
                      ? new Date().toISOString()
                      : settings.externalAiConsentTimestamp,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border shrink-0 cursor-pointer ${
                  settings.externalOutfitAiConsent
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                }`}
              >
                {settings.externalOutfitAiConsent ? 'Consent Active' : 'Allow Upload'}
              </button>
            </div>
          </div>

          <div className="lu-surface rounded-2xl p-3.5 sm:p-4 border border-[var(--border)] space-y-3.5">
            <div className="flex flex-wrap items-end justify-between gap-2.5 text-xs">
              <OptionSelect<OutfitOccasion>
                label="Occasion Context"
                title="Choose Occasion for Outfit Feedback"
                value={occasion}
                onChange={setOccasion}
                fitContent
                options={OCCASION_OPTIONS}
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOutfitError(null);
                    setCameraMode(cameraMode === 'outfit' ? 'idle' : 'outfit');
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[var(--accent-2)]" />
                  {cameraMode === 'outfit' ? 'Close Camera' : 'Take Outfit Photo'}
                </button>

                <label className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[var(--accent-2)]" />
                  Gallery Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      void handleOutfitFilePick(f);
                    }}
                  />
                </label>
              </div>
            </div>

            {cameraMode === 'outfit' && (
              <div className="space-y-3">
                <div className="relative w-full max-w-md mx-auto aspect-[3/4] rounded-2xl overflow-hidden border border-[var(--border)] bg-black">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))}
                    className="absolute top-3 right-3 min-h-[36px] px-2.5 rounded-lg bg-black/75 border border-white/15 text-xs text-white flex items-center gap-1 cursor-pointer"
                  >
                    <SwitchCamera className="w-3.5 h-3.5" /> Flip
                  </button>
                </div>
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => void handleCaptureOutfitFromCamera()}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                  >
                    Capture Outfit Frame
                  </button>
                </div>
              </div>
            )}

            {outfitPreviewUrl && (
              <div className="flex flex-col sm:flex-row gap-4 items-center rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5">
                <img
                  src={outfitPreviewUrl}
                  alt="Selected outfit preview"
                  className="w-32 h-40 object-cover rounded-xl border border-[var(--border)] shrink-0"
                />
                <div className="space-y-2.5 flex-1">
                  <div className="text-xs font-semibold text-[var(--fg)]">
                    Ready for {OCCASION_OPTIONS.find((o) => o.value === occasion)?.label} Check
                  </div>
                  <p className="text-[11px] text-[var(--muted)]">
                    Source: {outfitSource === 'camera' ? 'Captured photo' : 'Gallery image'} · Compressed under 960px JPEG.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={outfitLoading || !settings.externalOutfitAiConsent}
                      onClick={() => void handleRunOutfitScan()}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      {outfitLoading ? 'Analyzing…' : 'Full AI Outfit Scan'}
                    </button>
                    <button
                      type="button"
                      disabled={outfitLoading}
                      onClick={() => void handleRunOfflineOutfitCheck()}
                      className="min-h-[38px] px-3.5 rounded-xl border border-[var(--accent)]/45 bg-[var(--surface)] text-xs font-semibold text-[var(--fg)] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <ScanLine className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Offline Color Check
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutfitPreviewUrl(null)}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--muted)] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}

            {outfitError && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 py-2 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{outfitError}</span>
              </div>
            )}
          </div>

          {activeOutfitResult && (
            <div className="lu-surface rounded-2xl p-3.5 sm:p-4 border border-[var(--border)] space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[var(--accent-2)] font-semibold">
                    Outfit Style Breakdown ·{' '}
                    {OCCASION_OPTIONS.find((o) => o.value === activeOutfitResult.occasion)?.label}
                    {activeOutfitResult.processedVia === 'local_offline' ? ' · Offline Palette' : ' · AI Vision'}
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">
                    {new Date(activeOutfitResult.createdAt).toLocaleString()}
                    {activeOutfitResult.harmonyType ? ` · ${activeOutfitResult.harmonyType}` : ''}
                    {activeOutfitResult.contrastLabel ? ` · ${activeOutfitResult.contrastLabel}` : ''}
                  </div>
                </div>
                {activeOutfitResult.imageQualityNote && (
                  <span className="text-[11px] text-amber-300">
                    {activeOutfitResult.imageQualityNote}
                  </span>
                )}
              </div>

              {activeOutfitResult.occasionFit && (
                <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 p-3 text-xs text-[var(--fg)] leading-relaxed">
                  <span className="font-semibold text-[var(--accent)]">Occasion Fit: </span>
                  {activeOutfitResult.occasionFit}
                </div>
              )}

              {activeOutfitResult.paletteSwatches && activeOutfitResult.paletteSwatches.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--fg)]">Detected Color Palette</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                    {activeOutfitResult.paletteSwatches.map((sw, idx) => (
                      <div
                        key={`${sw.hex}-${idx}`}
                        className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-2 flex items-center gap-2"
                      >
                        <span
                          className="w-7 h-7 rounded-lg border border-white/15 shrink-0"
                          style={{ backgroundColor: sw.hex }}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[var(--fg)] truncate">{sw.name}</div>
                          <div className="text-[10px] font-mono-num text-[var(--muted)]">
                            {sw.zone ? `${sw.zone} · ` : ''}{sw.hex}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeOutfitResult.visibleItems.length > 0 && (
                <div className="text-xs">
                  <span className="font-semibold text-[var(--fg)]">Visible Pieces: </span>
                  <span className="text-[var(--muted)]">
                    {activeOutfitResult.visibleItems.join(' · ')}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 space-y-1.5">
                  <div className="font-semibold text-emerald-300">What Works Well</div>
                  <ul className="space-y-1 text-[var(--fg)]/90 list-disc pl-4">
                    {activeOutfitResult.whatWorksWell.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-1.5">
                  <div className="font-semibold text-amber-200">Practical Improvements</div>
                  <ul className="space-y-1 text-[var(--fg)]/90 list-disc pl-4">
                    {activeOutfitResult.improvements.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-1">
                  <div className="font-semibold text-[var(--fg)]">Color Harmony</div>
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    {activeOutfitResult.colorAnalysis}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-1">
                  <div className="font-semibold text-[var(--fg)]">Fit & Proportions</div>
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    {activeOutfitResult.fitAndProportions}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-1">
                  <div className="font-semibold text-[var(--fg)]">Layering & Details</div>
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    {activeOutfitResult.layeringAndAccessories}
                  </p>
                </div>
                {activeOutfitResult.silhouetteBalance && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-1">
                    <div className="font-semibold text-[var(--fg)]">Silhouette Balance</div>
                    <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                      {activeOutfitResult.silhouetteBalance}
                    </p>
                  </div>
                )}
                {activeOutfitResult.fabricAndTextureNotes && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-1">
                    <div className="font-semibold text-[var(--fg)]">Texture & Fabric</div>
                    <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                      {activeOutfitResult.fabricAndTextureNotes}
                    </p>
                  </div>
                )}
                {activeOutfitResult.footwearAndGroomingNote && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-1">
                    <div className="font-semibold text-[var(--fg)]">Footwear & Finishing</div>
                    <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                      {activeOutfitResult.footwearAndGroomingNote}
                    </p>
                  </div>
                )}
              </div>

              {activeOutfitResult.seasonAndWeatherFit && (
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] px-3.5 py-2.5 text-[11px] text-[var(--muted)]">
                  <span className="font-semibold text-[var(--fg)]">Weather & Season Fit: </span>
                  {activeOutfitResult.seasonAndWeatherFit}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeOutfitResult.quickUpgrades && activeOutfitResult.quickUpgrades.length > 0 && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 text-xs space-y-1">
                    <div className="font-semibold text-[var(--fg)]">Instant Zero-Cost Upgrades</div>
                    <ul className="space-y-1 text-[11px] text-[var(--muted)] list-disc pl-4">
                      {activeOutfitResult.quickUpgrades.map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {activeOutfitResult.colorPairingIdeas && activeOutfitResult.colorPairingIdeas.length > 0 && (
                  <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 text-xs space-y-1">
                    <div className="font-semibold text-[var(--fg)]">Smart Color Pairing Swaps</div>
                    <ul className="space-y-1 text-[11px] text-[var(--muted)] list-disc pl-4">
                      {activeOutfitResult.colorPairingIdeas.map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {activeOutfitResult.alternativeIdeas.length > 0 && (
                <div className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 text-xs space-y-1">
                  <div className="font-semibold text-[var(--fg)]">Alternative Styling Ideas</div>
                  <ul className="space-y-1 text-[11px] text-[var(--muted)] list-disc pl-4">
                    {activeOutfitResult.alternativeIdeas.map((idea, idx) => (
                      <li key={idx}>{idea}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeOutfitResult.missingOrUncertain && activeOutfitResult.missingOrUncertain.length > 0 && (
                <p className="text-[11px] text-[var(--muted)]">
                  Not clearly visible: {activeOutfitResult.missingOrUncertain.join(' · ')}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HISTORY & CAUTIOUS COMPARISON */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-1">
              {(['all', 'posture', 'outfit'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setHistoryFilter(f)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                    historyFilter === f ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="text-xs text-[var(--accent-2)] cursor-pointer"
              >
                Clear comparison ({compareIds.length}/2 selected)
              </button>
            )}
          </div>

          {comparisonResult && (
            <div className="lu-surface rounded-2xl p-4 border border-[var(--accent)]/45 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--fg)]">
                <GitCompare className="w-4 h-4 text-[var(--accent-2)]" />
                Posture Scan Comparison ({new Date(comparisonResult.earlier.createdAt).toLocaleDateString()} vs{' '}
                {new Date(comparisonResult.latest.createdAt).toLocaleDateString()})
              </div>
              <p className="text-[11px] text-amber-200 leading-relaxed">
                {comparisonResult.summary.caveat}
              </p>
              {comparisonResult.summary.comparable ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {comparisonResult.summary.changes.map((c) => (
                    <div
                      key={c.label}
                      className="rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-3 space-y-1"
                    >
                      <div className="font-semibold text-[var(--fg)]">{c.label}</div>
                      <div className="font-mono-num text-xs text-[var(--accent-2)]">
                        {c.earlierVal} → {c.latestVal}
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">{c.note}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">
                  Select two matching view scans (e.g., two Front scans) with visible landmarks to compare changes.
                </p>
              )}
            </div>
          )}

          {postureScans.length === 0 && outfitScans.length === 0 && (
            <div className="lu-surface rounded-2xl p-8 text-center border border-[var(--border)] text-xs text-[var(--muted)]">
              No saved scans yet. Captured Posture & Outfit scans appear here unless cleared.
            </div>
          )}

          {(historyFilter === 'all' || historyFilter === 'posture') &&
            postureScans.map((scan) => {
              const selected = compareIds.includes(scan.id);
              const imgUrl = loadedPhotos[scan.id];
              return (
                <div
                  key={scan.id}
                  className="lu-surface rounded-2xl p-4 border border-[var(--border)] space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[var(--fg)]">
                        Posture Scan ({scan.viewMode} view) · {scan.confidenceLevel} confidence
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {new Date(scan.createdAt).toLocaleString()} · {scan.visibilitySummary}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCompare(scan.id)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          selected
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--surface-2)] border-[var(--border)] text-[var(--fg)]'
                        }`}
                      >
                        {selected ? 'Selected' : 'Compare'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePostureResult(scan);
                          setTab('posture');
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[11px] text-[var(--fg)] cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePostureScan(scan.id)}
                        aria-label="Delete posture scan"
                        className="min-h-[34px] px-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">{scan.summary}</p>
                  {scan.hasStoredPhoto && !imgUrl && (
                    <button
                      type="button"
                      onClick={() => void handleLoadStoredPhoto(scan.id)}
                      className="text-[11px] text-[var(--accent-2)] flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> View locally stored photo
                    </button>
                  )}
                  {imgUrl && (
                    <img
                      src={imgUrl}
                      alt="Locally saved posture scan"
                      className="w-32 h-40 object-cover rounded-xl border border-[var(--border)]"
                    />
                  )}
                </div>
              );
            })}

          {(historyFilter === 'all' || historyFilter === 'outfit') &&
            outfitScans.map((scan) => {
              const imgUrl = loadedPhotos[scan.id];
              return (
                <div
                  key={scan.id}
                  className="lu-surface rounded-2xl p-4 border border-[var(--border)] space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[var(--fg)]">
                        Outfit Scan · {OCCASION_OPTIONS.find((o) => o.value === scan.occasion)?.label}
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {new Date(scan.createdAt).toLocaleString()} · {scan.visibleItems.slice(0, 4).join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveOutfitResult(scan);
                          setTab('outfit');
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[11px] text-[var(--fg)] cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteOutfitScan(scan.id)}
                        aria-label="Delete outfit scan"
                        className="min-h-[34px] px-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {scan.hasStoredPhoto && !imgUrl && (
                    <button
                      type="button"
                      onClick={() => void handleLoadStoredPhoto(scan.id)}
                      className="text-[11px] text-[var(--accent-2)] flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> View locally stored outfit photo
                    </button>
                  )}
                  {imgUrl && (
                    <img
                      src={imgUrl}
                      alt="Locally saved outfit scan"
                      className="w-32 h-40 object-cover rounded-xl border border-[var(--border)]"
                    />
                  )}
                </div>
              );
            })}
        </div>
      )}

      {/* TAB 4: PRIVACY & SETTINGS */}
      {tab === 'settings' && (
        <div className="lu-surface rounded-2xl p-3.5 sm:p-4 border border-[var(--border)] space-y-3.5">
          <h2 className="font-display text-base font-semibold text-[var(--fg)]">
            Camera, Photo Storage & Privacy Controls
          </h2>

          {settingsNotice && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3.5 py-2 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {settingsNotice}
            </div>
          )}

          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
              <div>
                <div className="font-medium text-[var(--fg)]">Store Scan Photos Locally (Off by Default)</div>
                <div className="text-[11px] text-[var(--muted)]">
                  When off, only non-image posture indicators and outfit notes are saved. Stored photos stay isolated on this device.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.storePhotosLocally}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    storePhotosLocally: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
              <div>
                <div className="font-medium text-[var(--fg)]">Allow External Outfit AI Photo Analysis</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Required before sending any outfit photo to the server-side Gemini styling endpoint. Posture Scans remain 100% offline.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.externalOutfitAiConsent}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    externalOutfitAiConsent: e.target.checked,
                    externalAiConsentTimestamp: e.target.checked
                      ? new Date().toISOString()
                      : settings.externalAiConsentTimestamp,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
              <div>
                <div className="font-medium text-[var(--fg)]">Exclude Scans from Cloud Sync Backups</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Keeps Posture & Outfit scan records strictly local on this device even if Google Cloud Backup is enabled.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.excludeScansFromCloudSync}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    excludeScansFromCloudSync: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
              <div>
                <div className="font-medium text-[var(--fg)]">Show Live Pose Landmarks Overlay</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Renders shoulder, hip, knee, and ankle alignment dots over the camera preview.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showPoseLandmarksOverlay}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    showPoseLandmarksOverlay: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4 shrink-0"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-[var(--border)] flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await clearAllScanPhotos();
                setLoadedPhotos({});
                onClearStoredPhotosOnly();
                setSettingsNotice('All locally stored scan photos have been permanently deleted.');
              }}
              className="min-h-[38px] px-3.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs font-medium text-amber-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete All Stored Photos
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearAllScanPhotos();
                setLoadedPhotos({});
                onClearAllScans();
                setActivePostureResult(null);
                setActiveOutfitResult(null);
                setSettingsNotice('All posture & outfit scan history and stored photos were cleared.');
              }}
              className="min-h-[38px] px-3.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs font-medium text-rose-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All Scan History
            </button>
          </div>
        </div>
      )}

      {tab === 'metrics' && onSaveBodyMeasurement && onDeleteBodyMeasurement && (
        <BodyMetricsPanel
          entries={state.bodyMeasurements || []}
          weightUnit={state.settings.weightUnit}
          onSaveEntry={onSaveBodyMeasurement}
          onDeleteEntry={onDeleteBodyMeasurement}
        />
      )}
    </div>
  );
};
