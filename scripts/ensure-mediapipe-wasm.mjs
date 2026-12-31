import fs from 'node:fs';
import path from 'node:path';

/**
 * Ensures the required MediaPipe Tasks Vision WASM binaries & JS loaders exist
 * in public/mediapipe/wasm/ (and therefore in dist/ and Capacitor Android assets).
 * Copies only the pose-landmarker vision runtime files (~28 MB total), skipping
 * unused mask_tracker binaries (~36 MB).
 */
const REQUIRED_FILES = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
];

const rootDir = path.resolve(import.meta.dirname, '..');
const srcDir = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const targetDirs = [
  path.join(rootDir, 'public', 'mediapipe', 'wasm'),
  // Keep pre-synced Android public assets aligned when the directory already exists
  ...(fs.existsSync(path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'public'))
    ? [path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'public', 'mediapipe', 'wasm')]
    : []),
];

if (!fs.existsSync(srcDir)) {
  console.warn('[ensure-mediapipe-wasm] node_modules/@mediapipe/tasks-vision/wasm not found; skipping.');
  process.exit(0);
}

let copied = 0;
for (const targetDir of targetDirs) {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const fileName of REQUIRED_FILES) {
    const srcFile = path.join(srcDir, fileName);
    const dstFile = path.join(targetDir, fileName);
    if (!fs.existsSync(srcFile)) {
      console.warn(`[ensure-mediapipe-wasm] Missing source file: ${srcFile}`);
      continue;
    }
    const srcStat = fs.statSync(srcFile);
    const needsCopy =
      !fs.existsSync(dstFile) || fs.statSync(dstFile).size !== srcStat.size;
    if (needsCopy) {
      fs.copyFileSync(srcFile, dstFile);
      copied++;
    }
  }
}

console.log(`[ensure-mediapipe-wasm] Ready (${copied} file(s) updated across ${targetDirs.length} target(s)).`);
