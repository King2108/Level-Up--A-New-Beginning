import type { OutfitOccasion, OutfitPaletteSwatch, OutfitScanRecord } from '../types/levelup';
import { makeId } from './storage';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function rgbToHex(c: Rgb): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`.toUpperCase();
}

function rgbToHsl(c: Rgb): Hsl {
  const r = c.r / 255;
  const g = c.g / 255;
  const b = c.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function nameFromHsl(hsl: Hsl): string {
  const { h, s, l } = hsl;
  if (l <= 0.14) return 'Obsidian Black';
  if (l >= 0.88 && s < 0.22) return 'Crisp White';
  if (s < 0.12) {
    if (l < 0.28) return 'Charcoal';
    if (l < 0.48) return 'Slate Grey';
    if (l < 0.72) return 'Heather Grey';
    return 'Stone Off-White';
  }
  const lowSat = s < 0.3;
  if (h < 20 || h >= 340) {
    if (l < 0.3) return 'Burgundy';
    if (l > 0.72) return lowSat ? 'Dusty Rose' : 'Blush';
    return lowSat ? 'Muted Brick' : 'Crimson Red';
  }
  if (h < 45) {
    if (l < 0.32) return 'Espresso Brown';
    if (l < 0.56) return lowSat ? 'Camel Tan' : 'Rust Orange';
    return lowSat ? 'Sand Beige' : 'Warm Apricot';
  }
  if (h < 70) {
    if (l < 0.4) return 'Olive Ochre';
    if (lowSat) return 'Khaki Cream';
    return l > 0.72 ? 'Butter Yellow' : 'Mustard Gold';
  }
  if (h < 160) {
    if (l < 0.28) return 'Forest Green';
    if (lowSat) return l < 0.52 ? 'Olive Green' : 'Sage Green';
    return l > 0.65 ? 'Mint Green' : 'Emerald';
  }
  if (h < 200) {
    if (l < 0.32) return 'Deep Teal';
    return lowSat ? 'Steel Blue' : 'Teal Cyan';
  }
  if (h < 255) {
    if (l < 0.24) return 'Deep Navy';
    if (l < 0.46) return lowSat ? 'Indigo Denim' : 'Cobalt Blue';
    return l > 0.72 ? 'Powder Blue' : 'Sky Blue';
  }
  if (h < 295) {
    if (l < 0.3) return 'Plum';
    return lowSat ? 'Muted Lavender' : 'Violet';
  }
  return lowSat ? 'Mauve' : 'Magenta';
}

function isNeutral(hsl: Hsl): boolean {
  return hsl.s < 0.14 || hsl.l <= 0.16 || hsl.l >= 0.87;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function dominantColorInRegion(
  data: Uint8ClampedArray,
  imgW: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number
): Rgb {
  const bins = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const idx = (y * imgW + x) * 4;
      const a = data[idx + 3];
      if (a < 180) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      // Quantize to 24-unit buckets to group fabric shades despite shadows
      const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`;
      const entry = bins.get(key) || { count: 0, rSum: 0, gSum: 0, bSum: 0 };
      entry.count += 1;
      entry.rSum += r;
      entry.gSum += g;
      entry.bSum += b;
      bins.set(key, entry);
    }
  }
  let best = { count: -1, rSum: 128, gSum: 128, bSum: 128 };
  for (const b of bins.values()) {
    if (b.count > best.count) best = b;
  }
  const n = Math.max(1, best.count);
  return { r: best.rSum / n, g: best.gSum / n, b: best.bSum / n };
}

const OCCASION_GUIDANCE: Record<
  OutfitOccasion,
  { label: string; fitTip: string; quickTweaks: string[]; alternatives: string[]; seasonTip: string }
