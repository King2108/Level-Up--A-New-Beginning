// High-resolution HTML5 Canvas 2D Activity Card Studio renderer.
// Supports 9:16 Story (1080x1920), 4:5 Portrait (1080x1350), and 1:1 Square (1080x1080)
// with 8 distinct visual templates and privacy-safe real GPS route rendering.

import type { GpsPoint } from '../types/levelup';

export type CardTemplate =
  | 'running'
  | 'sprinting'
  | 'gym'
  | 'pushups'
  | 'pullups'
  | 'reading'
  | 'study'
  | 'achievement'
  | 'progress';

export type CardTheme =
  | 'dark_aura'
  | 'neon'
  | 'minimal'
  | 'athletic'
  | 'nature'
  | 'gradient'
  | 'editorial'
  | 'cinematic_achievement';

export type CardAccent = string;
export type CardLayout = 'compact' | 'detailed' | 'cinematic';
export type CardFormat = 'story' | 'portrait' | 'square';
export type CardFontStyle = 'modern' | 'editorial' | 'mono' | 'bold_sport';
export type CardTextScale = 'compact' | 'standard' | 'large';
export type CardGlowIntensity = 'off' | 'subtle' | 'medium' | 'vivid';
export type CardBorderStyle = 'clean' | 'none' | 'double' | 'accent' | 'corner_ticks';
export type CardAlignment = 'left' | 'center';
export type CardSpacing = 'tight' | 'balanced' | 'airy';
export type CardBgPreset = 'theme' | 'aurora' | 'ember' | 'ocean' | 'obsidian' | 'slate';
export type RouteMapStyle = 'glow' | 'minimal' | 'dashed' | 'blueprint';

export interface CardMetric {
  key: string;
  label: string;
  value: string;
  enabled: boolean;
}

export interface ActivityCardConfig {
  template: CardTemplate;
  theme: CardTheme;
  accent: CardAccent;
  layout: CardLayout;
  format: CardFormat;
  title: string;
  subtitle: string;
  dateLabel: string;
  metrics: CardMetric[];
  signature: string;
  showBranding: boolean;
  hideGpsEndpoints: boolean;
  routePoints?: GpsPoint[];
  backgroundImage?: HTMLImageElement | null;
  // Enhanced customization options (all optional for backward compatibility)
  fontStyle?: CardFontStyle;
  textScale?: CardTextScale;
  glowIntensity?: CardGlowIntensity;
  borderStyle?: CardBorderStyle;
  alignment?: CardAlignment;
  spacing?: CardSpacing;
  bgPreset?: CardBgPreset;
  tagline?: string;
  achievementTitle?: string;
  showRoute?: boolean;
  routeStyle?: RouteMapStyle;
  routeColor?: string;
  routeScale?: number; // 0.65 - 1.25
  routeOffsetX?: number; // -80 - 80
  routeOffsetY?: number; // -80 - 80
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function getFonts(style: CardFontStyle) {
  switch (style) {
    case 'editorial':
      return {
        display: 'Georgia, "Times New Roman", serif',
        body: '"Plus Jakarta Sans", sans-serif',
        mono: '"JetBrains Mono", monospace',
      };
    case 'mono':
      return {
        display: '"JetBrains Mono", monospace',
        body: '"JetBrains Mono", monospace',
        mono: '"JetBrains Mono", monospace',
      };
    case 'bold_sport':
      return {
        display: 'Outfit, "Arial Black", sans-serif',
        body: 'Outfit, sans-serif',
        mono: '"JetBrains Mono", monospace',
      };
    default:
      return {
        display: 'Outfit, sans-serif',
        body: '"Plus Jakarta Sans", sans-serif',
        mono: '"JetBrains Mono", monospace',
      };
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 3): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) {
    const usedCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const remaining = words.slice(usedCount).join(' ');
    let last = remaining || line;
    if (ctx.measureText(last).width > maxWidth) {
      while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      last = `${last}…`;
    }
    lines.push(last);
  }
  return lines;
}

