import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PostureLandmarkSnapshot } from '../types/levelup';
import { POSE_LM, type RawLandmark } from './poseAnalysis';

export type PoseRuntimeMode = 'VIDEO' | 'IMAGE';

let sharedVideoLandmarker: PoseLandmarker | null = null;
let sharedImageLandmarker: PoseLandmarker | null = null;
let loadingVideoPromise: Promise<PoseLandmarker> | null = null;
let loadingImagePromise: Promise<PoseLandmarker> | null = null;

const MEDIAPIPE_WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MEDIAPIPE_MODEL_CDN =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

async function initPoseWithDelegate(
  runningMode: PoseRuntimeMode,
  wasmBasePath: string,
  modelAssetPath: string
): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(wasmBasePath);
  try {
    return await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: 'GPU',
      },
      runningMode,
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  } catch {
    // Graceful CPU fallback when WebGL GPU delegate is unavailable in WebView/browser
    return await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: 'CPU',
      },
      runningMode,
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }
}

async function createLandmarker(runningMode: PoseRuntimeMode): Promise<PoseLandmarker> {
  try {
    return await initPoseWithDelegate(
      runningMode,
      '/mediapipe/wasm',
      '/mediapipe/models/pose_landmarker_lite.task'
    );
  } catch {
    // Slim Android APKs omit the 33 MB Pose WASM/model binaries; fetch & cache on demand on first scan
    return await initPoseWithDelegate(runningMode, MEDIAPIPE_WASM_CDN, MEDIAPIPE_MODEL_CDN);
  }
}

export async function getPoseLandmarker(mode: PoseRuntimeMode): Promise<PoseLandmarker> {
  if (mode === 'VIDEO') {
    if (sharedVideoLandmarker) return sharedVideoLandmarker;
    if (!loadingVideoPromise) {
      loadingVideoPromise = createLandmarker('VIDEO')
        .then((lm) => {
          sharedVideoLandmarker = lm;
          return lm;
        })
        .catch((err) => {
          loadingVideoPromise = null;
          throw err;
        });
    }
    return loadingVideoPromise;
  }

  if (sharedImageLandmarker) return sharedImageLandmarker;
  if (!loadingImagePromise) {
    loadingImagePromise = createLandmarker('IMAGE')
      .then((lm) => {
        sharedImageLandmarker = lm;
        return lm;
      })
      .catch((err) => {
        loadingImagePromise = null;
        throw err;
      });
  }
  return loadingImagePromise;
}

export function disposePoseLandmarkers(): void {
  try {
    sharedVideoLandmarker?.close();
  } catch {
    // Ignore close error
  }
  try {
    sharedImageLandmarker?.close();
  } catch {
    // Ignore close error
  }
  sharedVideoLandmarker = null;
  sharedImageLandmarker = null;
  loadingVideoPromise = null;
  loadingImagePromise = null;
}

export interface CameraStreamOptions {
  facingMode: 'user' | 'environment';
  width?: number;
  height?: number;
}

export async function openCameraStream(opts: CameraStreamOptions): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is not supported by this browser or WebView.');
  }
  return await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: opts.facingMode },
      width: { ideal: opts.width ?? 640 },
      height: { ideal: opts.height ?? 480 },
      frameRate: { ideal: 24, max: 30 },
    },
  });
}

export function stopCameraStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore track stop failure
    }
  }
}

/**
 * Estimates average frame luminance (0..255) on a downsampled hidden canvas
 * so poor/dark lighting can be reported honestly to the user.
 */
export function estimateVideoLuminance(
  video: HTMLVideoElement,
  scratchCanvas: HTMLCanvasElement
): number | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  scratchCanvas.width = 48;
  scratchCanvas.height = 36;
  try {
    ctx.drawImage(video, 0, 0, 48, 36);
    const data = ctx.getImageData(0, 0, 48, 36).data;
    let sum = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    return Math.round(sum / Math.max(1, pixels));
  } catch {
    return null;
  }
}