> = {
  casual: {
    label: 'Casual',
    fitTip: 'Aim for relaxed structure on top or bottom—if the top is oversized, keep trousers straight or tapered so the silhouette stays crisp.',
    quickTweaks: [
      'Try a light front half-tuck or roll sleeves once to sharpen proportions.',
      'Match belt/bag/watch strap tones lightly with your footwear.',
      'Check collar lay and smooth shoulder seams before heading out.',
    ],
    alternatives: [
      'Swap plain sneakers for clean white/off-white low-tops or suede loafers for an easy upgrade.',
      'Add a lightweight open overshirt in charcoal, olive, or washed denim for extra depth.',
    ],
    seasonTip: 'Breathable cotton/jersey works across mild-to-warm conditions; keep one removable layer handy indoors.',
  },
  smart_casual: {
    label: 'Smart Casual',
    fitTip: 'Keep the shoulder seam squarely at the edge of your shoulder and trousers hitting cleanly near the top of the shoe with minimal break.',
    quickTweaks: [
      'Tuck cleanly with a simple leather belt if wearing collared shirts or polos.',
      'Leave the top button unfastened for an effortless structured look.',
      'Wipe footwear soles clean—smart casual relies heavily on sharp shoes.',
    ],
    alternatives: [
      'Pair tailored chinos in sand, navy, or stone with a textured knit or crisp Oxford.',
      'Layer a minimal dark jacket or blazer over a plain heavyweight tee.',
    ],
    seasonTip: 'Best in moderate temperatures (18–26°C); switch to linen blends in heat or merino layers in cool weather.',
  },
  formal: {
    label: 'Formal / Interview',
    fitTip: 'Prioritize crisp shoulder fit, tapered sleeve length showing ~1 cm of cuff, and a clean vertical trouser line without bunching at the ankles.',
    quickTweaks: [
      'Fasten only the top button on a 2-button jacket while standing; undo when seated.',
      'Ensure belt leather matches dress shoe color closely.',
      'Remove excess pocket bulk (thick wallet/keys) to preserve clean tailoring.',
    ],
    alternatives: [
      'Stick to a disciplined 2–3 color palette anchored by navy, charcoal, or crisp white.',
      'Use subtle fabric texture (twill, poplin, wool) rather than loud prints for quiet authority.',
    ],
    seasonTip: 'Use lightweight breathable shirting under structured layers so you stay composed indoors.',
  },
  gym_activewear: {
    label: 'Gym / Activewear',
    fitTip: 'Athletic cuts should allow full overhead and squat mobility without pulling at shoulders or waistbands.',
    quickTweaks: [
      'Keep tonal contrast simple (dark bottoms + lighter or muted top) for a cohesive athletic look.',
      'Secure drawstrings inside the waistband and match sock height cleanly to shoes.',
    ],
    alternatives: [
      'Pair matte charcoal/black shorts or joggers with muted sage, slate, or bone tees.',
      'Add a structured zip hoodie or track jacket for warm-up and commute.',
    ],
    seasonTip: 'Prioritize moisture-wicking synthetic or cotton-poly blends for ventilation.',
  },
  streetwear: {
    label: 'Streetwear',
    fitTip: 'Balance intentional volume—relaxed cargos or wide trousers look sharpest paired with a boxy cropped top or clean shouldered jacket.',
    quickTweaks: [
      'Break up monochrome looks with one deliberate texture (nylon, canvas, washed cotton, or leather).',
      'Let cuffs stack cleanly or sit right above the tongue of statement sneakers.',
    ],
    alternatives: [
      'Anchor bold tops or sneakers with neutral slate, charcoal, ecru, or washed indigo bottoms.',
      'Use one restrained accessory (cap, minimal chain, or crossbody) instead of stacking too many.',
    ],
    seasonTip: 'Layering shines in cool weather; switch to boxy heavyweight tees and textured shorts in heat.',
  },
  everyday: {
    label: 'Everyday / Errands',
    fitTip: 'Go for reliable, wrinkle-resistant pieces that sit cleanly without constant adjusting.',
    quickTweaks: [
      'Anchor the look with two neutrals and at most one muted accent tone.',
      'Roll cuffs once or check hem symmetry for an effortlessly put-together silhouette.',
    ],
    alternatives: [
      'Keep a versatile neutral overshirt or zip layer ready to lift any simple tee-and-jeans base.',
    ],
    seasonTip: 'Comfortable all-day wear; pick breathable fabrics suited to walking and changing indoor AC.',
  },
  special_occasion: {
    label: 'Special Occasion',
    fitTip: 'Let one hero piece lead while keeping surrounding layers clean, fitted, and calm.',
    quickTweaks: [
      'Double-check collar, cuffs, and fabric creases under bright lighting before leaving.',
      'Coordinate watch/hardware tone subtly across belt buckle and jewelry.',
    ],
    alternatives: [
      'Elevate dark neutrals with rich deeper tones (burgundy, forest green, espresso, or midnight navy).',
    ],
    seasonTip: 'Match fabric weight to venue—lighter weaves for crowded indoor events, structured outer layer for outdoors.',
  },
};

