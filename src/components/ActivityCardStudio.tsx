import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Download,
  History,
  ImageDown,
  Loader2,
  Palette,
  RefreshCw,
  Share2,
  Trash2,
} from 'lucide-react';
import activityCardAbstract from '../assets/images/activity_card_abstract_1798493702432.jpg';
import {
  renderActivityCard,
  type CardAlignment,
  type CardBgPreset,
  type CardBorderStyle,
  type CardFontStyle,
  type CardFormat,
  type CardGlowIntensity,
  type CardLayout,
  type CardMetric,
  type CardSpacing,
  type CardTemplate,
  type CardTextScale,
  type CardTheme,
  type RouteMapStyle,
} from '../lib/cardRenderer';
import type { GpsPoint, LevelUpState, SavedActivityCard } from '../types/levelup';
import { makeId } from '../lib/storage';
import {
  buildCardFileName,
  isNativeMediaAvailable,
  saveCanvasToGallery,
  shareCanvasImage,
} from '../lib/nativeMedia';
import { useBackInterceptor } from '../lib/backNavigation';
import { buildCardSeedFromProgress } from './ProgressLogModal';
import { OptionSelect } from './OptionSelect';

export interface CardSeed {
  template: CardTemplate;
  title: string;
  subtitle: string;
  metrics: CardMetric[];
  routePoints?: GpsPoint[];
  sourceKind?: SavedActivityCard['sourceKind'];
  sourceId?: string;
  dateLabel?: string;
  achievementTitle?: string;
  photoDataUrl?: string;
}

interface ActivityCardStudioProps {
  state: LevelUpState;
  seed?: CardSeed | null;
  backLabel?: string;
  onSaveCard?: (card: SavedActivityCard) => void;
  onDeleteCard?: (cardId: string) => void;
  onBack: () => void;
}

const TEMPLATES: { id: CardTemplate; label: string }[] = [
  { id: 'running', label: 'Running' },
  { id: 'sprinting', label: 'Sprinting' },
  { id: 'gym', label: 'Gym' },
  { id: 'pushups', label: 'Push-Ups' },
  { id: 'pullups', label: 'Pull-Ups' },
  { id: 'reading', label: 'Reading' },
  { id: 'study', label: 'Study' },
  { id: 'progress', label: 'Free-Form' },
  { id: 'achievement', label: 'Achievement' },
];

const THEMES: { id: CardTheme; label: string }[] = [
  { id: 'dark_aura', label: 'Dark Aura' },
  { id: 'neon', label: 'Neon Perf.' },
  { id: 'minimal', label: 'Minimal Pro' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'nature', label: 'Nature' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'cinematic_achievement', label: 'Cinematic' },
];

const BG_PRESETS: { id: CardBgPreset; label: string }[] = [
  { id: 'theme', label: 'Theme Default' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'ember', label: 'Ember' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'slate', label: 'Slate' },
];

const ACCENTS = [
  { hex: '#8b5cf6', label: 'Purple' },
  { hex: '#22d3ee', label: 'Cyan' },
  { hex: '#f59e0b', label: 'Gold' },
  { hex: '#10b981', label: 'Emerald' },
  { hex: '#f43f5e', label: 'Crimson' },
];

function createSmallThumbnail(canvas: HTMLCanvasElement): string {
  const thumb = document.createElement('canvas');
  const targetW = 240;
  const targetH = Math.round((canvas.height / canvas.width) * targetW);
  thumb.width = targetW;
  thumb.height = targetH;
  const ctx = thumb.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(canvas, 0, 0, targetW, targetH);
  return thumb.toDataURL('image/jpeg', 0.65);
}