const SKELETON_EDGES: [number, number][] = [
  [POSE_LM.NOSE, POSE_LM.LEFT_EAR],
  [POSE_LM.NOSE, POSE_LM.RIGHT_EAR],
  [POSE_LM.LEFT_SHOULDER, POSE_LM.RIGHT_SHOULDER],
  [POSE_LM.LEFT_SHOULDER, POSE_LM.LEFT_ELBOW],
  [POSE_LM.LEFT_ELBOW, POSE_LM.LEFT_WRIST],
  [POSE_LM.RIGHT_SHOULDER, POSE_LM.RIGHT_ELBOW],
  [POSE_LM.RIGHT_ELBOW, POSE_LM.RIGHT_WRIST],
  [POSE_LM.LEFT_SHOULDER, POSE_LM.LEFT_HIP],
  [POSE_LM.RIGHT_SHOULDER, POSE_LM.RIGHT_HIP],
  [POSE_LM.LEFT_HIP, POSE_LM.RIGHT_HIP],
  [POSE_LM.LEFT_HIP, POSE_LM.LEFT_KNEE],
  [POSE_LM.LEFT_KNEE, POSE_LM.LEFT_ANKLE],
  [POSE_LM.RIGHT_HIP, POSE_LM.RIGHT_KNEE],
  [POSE_LM.RIGHT_KNEE, POSE_LM.RIGHT_ANKLE],
];

export function drawPoseOverlay(
  canvas: HTMLCanvasElement,
  landmarks: RawLandmark[] | PostureLandmarkSnapshot[],
  opts: {
    mirrored?: boolean;
    highlightColor?: string;
    isSnapshotArray?: boolean;
  } = {}
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const byId = new Map<number, RawLandmark>();
  if (opts.isSnapshotArray) {
    for (const s of landmarks as PostureLandmarkSnapshot[]) {
      byId.set(s.id, { x: s.x, y: s.y, visibility: s.visibility });
    }
  } else {
    (landmarks as RawLandmark[]).forEach((lm, idx) => byId.set(idx, lm));
  }

  const tx = (x: number) => (opts.mirrored ? (1 - x) * w : x * w);
  const ty = (y: number) => y * h;

  ctx.lineWidth = Math.max(2, Math.round(w / 220));
  ctx.strokeStyle = opts.highlightColor || 'rgba(56, 189, 248, 0.9)';

  for (const [aIdx, bIdx] of SKELETON_EDGES) {
    const a = byId.get(aIdx);
    const b = byId.get(bIdx);
    if (!a || !b) continue;
    if ((a.visibility ?? 1) < 0.45 || (b.visibility ?? 1) < 0.45) continue;
    ctx.beginPath();
    ctx.moveTo(tx(a.x), ty(a.y));
    ctx.lineTo(tx(b.x), ty(b.y));
    ctx.stroke();
  }

  const important = Object.values(POSE_LM);
  for (const idx of important) {
    const p = byId.get(idx);
    if (!p) continue;
    const vis = p.visibility ?? 1;
    if (vis < 0.4) continue;
    ctx.beginPath();
    ctx.arc(tx(p.x), ty(p.y), Math.max(4, Math.round(w / 115)), 0, Math.PI * 2);
    ctx.fillStyle = vis >= 0.7 ? '#34d399' : '#fbbf24';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#08090C';
    ctx.stroke();
  }
}

/**
 * Captures & resizes an image (from video frame or uploaded File/DataURL) to a
 * compressed JPEG data URL suitable for local storage or opt-in AI styling analysis.
 */
export async function compressImageToJpegDataUrl(
  source: HTMLVideoElement | HTMLImageElement,
  opts: { maxDimension?: number; quality?: number; mirrored?: boolean } = {}
): Promise<string> {
  const maxDim = opts.maxDimension ?? 960;
  const quality = opts.quality ?? 0.82;
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!srcW || !srcH) {
    throw new Error('Image source has zero dimensions.');
  }
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  if (opts.mirrored) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, outW, outH);
  return canvas.toDataURL('image/jpeg', quality);
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode selected image.'));
    img.src = src;
  });
}