function classifyHarmony(hslList: Hsl[]): {
  harmonyType: string;
  analysis: string;
  pairingIdeas: string[];
} {
  const chromatic = hslList.filter((c) => !isNeutral(c));
  const neutrals = hslList.length - chromatic.length;

  if (chromatic.length === 0) {
    return {
      harmonyType: 'Monochrome Neutral',
      analysis:
        'Your core visible zones rely on calm neutrals, creating a clean, cohesive foundation that reads timeless and intentional.',
      pairingIdeas: [
        'Add one muted earth accent (olive, camel, or burgundy) via overshirt, watch strap, or shoes.',
        'Use matte vs. crisp texture contrast (knit + denim or cotton + leather) so neutrals never look flat.',
        'Try crisp off-white or deep navy as a subtle bridge shade.',
      ],
    };
  }

  if (chromatic.length === 1 && neutrals >= 1) {
    return {
      harmonyType: 'Neutral + Single Accent',
      analysis:
        'One main color is cleanly anchored by neutrals—the easiest, most balanced formula for almost any setting.',
      pairingIdeas: [
        'Repeat your accent tone lightly once more (e.g., socks, cap, or watch detail) to tie the look together.',
        'Swap stark black for charcoal or espresso brown when you want softer contrast.',
        'Off-white / stone works universally as a brighter alternative to pure white.',
      ],
    };
  }

  const dists: number[] = [];
  for (let i = 0; i < chromatic.length; i++) {
    for (let j = i + 1; j < chromatic.length; j++) {
      dists.push(hueDistance(chromatic[i].h, chromatic[j].h));
    }
  }
  const maxDist = dists.length ? Math.max(...dists) : 0;

  if (maxDist <= 38) {
    return {
      harmonyType: 'Analogous / Tonal',
      analysis:
        'Visible hues sit close together on the color wheel, giving a smooth, intentional gradient effect.',
      pairingIdeas: [
        'Separate similar shades with a lighter or darker neutral layer (belt or crisp tee hem).',
        'Keep footwear in a grounded neutral like white, charcoal, or dark brown.',
        'Play with fabric sheen/weight difference so tones remain distinct.',
      ],
    };
  }
  if (maxDist >= 145) {
    return {
      harmonyType: 'Complementary Contrast',
      analysis:
        'Opposite-wheel tones create energetic visual contrast. Works best when one hue leads and the other stays slightly muted or smaller in area.',
      pairingIdeas: [
        'Let one color occupy ~60%, a neutral ~30%, and the contrasting color ~10%.',
        'Lower saturation on one piece to keep high contrast refined rather than loud.',
        'Neutral footwear prevents the bottom half from competing with your focal color.',
      ],
    };
  }
  return {
    harmonyType: 'Balanced Multi-Tone',
    analysis:
      'Multiple visible tones are interacting cleanly with room to tighten contrast using neutral anchors.',
    pairingIdeas: [
      'Anchor bold pairings with stone, navy, charcoal, or espresso bottoms.',
      'Aim for the 60-30-10 color rule (dominant neutral, secondary tone, small accent).',
      'Limit bright saturated hues to at most two items at once.',
    ],
  };
}

/**
 * 100% on-device offline outfit color & harmony analyzer.
 * Runs locally on the central torso/mid/lower regions of a compressed outfit image without uploading anything.
 */