function hexAlpha(hex: string, alpha01: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(139,92,246,${alpha01})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha01})`;
}

export function renderActivityCard(canvas: HTMLCanvasElement, cfg: ActivityCardConfig) {
  const width = 1080;
  const height = cfg.format === 'story' ? 1920 : cfg.format === 'portrait' ? 1350 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontStyle = cfg.fontStyle || (cfg.theme === 'editorial' ? 'editorial' : cfg.theme === 'athletic' ? 'bold_sport' : 'modern');
  const fonts = getFonts(fontStyle);
  const textScaleMult = cfg.textScale === 'compact' ? 0.88 : cfg.textScale === 'large' ? 1.12 : 1;
  const glowMult =
    cfg.glowIntensity === 'off' ? 0 : cfg.glowIntensity === 'subtle' ? 0.55 : cfg.glowIntensity === 'vivid' ? 1.45 : 1;
  const alignment: CardAlignment = cfg.alignment || (cfg.theme === 'cinematic_achievement' ? 'center' : 'left');
  const spacingMult = cfg.spacing === 'tight' ? 0.82 : cfg.spacing === 'airy' ? 1.2 : 1;
  const borderStyle: CardBorderStyle =
    cfg.borderStyle ||
    (cfg.theme === 'editorial' ? 'double' : cfg.theme === 'athletic' ? 'corner_ticks' : cfg.theme === 'minimal' ? 'none' : 'clean');
  const isLightTheme = cfg.theme === 'editorial' && (!cfg.bgPreset || cfg.bgPreset === 'theme');
  const fgPrimary = isLightTheme ? '#0f172a' : '#f8fafc';
  const fgSecondary = isLightTheme ? '#475569' : '#cbd5e1';
  const fgMuted = isLightTheme ? '#64748b' : '#94a3b8';

  // 1. Base background gradient (bgPreset overrides theme gradient when selected)
  const grad = ctx.createLinearGradient(0, 0, width, height);
  const preset = cfg.bgPreset || 'theme';
  if (preset === 'aurora') {
    grad.addColorStop(0, '#070a1f');
    grad.addColorStop(0.45, '#1e1b4b');
    grad.addColorStop(0.8, '#0c4a6e');
    grad.addColorStop(1, '#064e3b');
  } else if (preset === 'ember') {
    grad.addColorStop(0, '#160909');
    grad.addColorStop(0.55, '#3b1510');
    grad.addColorStop(1, '#12080e');
  } else if (preset === 'ocean') {
    grad.addColorStop(0, '#041221');
    grad.addColorStop(0.5, '#0a2540');
    grad.addColorStop(1, '#051f24');
  } else if (preset === 'obsidian') {
    grad.addColorStop(0, '#050608');
    grad.addColorStop(0.5, '#0b0d12');
    grad.addColorStop(1, '#040507');
  } else if (preset === 'slate') {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
  } else if (cfg.theme === 'minimal') {
    grad.addColorStop(0, '#0c111d');
    grad.addColorStop(1, '#111827');
  } else if (cfg.theme === 'nature') {
    grad.addColorStop(0, '#041b16');
    grad.addColorStop(0.5, '#0b322a');
    grad.addColorStop(1, '#071412');
  } else if (cfg.theme === 'neon') {
    grad.addColorStop(0, '#05020f');
    grad.addColorStop(0.48, '#140836');
    grad.addColorStop(1, '#03202d');
  } else if (cfg.theme === 'gradient') {
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.48, '#4c1d95');
    grad.addColorStop(1, '#0e7490');
  } else if (cfg.theme === 'athletic') {
    grad.addColorStop(0, '#09090b');
    grad.addColorStop(0.6, '#141418');
    grad.addColorStop(1, '#090b10');
  } else if (cfg.theme === 'editorial') {
    grad.addColorStop(0, '#f5f2eb');
    grad.addColorStop(1, '#e8e2d5');
  } else if (cfg.theme === 'cinematic_achievement') {
    grad.addColorStop(0, '#04060f');
    grad.addColorStop(0.5, '#130e27');
    grad.addColorStop(1, '#1a1106');
  } else {
    // dark_aura
    grad.addColorStop(0, '#050712');
    grad.addColorStop(0.55, '#0e132b');
    grad.addColorStop(1, '#060812');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Optional photo / artwork background
  if (cfg.backgroundImage) {
    ctx.save();
    ctx.globalAlpha = isLightTheme ? 0.16 : cfg.theme === 'minimal' ? 0.12 : 0.44;
    const img = cfg.backgroundImage;
    const imgRatio = img.width / img.height;
    const canvasRatio = width / height;
    let dw = width;
    let dh = height;
    let dx = 0;
    let dy = 0;
    if (imgRatio > canvasRatio) {
      dh = height;
      dw = height * imgRatio;
      dx = (width - dw) / 2;
    } else {
      dw = width;
      dh = width / imgRatio;
      dy = (height - dh) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();

    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    if (isLightTheme) {
      scrim.addColorStop(0, 'rgba(245,242,235,0.78)');
      scrim.addColorStop(1, 'rgba(232,226,213,0.92)');
    } else {
      scrim.addColorStop(0, 'rgba(5,7,18,0.68)');
      scrim.addColorStop(0.5, 'rgba(5,7,18,0.52)');
      scrim.addColorStop(1, 'rgba(5,7,18,0.86)');
    }
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Theme-specific architectural motifs
  if (cfg.theme === 'neon' && glowMult > 0) {
    ctx.save();
    ctx.strokeStyle = hexAlpha(cfg.accent, 0.08 * Math.min(glowMult, 1.4));
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= width; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (cfg.theme === 'athletic') {
    ctx.save();
    ctx.fillStyle = hexAlpha(cfg.accent, 0.16);
    ctx.beginPath();
    ctx.moveTo(width * 0.62, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, height * 0.36);
    ctx.lineTo(width * 0.42, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = cfg.accent;
    ctx.fillRect(0, 0, 18, height);
    ctx.restore();
  }

  if (cfg.theme === 'nature') {
    ctx.save();
    ctx.strokeStyle = 'rgba(52,211,153,0.12)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(width * 0.9, height * 0.15, 220 + i * 110, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (cfg.theme === 'cinematic_achievement') {
    ctx.save();
    const rays = ctx.createRadialGradient(width / 2, height * 0.34, 40, width / 2, height * 0.34, 700);
    rays.addColorStop(0, hexAlpha('#f59e0b', 0.28 * Math.max(glowMult, 0.25)));
    rays.addColorStop(0.5, hexAlpha(cfg.accent, 0.16 * Math.max(glowMult, 0.25)));
    rays.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rays;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = hexAlpha('#f59e0b', 0.28);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.34, 240, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([8, 12]);
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.34, 275, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Ambient glow orbs
  if (glowMult > 0 && !isLightTheme) {
    const g1 = ctx.createRadialGradient(width * 0.18, height * 0.16, 20, width * 0.18, height * 0.16, 520);
    g1.addColorStop(0, hexAlpha(cfg.accent, Math.min(0.45, 0.26 * glowMult)));
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    const g2 = ctx.createRadialGradient(width * 0.86, height * 0.84, 20, width * 0.86, height * 0.84, 540);
    g2.addColorStop(
      0,
      cfg.theme === 'nature'
        ? hexAlpha('#10b981', Math.min(0.42, 0.22 * glowMult))
        : hexAlpha('#22d3ee', Math.min(0.42, 0.2 * glowMult))
    );
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
  }

  // 4. Outer Border / Frame
  const pad = cfg.format === 'story' ? 84 : cfg.format === 'portrait' ? 72 : 64;
  const fx = pad - 24;
  const fy = pad - 24;
  const fw = width - fx * 2;
  const fh = height - fy * 2;

  if (borderStyle === 'clean') {
    ctx.strokeStyle = isLightTheme ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, fx, fy, fw, fh, cfg.theme === 'editorial' ? 4 : 34);
    ctx.stroke();
  } else if (borderStyle === 'double') {
    ctx.strokeStyle = isLightTheme ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, fx, fy, fw, fh, 12);
    ctx.stroke();
    ctx.strokeStyle = isLightTheme ? 'rgba(15,23,42,0.12)' : hexAlpha(cfg.accent, 0.35);
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, fx + 12, fy + 12, fw - 24, fh - 24, 6);
    ctx.stroke();
  } else if (borderStyle === 'accent') {
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, fx, fy, fw, fh, 30);
    ctx.stroke();
  } else if (borderStyle === 'corner_ticks') {
    const tick = 54;
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 5;
    const corners = [
      [fx, fy, 1, 1],
      [fx + fw, fy, -1, 1],
      [fx, fy + fh, 1, -1],
      [fx + fw, fy + fh, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * tick, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * tick);
      ctx.stroke();
    }
  }

  // 5. Header brand & date
  const contentLeft = pad + 20;
  const contentRight = width - pad - 20;
  const contentWidth = contentRight - contentLeft;
  const anchorX = alignment === 'center' ? width / 2 : contentLeft;

  ctx.textAlign = 'left';
  if (cfg.showBranding) {
    ctx.font = `700 ${Math.round(38 * (cfg.theme === 'editorial' ? 0.92 : 1))}px ${fonts.display}`;
    ctx.fillStyle = fgPrimary;
    ctx.fillText('LEVEL UP', contentLeft, pad + 52);
    ctx.fillStyle = cfg.accent;
    ctx.fillRect(contentLeft, pad + 68, cfg.theme === 'editorial' ? 96 : 68, 5);
  }
  ctx.textAlign = 'right';
  ctx.font = `500 26px ${fonts.mono}`;
  ctx.fillStyle = fgSecondary;
  ctx.fillText(cfg.dateLabel, contentRight, pad + 48);

  if (cfg.theme === 'editorial') {
    ctx.strokeStyle = 'rgba(15,23,42,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(contentLeft, pad + 96);
    ctx.lineTo(contentRight, pad + 96);
    ctx.stroke();
  }

  // 6. Kicker / Achievement badge / Title / Subtitle / Tagline
  ctx.textAlign = alignment;
  const baseTitleY =
    cfg.format === 'story'
      ? cfg.layout === 'cinematic'
        ? 450
        : 330
      : cfg.format === 'portrait'
      ? cfg.layout === 'cinematic'
        ? 300
        : 260
      : 230;

  let cursorY = baseTitleY;
  const kickerText = (cfg.achievementTitle || cfg.template.replace('_', ' ')).toUpperCase();
  ctx.font = `700 ${Math.round(24 * textScaleMult)}px ${fonts.body}`;
  ctx.fillStyle = cfg.theme === 'cinematic_achievement' ? '#f59e0b' : cfg.accent;
  ctx.fillText(kickerText, anchorX, cursorY);
  cursorY += Math.round(74 * spacingMult);

  const titleSize = Math.round(
    (cfg.layout === 'compact' ? 62 : cfg.theme === 'editorial' ? 76 : 78) * textScaleMult
  );
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillStyle = fgPrimary;
  if (cfg.theme === 'neon' && glowMult > 0) {
    ctx.save();
    ctx.shadowColor = hexAlpha(cfg.accent, 0.7);
    ctx.shadowBlur = 18 * glowMult;
    const tLines = wrapLines(ctx, cfg.title, contentWidth, 3);
    for (const ln of tLines) {
      ctx.fillText(ln, anchorX, cursorY);
      cursorY += Math.round((titleSize + 10) * Math.max(0.95, spacingMult));
    }
    ctx.restore();
  } else {
    const tLines = wrapLines(ctx, cfg.title, contentWidth, 3);
    for (const ln of tLines) {
      ctx.fillText(ln, anchorX, cursorY);
      cursorY += Math.round((titleSize + 10) * Math.max(0.95, spacingMult));
    }
  }

  // Subtitle
  if (cfg.subtitle) {
    ctx.font = `400 ${Math.round(30 * textScaleMult)}px ${fonts.body}`;
    ctx.fillStyle = fgSecondary;
    const subLines = wrapLines(ctx, cfg.subtitle, contentWidth, 2);
    for (const ln of subLines) {
      ctx.fillText(ln, anchorX, cursorY - 6);
      cursorY += Math.round(40 * spacingMult);
    }
  }

  // Optional tagline
  if (cfg.tagline && cfg.tagline.trim()) {
    ctx.font = `500 italic ${Math.round(25 * textScaleMult)}px ${fonts.body}`;
    ctx.fillStyle = cfg.theme === 'cinematic_achievement' ? '#fbbf24' : cfg.accent;
    ctx.fillText(`“${cfg.tagline.trim()}”`, anchorX, cursorY + 8);
    cursorY += Math.round(44 * spacingMult);
  }

  cursorY += Math.round(36 * spacingMult);

  // 7. Optional real GPS route visualization (strictly from saved routePoints)
  const shouldShowRoute =
    cfg.showRoute !== false && Boolean(cfg.routePoints && cfg.routePoints.length >= 2);
  if (shouldShowRoute && cfg.routePoints) {
    const pts =
      cfg.hideGpsEndpoints && cfg.routePoints.length > 6
        ? cfg.routePoints.slice(2, cfg.routePoints.length - 2)
        : cfg.routePoints;
    const boxW = contentWidth;
    const boxH =
      cfg.format === 'story' ? 390 : cfg.format === 'portrait' ? 270 : 200;
    const boxX = contentLeft;
    const boxY = cursorY;

    const rStyle = cfg.routeStyle || 'glow';
    const rColor = cfg.routeColor || cfg.accent;
    const rScale = Math.max(0.55, Math.min(1.3, cfg.routeScale ?? 1));
    const rOffX = cfg.routeOffsetX ?? 0;
    const rOffY = cfg.routeOffsetY ?? 0;

    ctx.fillStyle =
      rStyle === 'blueprint'
        ? 'rgba(8,47,73,0.45)'
        : isLightTheme
        ? 'rgba(15,23,42,0.06)'
        : 'rgba(255,255,255,0.04)';
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 24);
    ctx.fill();
    ctx.strokeStyle =
      rStyle === 'blueprint'
        ? 'rgba(56,189,248,0.32)'
        : isLightTheme
        ? 'rgba(15,23,42,0.16)'
        : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (rStyle === 'blueprint') {
      ctx.save();
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 24);
      ctx.clip();
      ctx.strokeStyle = 'rgba(56,189,248,0.12)';
      ctx.lineWidth = 1;
      for (let gx = boxX + 40; gx < boxX + boxW; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, boxY);
        ctx.lineTo(gx, boxY + boxH);
        ctx.stroke();
      }
      for (let gy = boxY + 40; gy < boxY + boxH; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(boxX, gy);
        ctx.lineTo(boxX + boxW, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const latSpan = maxLat - minLat || 0.001;
    const lngSpan = maxLng - minLng || 0.001;

    const innerW = (boxW - 104) * rScale;
    const innerH = (boxH - 96) * rScale;
    const centerX = boxX + boxW / 2 + rOffX;
    const centerY = boxY + boxH / 2 + rOffY;

    ctx.save();
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 24);
    ctx.clip();

    ctx.beginPath();
    pts.forEach((p, idx) => {
      const rx = centerX - innerW / 2 + ((p.lng - minLng) / lngSpan) * innerW;
      const ry = centerY + innerH / 2 - ((p.lat - minLat) / latSpan) * innerH;
      if (idx === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    if (rStyle === 'glow' && glowMult > 0) {
      ctx.shadowColor = rColor;
      ctx.shadowBlur = 18 * glowMult;
    }
    if (rStyle === 'dashed') {
      ctx.setLineDash([18, 12]);
    }
    ctx.strokeStyle = rColor;
    ctx.lineWidth = rStyle === 'minimal' ? 6 : 9;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Draw endpoints only when privacy hiding is off
    if (!cfg.hideGpsEndpoints) {
      const startPt = pts[0];
      const endPt = pts[pts.length - 1];
      const sx = centerX - innerW / 2 + ((startPt.lng - minLng) / lngSpan) * innerW;
      const sy = centerY + innerH / 2 - ((startPt.lat - minLat) / latSpan) * innerH;
      const ex = centerX - innerW / 2 + ((endPt.lng - minLng) / lngSpan) * innerW;
      const ey = centerY + innerH / 2 - ((endPt.lat - minLat) / latSpan) * innerH;
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(ex, ey, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (cfg.hideGpsEndpoints) {
      ctx.font = `500 20px ${fonts.body}`;
      ctx.fillStyle = fgMuted;
      ctx.textAlign = 'right';
      ctx.fillText('Start & end hidden for privacy', boxX + boxW - 22, boxY + boxH - 18);
      ctx.textAlign = alignment;
    }

    cursorY += boxH + Math.round(48 * spacingMult);
  }

  // 8. Verified Metrics Grid
  const activeMetrics = cfg.metrics.filter((m) => m.enabled);
  const maxMetrics = cfg.layout === 'compact' ? 4 : 6;
  const shownMetrics = activeMetrics.slice(0, maxMetrics);
  const cols = shownMetrics.length <= 1 ? 1 : 2;
  const gap = Math.round(28 * spacingMult);
  const cellW = (contentWidth - gap * (cols - 1)) / cols;
  const cellH =
    cfg.format === 'story'
      ? cfg.layout === 'compact'
        ? 150
        : 180
      : cfg.format === 'portrait'
      ? 148
      : 130;

  shownMetrics.forEach((m, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const mx = contentLeft + col * (cellW + gap);
    const my = cursorY + row * (cellH + Math.round(24 * spacingMult));

    if (my + cellH > height - pad - 110) return;

    if (cfg.theme === 'editorial') {
      ctx.strokeStyle = 'rgba(15,23,42,0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + cellW, my);
      ctx.stroke();
    } else if (cfg.theme === 'athletic') {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(mx, my, cellW, cellH);
      ctx.fillStyle = cfg.accent;
      ctx.fillRect(mx, my, 8, cellH);
    } else {
      ctx.fillStyle = isLightTheme ? 'rgba(15,23,42,0.05)' : 'rgba(255,255,255,0.045)';
      drawRoundedRect(ctx, mx, my, cellW, cellH, cfg.theme === 'minimal' ? 14 : 24);
      ctx.fill();
      ctx.strokeStyle =
        cfg.theme === 'neon'
          ? hexAlpha(cfg.accent, 0.35)
          : isLightTheme
          ? 'rgba(15,23,42,0.14)'
          : 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const tx = alignment === 'center' ? mx + cellW / 2 : mx + 28;
    ctx.textAlign = alignment;
    ctx.fillStyle = fgMuted;
    ctx.font = `500 ${Math.round(22 * textScaleMult)}px ${fonts.body}`;
    ctx.fillText(m.label.toUpperCase(), tx, my + 46);

    ctx.fillStyle = fgPrimary;
    const valLen = m.value.length;
    const baseValSize = cfg.format === 'story' ? 54 : cfg.format === 'portrait' ? 46 : 42;
    const shrunk = valLen > 12 ? 0.62 : valLen > 8 ? 0.78 : 1;
    ctx.font = `700 ${Math.round(baseValSize * shrunk * textScaleMult)}px ${fonts.mono}`;
    ctx.fillText(m.value, tx, my + (cfg.format === 'story' ? 124 : cfg.format === 'portrait' ? 108 : 98));
  });

  // 9. Footer Signature
  const footerY = height - pad - 28;
  ctx.strokeStyle = isLightTheme ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(contentLeft, footerY - 52);
  ctx.lineTo(contentRight, footerY - 52);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `500 26px ${fonts.body}`;
  ctx.fillStyle = fgSecondary;
  ctx.fillText(cfg.signature || 'Build yourself, one day at a time.', contentLeft, footerY);

  ctx.textAlign = 'right';
  ctx.font = `600 22px ${fonts.mono}`;
  ctx.fillStyle = cfg.theme === 'cinematic_achievement' ? '#f59e0b' : cfg.accent;
  ctx.fillText('VERIFIED LOG', contentRight, footerY);
}