export const ActivityCardStudio: React.FC<ActivityCardStudioProps> = ({
  state,
  seed,
  backLabel = 'Back',
  onSaveCard,
  onDeleteCard,
  onBack,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);

  const [studioTab, setStudioTab] = useState<'design' | 'history'>('design');

  useBackInterceptor(studioTab === 'history', 30, () => {
    setStudioTab('design');
    return true;
  });
  const [loadedSeed, setLoadedSeed] = useState<CardSeed | null>(seed || null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);

  const [template, setTemplate] = useState<CardTemplate>(seed?.template || 'running');
  const [selectedProgressId, setSelectedProgressId] = useState<string>('');
  const [selectedRunId, setSelectedRunId] = useState<string>('');

  const [theme, setTheme] = useState<CardTheme>('dark_aura');
  const [bgPreset, setBgPreset] = useState<CardBgPreset>('theme');
  const [accent, setAccent] = useState('#8b5cf6');
  const [layout, setLayout] = useState<CardLayout>('cinematic');
  const [format, setFormat] = useState<CardFormat>('story');
  const [fontStyle, setFontStyle] = useState<CardFontStyle>('modern');
  const [textScale, setTextScale] = useState<CardTextScale>('standard');
  const [glowIntensity, setGlowIntensity] = useState<CardGlowIntensity>('medium');
  const [borderStyle, setBorderStyle] = useState<CardBorderStyle>('clean');
  const [alignment, setAlignment] = useState<CardAlignment>('left');
  const [spacing, setSpacing] = useState<CardSpacing>('balanced');

  const [useArtworkBg, setUseArtworkBg] = useState(true);
  const [showBranding, setShowBranding] = useState(true);
  const [hideGps, setHideGps] = useState(state.settings.hideGpsOnCardsByDefault);
  const [showRoute, setShowRoute] = useState(true);
  const [routeStyle, setRouteStyle] = useState<RouteMapStyle>('glow');
  const [routeColor, setRouteColor] = useState('#22d3ee');
  const [routeScale, setRouteScale] = useState(1);
  const [routeOffsetX, setRouteOffsetX] = useState(0);
  const [routeOffsetY, setRouteOffsetY] = useState(0);

  const [signature, setSignature] = useState(
    state.settings.personalSignature || 'Built one day at a time'
  );
  const [tagline, setTagline] = useState('');
  const [achievementTitle, setAchievementTitle] = useState(seed?.achievementTitle || '');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(seed?.photoDataUrl || null);
  const customPhotoObjectUrlRef = useRef<string | null>(null);
  const [metricToggles, setMetricToggles] = useState<Record<string, boolean>>({});
  const [shareNote, setShareNote] = useState('');
  const [saveGalleryState, setSaveGalleryState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveGalleryError, setSaveGalleryError] = useState('');
  const [lastGallerySavedSig, setLastGallerySavedSig] = useState<string>('');
  const [sharingCard, setSharingCard] = useState(false);

  // Clean up any created blob object URL when replaced or unmounted
  useEffect(() => {
    return () => {
      if (customPhotoObjectUrlRef.current) {
        URL.revokeObjectURL(customPhotoObjectUrlRef.current);
        customPhotoObjectUrlRef.current = null;
      }
    };
  }, []);

  const progressLogs = state.progressLogs || [];
  const savedCards = state.savedCards || [];

  // Sync incoming seed when opened from a workspace or Progress Logger
  useEffect(() => {
    if (seed) {
      setLoadedSeed(seed);
      setTemplate(seed.template);
      setAchievementTitle(seed.achievementTitle || '');
      if (seed.photoDataUrl) setCustomPhotoUrl(seed.photoDataUrl);
      setEditingCardId(null);
      setStudioTab('design');
    }
  }, [seed]);

  // Derive genuine metrics strictly from saved state — never fabricate missing values
  const activeData = useMemo<CardSeed>(() => {
    if (loadedSeed) return loadedSeed;

    const unitMeters = state.settings.distanceUnit === 'mi' ? 1609.344 : 1000;
    const wMult = state.settings.weightUnit === 'lb' ? 2.20462 : 1;

    if (template === 'progress') {
      const picked =
        progressLogs.find((p) => p.id === selectedProgressId) || progressLogs[0];
      if (picked) return buildCardSeedFromProgress(picked);
      return {
        template: 'progress',
        sourceKind: 'progress',
        title: 'Free-Form Progress',
        subtitle: 'Log a progress entry to populate your real activity card.',
        metrics: [{ key: 'status', label: 'Logged Entries', value: String(progressLogs.length), enabled: true }],
      };
    }

    if (template === 'running' || template === 'sprinting') {
      const match =
        (selectedRunId ? state.runs.find((r) => r.id === selectedRunId) : undefined) ||
        [...state.runs]
          .reverse()
          .find((r) =>
            template === 'sprinting' ? r.runType === 'sprint' || r.runType === 'interval' : true
          );
      if (match) {
        const dist = match.distanceM / unitMeters;
        const pace = dist > 0 ? match.movingSec / dist : 0;
        const paceStr =
          pace > 0
            ? (() => {
                const totalSec = Math.round(pace);
                return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
              })()
            : '—';
        return {
          template,
          sourceKind: 'run',
          sourceId: match.id,
          title: match.title,
          subtitle: `${match.runType.toUpperCase()} · ${match.points.length >= 2 ? 'Real GPS Recorded' : 'No GPS route saved'}`,
          routePoints: match.points.length >= 2 ? match.points : undefined,
          dateLabel: new Date(match.createdAt).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          metrics: [
            { key: 'dist', label: `Distance (${state.settings.distanceUnit})`, value: dist > 0 ? dist.toFixed(2) : '—', enabled: true },
            { key: 'time', label: 'Moving Time', value: match.movingSec > 0 ? `${Math.floor(match.movingSec / 60)}m ${match.movingSec % 60}s` : '—', enabled: true },
            { key: 'pace', label: `Avg Pace /${state.settings.distanceUnit}`, value: paceStr, enabled: true },
            { key: 'elev', label: 'Elevation Gain', value: match.elevationGainM > 0 ? `+${match.elevationGainM}m` : '—', enabled: true },
          ],
        };
      }
      return {
        template,
        sourceKind: 'run',
        title: template === 'sprinting' ? 'Sprint Session' : 'Endurance Run',
        subtitle: 'No saved GPS run yet — record a run to populate real metrics.',
        metrics: [
          { key: 'dist', label: `Distance (${state.settings.distanceUnit})`, value: '—', enabled: true },
          { key: 'pace', label: 'Avg Pace', value: '—', enabled: true },
        ],
      };
    }

    if (template === 'gym') {
      const last = state.gymSessions[state.gymSessions.length - 1];
      return {
        template,
        sourceKind: 'gym',
        sourceId: last?.id,
        title: last ? last.routineName : 'Gym Session',
        subtitle: last ? `${last.exercises.length} exercises completed` : 'Log a gym session to populate real data.',
        metrics: [
          { key: 'vol', label: `Volume (${state.settings.weightUnit})`, value: last ? String(Math.round(last.totalVolumeKg * wMult)) : '—', enabled: true },
          { key: 'dur', label: 'Duration', value: last ? `${Math.round(last.durationSec / 60)}m` : '—', enabled: true },
        ],
      };
    }

    if (template === 'pushups' || template === 'pullups') {
      const key = template === 'pushups' ? 'pushup' : 'pullup';
      const logs = state.calisthenicsLogs.filter((l) => l.exercise === key);
      const total = logs.reduce((s, l) => s + l.sets.reduce((a, b) => a + b, 0), 0);
      const best = logs.reduce((m, l) => Math.max(m, ...l.sets, 0), 0);
      return {
        template,
        sourceKind: 'calisthenics',
        title: template === 'pushups' ? 'Push-Up Milestone' : 'Pull-Up Milestone',
        subtitle: 'Verified calisthenics log',
        metrics: [
          { key: 'total', label: 'Logged Reps', value: total > 0 ? String(total) : '—', enabled: true },
          { key: 'best', label: 'Best Set', value: best > 0 ? `${best} reps` : '—', enabled: true },
        ],
      };
    }

    if (template === 'reading') {
      const last = state.books[state.books.length - 1];
      return {
        template,
        sourceKind: 'reading',
        sourceId: last?.id,
        title: last ? last.title : 'Personal Reading',
        subtitle: last ? `by ${last.author}` : 'Add a book to show real progress.',
        metrics: [
          { key: 'pages', label: 'Pages Read', value: last ? `${last.currentPage}/${last.totalPages}` : '—', enabled: true },
          { key: 'mins', label: 'Time Spent', value: last ? `${last.totalMinutes}m` : '—', enabled: true },
        ],
      };
    }

    if (template === 'study') {
      const totalMin = state.studyRecords.reduce((s, r) => s + r.durationMin, 0);
      const last = state.studyRecords[state.studyRecords.length - 1];
      return {
        template,
        sourceKind: 'study',
        sourceId: last?.id,
        title: last ? last.subject : 'Academic Study',
        subtitle: last ? last.topic : 'Log a study session to populate metrics.',
        metrics: [
          { key: 'hrs', label: 'Total Study', value: totalMin > 0 ? `${(totalMin / 60).toFixed(1)}h` : '—', enabled: true },
          { key: 'sess', label: 'Sessions', value: String(state.studyRecords.length), enabled: true },
        ],
      };
    }

    const lastAch = state.achievements[state.achievements.length - 1];
    return {
      template: 'achievement',
      sourceKind: 'achievement',
      sourceId: lastAch?.id,
      title: lastAch ? lastAch.title : 'LEVEL UP Milestone',
      subtitle: lastAch ? lastAch.message : 'Real achievements appear automatically as you progress.',
      metrics: [
        { key: 'runs', label: 'Total Runs', value: String(state.runs.length), enabled: true },
        { key: 'gym', label: 'Gym Sessions', value: String(state.gymSessions.length), enabled: true },
        { key: 'logs', label: 'Progress Logs', value: String(progressLogs.length), enabled: true },
      ],
    };
  }, [loadedSeed, template, state, selectedProgressId, selectedRunId, progressLogs]);

  const effectiveDateLabel =
    activeData.dateLabel ||
    new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  const redraw = () => {
    if (!canvasRef.current) return;
    renderActivityCard(canvasRef.current, {
      template,
      theme,
      accent,
      layout,
      format,
      title: activeData.title,
      subtitle: activeData.subtitle,
      dateLabel: effectiveDateLabel,
      metrics: activeData.metrics.map((m) => ({
        ...m,
        enabled: metricToggles[m.key] !== undefined ? metricToggles[m.key] : true,
      })),
      signature,
      showBranding,
      hideGpsEndpoints: hideGps,
      routePoints: activeData.routePoints,
      backgroundImage: bgImgRef.current,
      fontStyle,
      textScale,
      glowIntensity,
      borderStyle,
      alignment,
      spacing,
      bgPreset,
      tagline,
      achievementTitle: achievementTitle.trim() || undefined,
      showRoute,
      routeStyle,
      routeColor,
      routeScale,
      routeOffsetX,
      routeOffsetY,
    });
  };

  // Preload artwork / photo background
  useEffect(() => {
    const src =
      customPhotoUrl ||
      (useArtworkBg ? activityCardAbstract : null);
    if (!src) {
      bgImgRef.current = null;
      redraw();
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      bgImgRef.current = img;
      redraw();
    };
    img.onerror = () => {
      bgImgRef.current = null;
      redraw();
    };
    img.src = src;
  }, [customPhotoUrl, useArtworkBg]);

  useEffect(() => {
    if (studioTab === 'design') redraw();
  }, [
    studioTab,
    template,
    theme,
    bgPreset,
    accent,
    layout,
    format,
    fontStyle,
    textScale,
    glowIntensity,
    borderStyle,
    alignment,
    spacing,
    showBranding,
    hideGps,
    showRoute,
    routeStyle,
    routeColor,
    routeScale,
    routeOffsetX,
    routeOffsetY,
    signature,
    tagline,
    achievementTitle,
    metricToggles,
    activeData,
    effectiveDateLabel,
  ]);

  const handleSaveToGallery = async () => {
    if (!canvasRef.current || saveGalleryState === 'saving') return;
    if (lastGallerySavedSig === currentCardSignature && saveGalleryState === 'saved') {
      setShareNote(
        isNativeMediaAvailable()
          ? 'This card is already saved in Pictures/LEVEL UP.'
          : 'This card was just downloaded as PNG.'
      );
      return;
    }
    setSaveGalleryState('saving');
    setSaveGalleryError('');
    setShareNote('');
    try {
      const fileName = buildCardFileName(activeData.title, template, theme, format, 'png');
      const result = await saveCanvasToGallery(canvasRef.current, {
        fileName,
        mimeType: 'image/png',
        albumName: 'LEVEL UP',
      });
      setSaveGalleryState('saved');
      setLastGallerySavedSig(currentCardSignature);
      if (result.mode === 'android_mediastore') {
        setShareNote(`Saved to Gallery · ${result.path || `Pictures/LEVEL UP/${result.displayName}`}`);
      } else {
        setShareNote(`Downloaded ${result.displayName}.`);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not save image to Gallery. Please try again.';
      setSaveGalleryState('error');
      setSaveGalleryError(msg);
      setShareNote('');
    }
  };

  const handleShare = async () => {
    if (!canvasRef.current || sharingCard) return;
    setSharingCard(true);
    setSaveGalleryError('');
    try {
      const fileName = buildCardFileName(activeData.title, template, theme, format, 'png');
      const result = await shareCanvasImage(canvasRef.current, {
        fileName,
        title: activeData.title,
        text: `${activeData.title} — LEVEL UP`,
        mimeType: 'image/png',
      });
      if (result.canceled) {
        setShareNote('Share canceled.');
      } else if (result.mode === 'android_share_sheet' || result.mode === 'web_share') {
        setShareNote('Opened share sheet.');
      } else {
        setShareNote('Downloaded PNG image.');
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Could not share card image.';
      setShareNote(msg);
    } finally {
      setSharingCard(false);
    }
  };

  const serializeCardStateSignature = (params: {
    title: string;
    subtitle: string;
    dateLabel: string;
    sourceKind: string;
    sourceId?: string;
    template: string;
    theme: string;
    accent: string;
    layout: string;
    format: string;
    fontStyle: string;
    textScale: string;
    glowIntensity: string;
    borderStyle: string;
    alignment: string;
    spacing: string;
    bgPreset: string;
    tagline: string;
    achievementTitle: string;
    signature: string;
    showBranding: boolean;
    useArtworkBg: boolean;
    hideGpsEndpoints: boolean;
    showRoute: boolean;
    routeStyle: string;
    routeColor: string;
    routeScale: number;
    routeOffsetX: number;
    routeOffsetY: number;
    metricToggles: Record<string, boolean>;
  }) =>
    JSON.stringify({
      ...params,
      metricToggles: Object.keys(params.metricToggles)
        .sort()
        .reduce<Record<string, boolean>>((acc, k) => {
          acc[k] = params.metricToggles[k];
          return acc;
        }, {}),
    });

  const currentCardSignature = useMemo(
    () =>
      serializeCardStateSignature({
        title: activeData.title,
        subtitle: activeData.subtitle,
        dateLabel: effectiveDateLabel,
        sourceKind: activeData.sourceKind || 'custom',
        sourceId: activeData.sourceId,
        template,
        theme,
        accent,
        layout,
        format,
        fontStyle,
        textScale,
        glowIntensity,
        borderStyle,
        alignment,
        spacing,
        bgPreset,
        tagline,
        achievementTitle,
        signature,
        showBranding,
        useArtworkBg,
        hideGpsEndpoints: hideGps,
        showRoute,
        routeStyle,
        routeColor,
        routeScale,
        routeOffsetX,
        routeOffsetY,
        metricToggles,
      }),
    [
      activeData.title,
      activeData.subtitle,
      effectiveDateLabel,
      activeData.sourceKind,
      activeData.sourceId,
      template,
      theme,
      accent,
      layout,
      format,
      fontStyle,
      textScale,
      glowIntensity,
      borderStyle,
      alignment,
      spacing,
      bgPreset,
      tagline,
      achievementTitle,
      signature,
      showBranding,
      useArtworkBg,
      hideGps,
      showRoute,
      routeStyle,
      routeColor,
      routeScale,
      routeOffsetX,
      routeOffsetY,
      metricToggles,
    ]
  );

  const isCardAlreadySaved = useMemo(() => {
    if (customPhotoUrl) return false;
    return savedCards.some(
      (c) =>
        serializeCardStateSignature({
          title: c.title,
          subtitle: c.subtitle,
          dateLabel: c.dateLabel,
          sourceKind: c.sourceKind || 'custom',
          sourceId: c.sourceId,
          template: c.design.template,
          theme: c.design.theme,
          accent: c.design.accent || '#8b5cf6',
          layout: c.design.layout,
          format: c.design.format,
          fontStyle: c.design.fontStyle || 'modern',
          textScale: c.design.textScale || 'standard',
          glowIntensity: c.design.glowIntensity || 'medium',
          borderStyle: c.design.borderStyle || 'clean',
          alignment: c.design.alignment || 'left',
          spacing: c.design.spacing || 'balanced',
          bgPreset: c.design.bgPreset || 'theme',
          tagline: c.design.tagline || '',
          achievementTitle: c.design.achievementTitle || '',
          signature: c.design.signature || state.settings.personalSignature,
          showBranding: c.design.showBranding,
          useArtworkBg: c.design.useArtworkBg,
          hideGpsEndpoints: c.design.hideGpsEndpoints,
          showRoute: c.design.showRoute !== false,
          routeStyle: c.design.routeStyle || 'glow',
          routeColor: c.design.routeColor || c.design.accent || '#22d3ee',
          routeScale: c.design.routeScale ?? 1,
          routeOffsetX: c.design.routeOffsetX ?? 0,
          routeOffsetY: c.design.routeOffsetY ?? 0,
          metricToggles: c.design.metricToggles || {},
        }) === currentCardSignature
    );
  }, [savedCards, currentCardSignature, customPhotoUrl, state.settings.personalSignature]);

  useEffect(() => {
    if (lastGallerySavedSig && lastGallerySavedSig !== currentCardSignature && saveGalleryState === 'saved') {
      setSaveGalleryState('idle');
    }
  }, [currentCardSignature, lastGallerySavedSig, saveGalleryState]);

  const handleSaveDesign = () => {
    if (!onSaveCard || !canvasRef.current || isCardAlreadySaved) return;
    const nowIso = new Date().toISOString();
    const card: SavedActivityCard = {
      id: editingCardId || makeId('crd'),
      title: activeData.title,
      subtitle: activeData.subtitle,
      dateLabel: effectiveDateLabel,
      sourceKind: activeData.sourceKind || 'custom',
      sourceId: activeData.sourceId,
      metrics: activeData.metrics.map((m) => ({
        ...m,
        enabled: metricToggles[m.key] !== undefined ? metricToggles[m.key] : true,
      })),
      routePoints: activeData.routePoints,
      thumbnailDataUrl: createSmallThumbnail(canvasRef.current),
      design: {
        template,
        theme,
        accent,
        layout,
        format,
        fontStyle,
        textScale,
        glowIntensity,
        borderStyle,
        alignment,
        spacing,
        bgPreset,
        tagline,
        achievementTitle,
        signature,
        showBranding,
        useArtworkBg,
        hideGpsEndpoints: hideGps,
        showRoute,
        routeStyle,
        routeColor,
        routeScale,
        routeOffsetX,
        routeOffsetY,
        metricToggles,
      },
      createdAt:
        savedCards.find((c) => c.id === editingCardId)?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    onSaveCard(card);
    setEditingCardId(card.id);
    setShareNote('Card design saved to Card History.');
  };

  const reopenSavedCard = (card: SavedActivityCard, alternateStyle = false) => {
    setLoadedSeed({
      template: (card.design.template as CardTemplate) || 'progress',
      title: card.title,
      subtitle: card.subtitle,
      dateLabel: card.dateLabel,
      sourceKind: card.sourceKind,
      sourceId: card.sourceId,
      metrics: card.metrics,
      routePoints: card.routePoints,
      achievementTitle: card.design.achievementTitle,
    });
    setTemplate((card.design.template as CardTemplate) || 'progress');
    if (alternateStyle) {
      const otherThemes = THEMES.filter((t) => t.id !== card.design.theme);
      const nextTheme = otherThemes[Math.floor(Math.random() * otherThemes.length)].id;
      setTheme(nextTheme);
      setEditingCardId(null);
      setShareNote(`Generated a fresh ${nextTheme.replace('_', ' ')} variation from this activity.`);
    } else {
      setTheme((card.design.theme as CardTheme) || 'dark_aura');
      setEditingCardId(card.id);
      setShareNote('Loaded saved card design for editing.');
    }
    setBgPreset((card.design.bgPreset as CardBgPreset) || 'theme');
    setAccent(card.design.accent || '#8b5cf6');
    setLayout((card.design.layout as CardLayout) || 'cinematic');
    setFormat(card.design.format || 'story');
    setFontStyle((card.design.fontStyle as CardFontStyle) || 'modern');
    setTextScale((card.design.textScale as CardTextScale) || 'standard');
    setGlowIntensity((card.design.glowIntensity as CardGlowIntensity) || 'medium');
    setBorderStyle((card.design.borderStyle as CardBorderStyle) || 'clean');
    setAlignment((card.design.alignment as CardAlignment) || 'left');
    setSpacing((card.design.spacing as CardSpacing) || 'balanced');
    setTagline(card.design.tagline || '');
    setAchievementTitle(card.design.achievementTitle || '');
    setSignature(card.design.signature || state.settings.personalSignature);
    setShowBranding(card.design.showBranding);
    setUseArtworkBg(card.design.useArtworkBg);
    setHideGps(card.design.hideGpsEndpoints);
    setShowRoute(card.design.showRoute !== false);
    setRouteStyle((card.design.routeStyle as RouteMapStyle) || 'glow');
    setRouteColor(card.design.routeColor || card.design.accent || '#22d3ee');
    setRouteScale(card.design.routeScale ?? 1);
    setRouteOffsetX(card.design.routeOffsetX ?? 0);
    setRouteOffsetY(card.design.routeOffsetY ?? 0);
    setMetricToggles(card.design.metricToggles || {});
    setStudioTab('design');
  };

  const hasGpsRoute = Boolean(activeData.routePoints && activeData.routePoints.length >= 2);

  return (
    <div className="space-y-3.5 animate-lu-rise">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (studioTab === 'history') {
              setStudioTab('design');
            } else {
              onBack();
            }
          }}
          className="min-h-[38px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{studioTab === 'history' ? 'Studio' : backLabel}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStudioTab('design')}
            className={`min-h-[34px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              studioTab === 'design'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" /> Studio
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('history')}
            className={`min-h-[34px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              studioTab === 'history'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]'
            }`}
          >
            <History className="w-3.5 h-3.5" /> History ({savedCards.length})
          </button>
        </div>
      </div>

      {studioTab === 'history' ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold">Saved Card History</h2>
            <p className="text-xs text-[var(--muted)]">
              Reopen, restyle, re-export, or delete saved card designs. Deleting a card never deletes the original activity.
            </p>
          </div>
          {savedCards.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-8 text-center space-y-1.5">
              <p className="text-sm font-medium">No saved card designs yet</p>
              <p className="text-xs text-[var(--muted)]">
                Customize a card in Studio and tap “Save to History” to keep it here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedCards.map((card) => (
                <div
                  key={card.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/30 overflow-hidden flex flex-col"
                >
                  {card.thumbnailDataUrl ? (
                    <img
                      src={card.thumbnailDataUrl}
                      alt={card.title}
                      className="w-full h-44 object-cover bg-black/40"
                    />
                  ) : (
                    <div className="w-full h-44 bg-[var(--surface-2)] flex items-center justify-center text-xs text-[var(--muted)]">
                      Saved Card
                    </div>
                  )}
                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-sm font-semibold leading-snug break-words">{card.title}</div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {card.design.theme.replace('_', ' ')} · {card.design.format.toUpperCase()} · {card.dateLabel}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => reopenSavedCard(card, false)}
                        className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-[11px] font-medium cursor-pointer"
                      >
                        Edit / Export
                      </button>
                      <button
                        type="button"
                        onClick={() => reopenSavedCard(card, true)}
                        title="Generate another design from the same activity"
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface)] text-[11px] text-[var(--fg)] flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Restyle
                      </button>
                      {onDeleteCard && (
                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          aria-label="Delete saved card design"
                          className="min-w-[34px] min-h-[34px] rounded-lg bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Preview */}
          <div className="lg:col-span-5 flex flex-col items-center gap-2.5 lg:sticky lg:top-20">
            <div className="w-full max-w-[360px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
              <canvas
                ref={canvasRef}
                className="w-full h-auto rounded-xl block"
                aria-label="Activity card preview"
              />
            </div>
            <div className="flex flex-col gap-2 w-full max-w-[360px]">
              <button
                type="button"
                onClick={() => void handleSaveToGallery()}
                disabled={saveGalleryState === 'saving'}
                className="min-h-[40px] w-full rounded-xl bg-[var(--emerald)] text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {saveGalleryState === 'saving' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving to Gallery…
                  </>
                ) : saveGalleryState === 'saved' && lastGallerySavedSig === currentCardSignature ? (
                  <>
                    <Check className="w-4 h-4" />
                    {isNativeMediaAvailable() ? 'Saved to Gallery' : 'PNG Downloaded'}
                  </>
                ) : isNativeMediaAvailable() ? (
                  <>
                    <ImageDown className="w-4 h-4" /> Save to Gallery
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" /> Save PNG to Device
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSaveDesign}
                  disabled={!onSaveCard || isCardAlreadySaved}
                  className="min-h-[38px] rounded-xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[11px] font-medium text-[var(--fg)] flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isCardAlreadySaved ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--emerald)]" /> Design Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5" /> Save Design
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  disabled={sharingCard}
                  className="min-h-[38px] rounded-xl bg-[var(--accent)] text-[11px] font-medium text-[var(--accent-fg)] flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {sharingCard ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Sharing…
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" /> Share Activity Card
                    </>
                  )}
                </button>
              </div>
            </div>

            {saveGalleryError && (
              <div className="w-full max-w-[360px] rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2.5 flex items-start justify-between gap-2 text-xs text-[var(--danger)]">
                <span className="leading-snug">{saveGalleryError}</span>
                <button
                  type="button"
                  onClick={() => void handleSaveToGallery()}
                  className="shrink-0 min-h-[28px] px-2.5 rounded-lg bg-[var(--surface)] border border-[var(--danger)]/40 text-[11px] font-semibold text-[var(--fg)] cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {shareNote && !saveGalleryError && (
              <p className="text-xs text-[var(--accent-2)] text-center max-w-[360px] leading-snug">
                {shareNote}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3.5">
            {/* Activity Source Template */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--muted)]">Activity Type</span>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setLoadedSeed(null);
                      setEditingCardId(null);
                      setTemplate(tpl.id);
                    }}
                    className={`min-h-[34px] px-3 rounded-lg text-xs cursor-pointer ${
                      template === tpl.id
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                        : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              {/* Pick specific saved Run */}
              {(template === 'running' || template === 'sprinting') && state.runs.length > 0 && !loadedSeed && (
                <OptionSelect
                  title="Select Saved Run"
                  value={selectedRunId}
                  options={[
                    { value: '', label: 'Latest matching saved run' },
                    ...[...state.runs].reverse().map((r) => ({
                      value: r.id,
                      label: `${r.title} · ${r.runType.toUpperCase()} (${(r.distanceM / 1000).toFixed(2)} km)`,
                    })),
                  ]}
                  onChange={(val) => {
                    setEditingCardId(null);
                    setSelectedRunId(val);
                  }}
                  triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
                />
              )}

              {/* Pick specific Free-Form Progress Entry */}
              {template === 'progress' && progressLogs.length > 0 && !loadedSeed && (
                <OptionSelect
                  title="Select Progress Entry"
                  value={selectedProgressId}
                  options={progressLogs.map((p) => ({
                    value: p.id,
                    label: `${p.activityName} (${p.date})`,
                  }))}
                  onChange={(val) => {
                    setEditingCardId(null);
                    setSelectedProgressId(val);
                  }}
                  triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
                />
              )}
            </div>

            {/* 8 Distinct Visual Templates */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--muted)]">Visual Design (8 Layouts)</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {THEMES.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => {
                      setTheme(th.id);
                      setBgPreset('theme');
                    }}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs cursor-pointer ${
                      theme === th.id
                        ? 'bg-[var(--accent-soft)] text-[var(--fg)] border border-[var(--accent)]'
                        : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Format (9:16, 4:5, 1:1) & Layout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--muted)]">Export Format</span>
                <div className="flex gap-1.5">
                  {([
                    { id: 'story', label: '9:16 Story' },
                    { id: 'portrait', label: '4:5 Post' },
                    { id: 'square', label: '1:1 Square' },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormat(f.id)}
                      className={`flex-1 min-h-[36px] rounded-lg text-[11px] cursor-pointer ${
                        format === f.id ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--muted)]">Layout Mode</span>
                <div className="flex gap-1.5">
                  {(['compact', 'detailed', 'cinematic'] as CardLayout[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLayout(l)}
                      className={`flex-1 min-h-[36px] rounded-lg text-xs capitalize cursor-pointer ${
                        layout === l ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Background Gradient & Accent */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <OptionSelect<CardBgPreset>
                label="Background Gradient"
                title="Background Gradient"
                value={bgPreset}
                options={BG_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
                onChange={(val) => setBgPreset(val)}
                className="text-xs"
                triggerClassName="min-h-[38px] bg-[var(--surface-2)]/60 text-xs"
              />

              <div className="space-y-1.5">
                <span className="text-xs text-[var(--muted)]">Accent Color</span>
                <div className="flex gap-2 items-center pt-1">
                  {ACCENTS.map((ac) => (
                    <button
                      key={ac.hex}
                      type="button"
                      onClick={() => setAccent(ac.hex)}
                      aria-label={ac.label}
                      className={`w-7 h-7 rounded-full cursor-pointer border-2 ${
                        accent === ac.hex ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: ac.hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={accent}
                    onChange={(e) => setAccent(e.target.value)}
                    aria-label="Custom accent color"
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </div>
              </div>
            </div>

            {/* Typography, Glow, Border, Alignment, Spacing */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <OptionSelect<CardFontStyle>
                label="Font Style"
                title="Font Style"
                value={fontStyle}
                options={[
                  { value: 'modern', label: 'Modern' },
                  { value: 'editorial', label: 'Editorial Serif' },
                  { value: 'bold_sport', label: 'Bold Athletic' },
                  { value: 'mono', label: 'Technical Mono' },
                ]}
                onChange={(val) => setFontStyle(val)}
                triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
              />

              <OptionSelect<CardTextScale>
                label="Text Size"
                title="Text Size"
                value={textScale}
                options={[
                  { value: 'compact', label: 'Compact' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'large', label: 'Large' },
                ]}
                onChange={(val) => setTextScale(val)}
                triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
              />

              <OptionSelect<CardGlowIntensity>
                label="Glow Intensity"
                title="Glow Intensity"
                value={glowIntensity}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'subtle', label: 'Subtle' },
                  { value: 'medium', label: 'Balanced' },
                  { value: 'vivid', label: 'Vivid' },
                ]}
                onChange={(val) => setGlowIntensity(val)}
                triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
              />

              <OptionSelect<CardBorderStyle>
                label="Border / Frame"
                title="Border / Frame"
                value={borderStyle}
                options={[
                  { value: 'clean', label: 'Clean Frame' },
                  { value: 'double', label: 'Double Rule' },
                  { value: 'accent', label: 'Accent Border' },
                  { value: 'corner_ticks', label: 'Corner Ticks' },
                  { value: 'none', label: 'None' },
                ]}
                onChange={(val) => setBorderStyle(val)}
                triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
              />

              <OptionSelect<CardAlignment>
                label="Alignment"
                title="Alignment"
                value={alignment}
                options={[
                  { value: 'left', label: 'Left' },
                  { value: 'center', label: 'Centered' },
                ]}
                onChange={(val) => setAlignment(val)}
                triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
              />

              <OptionSelect<CardSpacing>
                label="Spacing"
                title="Spacing"
                value={spacing}
                options={[
                  { value: 'tight', label: 'Tight' },
                  { value: 'balanced', label: 'Balanced' },
                  { value: 'airy', label: 'Airy' },
                ]}
                onChange={(val) => setSpacing(val)}
                triggerClassName="min-h-[36px] bg-[var(--surface-2)]/60 text-xs"
              />
            </div>

            {/* GPS Route Customization (shown only when real GPS points exist) */}
            {hasGpsRoute && (
              <div className="rounded-xl border border-[var(--accent-2)]/30 bg-[var(--surface-2)]/40 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--accent-2)]">GPS Route Overlay (Real Coordinates)</span>
                  <div className="flex gap-3">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={showRoute} onChange={(e) => setShowRoute(e.target.checked)} className="accent-[var(--accent-2)]" />
                      Show Route
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={hideGps} onChange={(e) => setHideGps(e.target.checked)} className="accent-[var(--accent-2)]" />
                      Hide Start/End
                    </label>
                  </div>
                </div>
                {showRoute && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                    <OptionSelect<RouteMapStyle>
                      label="Style"
                      title="Route Style"
                      value={routeStyle}
                      options={[
                        { value: 'glow', label: 'Glow' },
                        { value: 'minimal', label: 'Minimal' },
                        { value: 'dashed', label: 'Dashed' },
                        { value: 'blueprint', label: 'Blueprint' },
                      ]}
                      onChange={(val) => setRouteStyle(val)}
                      triggerClassName="min-h-[32px] bg-[var(--surface)] text-xs"
                    />
                    <label className="space-y-1">
                      <span className="text-[var(--muted)]">Route Color</span>
                      <input
                        type="color"
                        value={routeColor}
                        onChange={(e) => setRouteColor(e.target.value)}
                        className="w-full h-[32px] rounded-lg cursor-pointer bg-transparent"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--muted)]">Scale ({Math.round(routeScale * 100)}%)</span>
                      <input
                        type="range"
                        min="0.65"
                        max="1.25"
                        step="0.05"
                        value={routeScale}
                        onChange={(e) => setRouteScale(Number(e.target.value))}
                        className="w-full accent-[var(--accent-2)]"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="text-[var(--muted)]">Offset X / Y</span>
                      <div className="flex gap-1">
                        <input
                          type="range"
                          min="-70"
                          max="70"
                          value={routeOffsetX}
                          onChange={(e) => setRouteOffsetX(Number(e.target.value))}
                          className="w-1/2 accent-[var(--accent-2)]"
                          aria-label="Route horizontal offset"
                        />
                        <input
                          type="range"
                          min="-50"
                          max="50"
                          value={routeOffsetY}
                          onChange={(e) => setRouteOffsetY(Number(e.target.value))}
                          className="w-1/2 accent-[var(--accent-2)]"
                          aria-label="Route vertical offset"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Metrics toggles */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--muted)]">Show / Hide Metrics</span>
              <div className="flex flex-wrap gap-3">
                {activeData.metrics.map((m) => (
                  <label key={m.key} className="flex items-center gap-1.5 text-xs text-[var(--fg)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={metricToggles[m.key] !== undefined ? metricToggles[m.key] : true}
                      onChange={(e) => setMetricToggles((t) => ({ ...t, [m.key]: e.target.checked }))}
                      className="accent-[var(--accent)]"
                    />
                    {m.label}
                  </label>
                ))}
              </div>
            </div>

            {/* Optional Labels & Media */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[var(--muted)]">Custom Achievement Title (optional)</span>
                <input
                  type="text"
                  value={achievementTitle}
                  onChange={(e) => setAchievementTitle(e.target.value)}
                  placeholder="e.g. PERSONAL RECORD"
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--muted)]">Optional Tagline</span>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Short inspiring line..."
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showBranding} onChange={(e) => setShowBranding(e.target.checked)} className="accent-[var(--accent)]" />
                Show LEVEL UP branding
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={useArtworkBg} onChange={(e) => setUseArtworkBg(e.target.checked)} className="accent-[var(--accent)]" />
                Use abstract dark aura artwork
              </label>
              <label className="flex items-center gap-2 cursor-pointer sm:col-span-2">
                <span className="text-[var(--muted)]">Optional photo:</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (customPhotoObjectUrlRef.current) {
                        URL.revokeObjectURL(customPhotoObjectUrlRef.current);
                      }
                      const nextUrl = URL.createObjectURL(file);
                      customPhotoObjectUrlRef.current = nextUrl;
                      setCustomPhotoUrl(nextUrl);
                    }
                  }}
                  className="text-[11px] max-w-[200px]"
                />
                {customPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      if (customPhotoObjectUrlRef.current) {
                        URL.revokeObjectURL(customPhotoObjectUrlRef.current);
                        customPhotoObjectUrlRef.current = null;
                      }
                      setCustomPhotoUrl(null);
                    }}
                    className="text-[11px] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--muted)]">Personal Signature</span>
              <input
                type="text"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