export function analyzeOutfitColorsOffline(
  img: HTMLImageElement,
  occasion: OutfitOccasion,
  source: 'camera' | 'gallery'
): OutfitScanRecord {
  const canvas = document.createElement('canvas');
  const w = 120;
  const h = Math.max(80, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas context unavailable for offline color check.');
  }
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Sample central clothing bands (avoiding background margins)
  const x0 = Math.round(w * 0.28);
  const x1 = Math.round(w * 0.72);
  const topRgb = dominantColorInRegion(data, w, x0, x1, Math.round(h * 0.16), Math.round(h * 0.42));
  const midRgb = dominantColorInRegion(data, w, x0, x1, Math.round(h * 0.42), Math.round(h * 0.62));
  const botRgb = dominantColorInRegion(data, w, x0, x1, Math.round(h * 0.62), Math.round(h * 0.86));

  const topHsl = rgbToHsl(topRgb);
  const midHsl = rgbToHsl(midRgb);
  const botHsl = rgbToHsl(botRgb);

  const topName = nameFromHsl(topHsl);
  const midName = nameFromHsl(midHsl);
  const botName = nameFromHsl(botHsl);

  const swatches: OutfitPaletteSwatch[] = [
    { name: topName, hex: rgbToHex(topRgb), zone: 'top' },
    { name: midName, hex: rgbToHex(midRgb), zone: 'mid' },
    { name: botName, hex: rgbToHex(botRgb), zone: 'bottom' },
  ];

  const uniqueColors = Array.from(new Set([topName, midName, botName]));
  const contrastDiff = Math.round(Math.abs(topHsl.l - botHsl.l) * 100);
  const contrastLabel =
    contrastDiff >= 42
      ? `High Contrast (${contrastDiff}%)`
      : contrastDiff >= 20
        ? `Medium Contrast (${contrastDiff}%)`
        : `Low / Tonal Contrast (${contrastDiff}%)`;

  const harmony = classifyHarmony([topHsl, midHsl, botHsl]);
  const guide = OCCASION_GUIDANCE[occasion];

  return {
    id: makeId('out'),
    createdAt: new Date().toISOString(),
    occasion,
    source,
    visibleItems: [
      `Upper tone: ${topName}`,
      `Mid/waist tone: ${midName}`,
      `Lower tone: ${botName}`,
    ],
    occasionFit: `Offline color check tailored for ${guide.label}. Enable external Gemini AI above anytime for full garment, fit, fabric, and footwear analysis.`,
    harmonyType: harmony.harmonyType,
    paletteSwatches: swatches,
    contrastLabel,
    colorAnalysis: `${harmony.analysis} Detected palette: ${uniqueColors.join(', ')} (${contrastLabel.toLowerCase()} between top and lower zones).`,
    fitAndProportions: guide.fitTip,
    silhouetteBalance:
      contrastDiff >= 40
        ? 'Clear lightness contrast between upper and lower zones creates a defined waistline break.'
        : 'Low top-to-bottom contrast creates a smoother, elongating vertical column.',
    layeringAndAccessories:
      uniqueColors.length <= 2
        ? 'Clean two-tone base — one structured outer layer or restrained metallic/leather accessory adds dimension.'
        : 'Keep extra accessories neutral so your primary clothing colors remain the focal point.',
    fabricAndTextureNotes: 'Offline color mode samples dominant pixel hues only; lighting warmth can slightly shift shade names.',
    footwearAndGroomingNote: 'Keep footwear clean and coordinated with either your upper tone or a grounded neutral (white, charcoal, brown).',
    seasonAndWeatherFit: guide.seasonTip,
    whatWorksWell: [
      `Detected ${harmony.harmonyType.toLowerCase()} palette (${uniqueColors.join(' + ')}).`,
      `${contrastLabel} between upper and lower zones.`,
      'Processed 100% on your device with zero photo upload.',
    ],
    improvements: [
      guide.quickTweaks[0],
      harmony.pairingIdeas[0],
    ],
    quickUpgrades: guide.quickTweaks,
    colorPairingIdeas: harmony.pairingIdeas,
    alternativeIdeas: guide.alternatives,
    missingOrUncertain: [
      'Garment labels, exact fabric texture, wrinkles, and footwear require Online AI Outfit Analysis.',
    ],
    imageQualityNote: 'Offline Local Color Check (no image uploaded). For full tailoring & garment vision feedback, allow External AI.',
    processedVia: 'local_offline',
    hasStoredPhoto: false,
  };
}
