import React, { useEffect, useId, useState } from 'react';
import type { ExerciseIllustrationStyle } from '../../types/levelup';
import { resolveExerciseVisualSpec } from '../../data/exerciseVisuals';
import type {
  ArrowSpec,
  MuscleZoneId,
  PoseFrame,
  PoseJoints,
  PropKind,
  Pt,
} from '../../data/visualTypes';
import { MuscularAthleteIllustration } from './MuscularAthleteRenderer';

export interface ExerciseDiagramProps {
  id?: string;
  name: string;
  muscleGroup: string;
  style?: ExerciseIllustrationStyle;
  /** 0 = Start, 1 = Execution / Mid, 2 = Finish / End */
  frame?: 0 | 1 | 2;
  /** Optional gentle frame cycling (for Settings preview or Guidelines Play) */
  animated?: boolean;
  /** Show compact view frame chip inside diagram */
  showFrameLabel?: boolean;
  className?: string;
}

const PRIMARY_ORANGE = '#F97316';
const SECONDARY_AMBER = '#F59E0B';
const BIOMECH_CYAN = '#38BDF8';
const EQUIP_SLATE = '#64748B';

function mid(a: Pt, b: Pt): Pt {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function renderProps(props: PropKind[] | undefined, j: PoseJoints, loadAt?: Pt) {
  if (!props || props.length === 0) return null;
  const barPt = loadAt || mid(j.wrL, j.wrR);
  return (
    <g>
      {props.map((p, idx) => {
        switch (p) {
          case 'floor':
            return (
              <line
                key={idx}
                x1="6"
                y1="59"
                x2="58"
                y2="59"
                stroke={EQUIP_SLATE}
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.7"
              />
            );
          case 'mat':
            return (
              <g key={idx}>
                <line x1="6" y1="51" x2="58" y2="51" stroke={EQUIP_SLATE} strokeWidth="2.8" strokeLinecap="round" opacity="0.55" />
                <line x1="6" y1="51" x2="58" y2="51" stroke={EQUIP_SLATE} strokeWidth="1" opacity="0.85" />
              </g>
            );
          case 'bench_flat':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="43" x2="43" y2="43" />
                <line x1="17" y1="43" x2="17" y2="56" />
                <line x1="38" y1="43" x2="38" y2="56" />
              </g>
            );
          case 'bench_incline':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="14" y1="22" x2="33" y2="43" />
                <line x1="33" y1="43" x2="43" y2="44" />
                <line x1="20" y1="30" x2="20" y2="56" />
                <line x1="38" y1="44" x2="38" y2="56" />
              </g>
            );
          case 'bench_decline':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="13" y1="47" x2="42" y2="38" />
                <line x1="22" y1="44" x2="22" y2="56" />
                <line x1="38" y1="39" x2="38" y2="56" />
              </g>
            );
          case 'pullup_bar':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2.2" strokeLinecap="round">
                <line x1="12" y1="8" x2="52" y2="8" />
                <line x1="15" y1="4" x2="15" y2="8" />
                <line x1="49" y1="4" x2="49" y2="8" />
              </g>
            );
          case 'dip_bars':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="18" y1="37" x2="44" y2="37" />
                <line x1="20" y1="37" x2="20" y2="58" />
                <line x1="42" y1="37" x2="42" y2="58" />
              </g>
            );
          case 'wall_right':
            return (
              <line key={idx} x1="48" y1="6" x2="48" y2="59" stroke={EQUIP_SLATE} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
            );
          case 'wall_left':
            return (
              <line key={idx} x1="14" y1="6" x2="14" y2="59" stroke={EQUIP_SLATE} strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
            );
          case 'doorway':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2.2" strokeLinecap="round">
                <line x1="16" y1="8" x2="16" y2="59" />
                <line x1="48" y1="8" x2="48" y2="59" />
                <line x1="16" y1="8" x2="48" y2="8" />
              </g>
            );
          case 'box_right':
            return (
              <rect key={idx} x="36" y="41" width="16" height="18" rx="1.5" stroke={EQUIP_SLATE} strokeWidth="1.8" fill={EQUIP_SLATE} fillOpacity="0.16" />
            );
          case 'box_left':
            return (
              <rect key={idx} x="8" y="38" width="14" height="21" rx="1.5" stroke={EQUIP_SLATE} strokeWidth="1.8" fill={EQUIP_SLATE} fillOpacity="0.16" />
            );
          case 'cable_high_right':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="1.5" strokeLinecap="round">
                <line x1="54" y1="6" x2="54" y2="59" strokeWidth="2.2" />
                <line x1="54" y1="10" x2={j.wrR[0]} y2={j.wrR[1]} strokeDasharray="2.5 2" />
              </g>
            );
          case 'cable_high_left':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="1.5" strokeLinecap="round">
                <line x1="10" y1="6" x2="10" y2="59" strokeWidth="2.2" />
                <line x1="10" y1="10" x2={j.wrL[0]} y2={j.wrL[1]} strokeDasharray="2.5 2" />
              </g>
            );
          case 'cable_low_right':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="1.5" strokeLinecap="round">
                <line x1="55" y1="14" x2="55" y2="58" strokeWidth="2.2" />
                <line x1="55" y1="36" x2={j.wrR[0]} y2={j.wrR[1]} strokeDasharray="2.5 2" />
              </g>
            );
          case 'barbell_hands':
            return (
              <g key={idx}>
                <line x1={barPt[0] - 11} y1={barPt[1]} x2={barPt[0] + 11} y2={barPt[1]} stroke={EQUIP_SLATE} strokeWidth="2.2" strokeLinecap="round" />
                <rect x={barPt[0] - 13} y={barPt[1] - 4.5} width="3" height="9" rx="1" fill={EQUIP_SLATE} />
                <rect x={barPt[0] + 10} y={barPt[1] - 4.5} width="3" height="9" rx="1" fill={EQUIP_SLATE} />
              </g>
            );
          case 'barbell_shoulders': {
            const s = mid(j.shL, j.shR);
            return (
              <g key={idx}>
                <line x1={s[0] - 10} y1={s[1] - 1} x2={s[0] + 10} y2={s[1] - 1} stroke={EQUIP_SLATE} strokeWidth="2.2" strokeLinecap="round" />
                <circle cx={s[0] - 10} cy={s[1] - 1} r="4" fill={EQUIP_SLATE} opacity="0.85" />
                <circle cx={s[0] + 10} cy={s[1] - 1} r="4" fill={EQUIP_SLATE} opacity="0.85" />
              </g>
            );
          }
          case 'barbell_hips': {
            const h = mid(j.hipL, j.hipR);
            return (
              <g key={idx}>
                <circle cx={h[0]} cy={h[1] - 1} r="5.5" fill={EQUIP_SLATE} opacity="0.85" />
                <circle cx={h[0]} cy={h[1] - 1} r="1.8" fill="var(--surface)" />
              </g>
            );
          }
          case 'dumbbells':
            return (
              <g key={idx} fill={EQUIP_SLATE}>
                <rect x={j.wrL[0] - 3.5} y={j.wrL[1] - 2} width="7" height="4" rx="1.2" opacity="0.85" />
                <rect x={j.wrR[0] - 3.5} y={j.wrR[1] - 2} width="7" height="4" rx="1.2" opacity="0.85" />
              </g>
            );
          case 'kettlebell': {
            const k = mid(j.wrL, j.wrR);
            return (
              <g key={idx}>
                <circle cx={k[0]} cy={k[1] + 2.5} r="3.6" fill={EQUIP_SLATE} />
                <path d={`M${k[0] - 2} ${k[1]} C${k[0] - 2} ${k[1] - 3}, ${k[0] + 2} ${k[1] - 3}, ${k[0] + 2} ${k[1]}`} stroke={EQUIP_SLATE} strokeWidth="1.4" fill="none" />
              </g>
            );
          }
          case 'band_horizontal':
            return (
              <line key={idx} x1={j.wrL[0]} y1={j.wrL[1]} x2={j.wrR[0]} y2={j.wrR[1]} stroke="#F97316" strokeWidth="1.7" strokeDasharray="3 1.5" opacity="0.85" />
            );
          case 'band_feet':
            return (
              <line key={idx} x1={j.wrR[0]} y1={j.wrR[1]} x2={j.anR[0]} y2={j.anR[1] - 1} stroke="#F97316" strokeWidth="1.6" strokeDasharray="2.5 1.5" />
            );
          case 'ab_wheel':
            return (
              <circle key={idx} cx={j.wrR[0]} cy={j.wrR[1]} r="4" stroke={EQUIP_SLATE} strokeWidth="2" fill="none" />
            );
          case 'bike':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="1.8" fill="none">
                <circle cx="20" cy="49" r="8" />
                <circle cx="46" cy="49" r="8" />
                <line x1="20" y1="49" x2="32" y2="49" />
                <line x1="32" y1="49" x2="43" y2="33" />
                <line x1="43" y1="33" x2="46" y2="49" />
                <line x1="24" y1="35" x2="32" y2="49" />
                <line x1="40" y1="31" x2="47" y2="31" />
              </g>
            );
          case 'stairs':
            return (
              <path key={idx} d="M10 58 H24 V49 H36 V40 H48 V31 H58" stroke={EQUIP_SLATE} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            );
          case 'jump_rope':
            return (
              <path key={idx} d={`M${j.wrL[0]} ${j.wrL[1]} Q32 63 ${j.wrR[0]} ${j.wrR[1]}`} stroke={EQUIP_SLATE} strokeWidth="1.4" fill="none" strokeDasharray="2 1.5" />
            );
          case 'leg_press_sled':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="32" x2="26" y2="48" />
                <line x1={j.anR[0] + 1} y1={j.anR[1] - 7} x2={j.anR[0] + 5} y2={j.anR[1] + 7} strokeWidth="3" />
              </g>
            );
          case 'leg_ext_machine':
          case 'leg_curl_machine':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="16" y1="18" x2="18" y2="40" />
                <line x1="18" y1="40" x2="36" y2="40" />
                <circle cx={j.anR[0]} cy={j.anR[1]} r="2.6" fill={EQUIP_SLATE} />
              </g>
            );
          case 'chest_press_machine':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="18" y1="14" x2="18" y2="45" />
                <line x1="18" y1="41" x2="34" y2="41" />
                <line x1="46" y1="12" x2="46" y2="58" />
                <line x1="46" y1="27" x2={j.wrR[0]} y2={j.wrR[1]} strokeWidth="2.4" />
              </g>
            );
          case 'chair_support':
            return (
              <g key={idx} stroke={EQUIP_SLATE} strokeWidth="2" strokeLinecap="round">
                <line x1="44" y1="35" x2="56" y2="35" />
                <line x1="48" y1="35" x2="48" y2="58" />
              </g>
            );
          case 'vertical_pole':
            return (
              <line key={idx} x1="11" y1="6" x2="11" y2="59" stroke={EQUIP_SLATE} strokeWidth="3" strokeLinecap="round" />
            );
          default:
            return null;
        }
      })}
    </g>
  );
}

/** Return SVG overlay coordinates for highlighting active muscles directly on the pose figure */
function renderMuscleOverlays(
  j: PoseJoints,
  zones: MuscleZoneId[],
  color: string,
  opacity: number,
  radiusScale = 1
) {
  const shMid = mid(j.shL, j.shR);
  const hipMid = mid(j.hipL, j.hipR);
  const torsoMid = mid(shMid, hipMid);

  return (
    <g fill={color} opacity={opacity}>
      {zones.map((z) => {
        switch (z) {
          case 'chest':
            return <ellipse key={z} cx={shMid[0] + (j.shR[0] - j.shL[0]) * 0.1} cy={shMid[1] + (hipMid[1] - shMid[1]) * 0.25} rx={4.6 * radiusScale} ry={3.2 * radiusScale} />;
          case 'upper_back':
          case 'lats':
            return <ellipse key={z} cx={torsoMid[0]} cy={shMid[1] + (hipMid[1] - shMid[1]) * 0.35} rx={5.2 * radiusScale} ry={4.2 * radiusScale} />;
          case 'lower_back':
            return <ellipse key={z} cx={hipMid[0]} cy={hipMid[1] - 3.5} rx={4 * radiusScale} ry={3 * radiusScale} />;
          case 'front_delts':
          case 'side_delts':
          case 'rear_delts':
            return (
              <g key={z}>
                <circle cx={j.shL[0]} cy={j.shL[1]} r={3.6 * radiusScale} />
                <circle cx={j.shR[0]} cy={j.shR[1]} r={3.6 * radiusScale} />
              </g>
            );
          case 'biceps':
          case 'triceps': {
            const bL = mid(j.shL, j.elL);
            const bR = mid(j.shR, j.elR);
            return (
              <g key={z}>
                <circle cx={bL[0]} cy={bL[1]} r={2.8 * radiusScale} />
                <circle cx={bR[0]} cy={bR[1]} r={2.8 * radiusScale} />
              </g>
            );
          }
          case 'forearms': {
            const fL = mid(j.elL, j.wrL);
            const fR = mid(j.elR, j.wrR);
            return (
              <g key={z}>
                <circle cx={fL[0]} cy={fL[1]} r={2.4 * radiusScale} />
                <circle cx={fR[0]} cy={fR[1]} r={2.4 * radiusScale} />
              </g>
            );
          }
          case 'abs':
            return <ellipse key={z} cx={torsoMid[0]} cy={torsoMid[1] + 2} rx={3.6 * radiusScale} ry={5 * radiusScale} />;
          case 'obliques':
            return (
              <g key={z}>
                <circle cx={torsoMid[0] - 3.2} cy={torsoMid[1] + 1.5} r={2.8 * radiusScale} />
                <circle cx={torsoMid[0] + 3.2} cy={torsoMid[1] + 1.5} r={2.8 * radiusScale} />
              </g>
            );
          case 'pelvic_floor':
            return <ellipse key={z} cx={hipMid[0]} cy={hipMid[1] + 1.5} rx={5.2 * radiusScale} ry={2.7 * radiusScale} />;
          case 'glutes':
            return <circle key={z} cx={hipMid[0]} cy={hipMid[1]} r={4.6 * radiusScale} />;
          case 'quads':
          case 'hamstrings': {
            const qL = mid(j.hipL, j.knL);
            const qR = mid(j.hipR, j.knR);
            return (
              <g key={z}>
                <ellipse cx={qL[0]} cy={qL[1]} rx={2.9 * radiusScale} ry={4.2 * radiusScale} />
                <ellipse cx={qR[0]} cy={qR[1]} rx={2.9 * radiusScale} ry={4.2 * radiusScale} />
              </g>
            );
          }
          case 'calves': {
            const cL = mid(j.knL, j.anL);
            const cR = mid(j.knR, j.anR);
            return (
              <g key={z}>
                <circle cx={cL[0]} cy={cL[1]} r={2.6 * radiusScale} />
                <circle cx={cR[0]} cy={cR[1]} r={2.6 * radiusScale} />
              </g>
            );
          }
          case 'hip_flexors':
            return <ellipse key={z} cx={hipMid[0]} cy={hipMid[1] - 0.5} rx={4.2 * radiusScale} ry={2.5 * radiusScale} />;
          case 'neck': {
            const n = mid(j.head, shMid);
            return <circle key={z} cx={n[0]} cy={n[1]} r={2.6 * radiusScale} />;
          }
          default:
            return null;
        }
      })}
    </g>
  );
}

function renderArrows(arrows: ArrowSpec[] | undefined, color: string, markerId: string) {
  if (!arrows || arrows.length === 0) return null;
  return (
    <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" markerEnd={`url(#${markerId})`}>
      {arrows.map((a, idx) =>
        a.curved ? (
          <path
            key={idx}
            d={`M${a.from[0]} ${a.from[1]} Q${a.curved[0]} ${a.curved[1]} ${a.to[0]} ${a.to[1]}`}
            opacity="0.9"
          />
        ) : (
          <line key={idx} x1={a.from[0]} y1={a.from[1]} x2={a.to[0]} y2={a.to[1]} opacity="0.9" />
        )
      )}
    </g>
  );
}

function renderOrbit(orbit: PoseFrame['orbit'], color: string) {
  if (!orbit) return null;
  return (
    <circle
      cx={orbit.cx}
      cy={orbit.cy}
      r={orbit.r}
      stroke={color}
      strokeWidth="1.3"
      strokeDasharray="2.5 2"
      fill="none"
      opacity="0.8"
    />
  );
}

function renderBreathWave(wave: PoseFrame['breathWave']) {
  if (!wave) return null;
  const color = wave === 'inhale' ? '#38BDF8' : wave === 'exhale' ? '#34D399' : '#94A3B8';
  return (
    <g stroke={color} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.9">
      <path d="M12 18 Q20 12 28 18 T44 18 T54 18" />
    </g>
  );
}

/** Dual Front + Rear Anatomical Muscle Map View */
function renderMuscleMap(
  primary: MuscleZoneId[],
  secondary: MuscleZoneId[],
  j: PoseJoints
) {
  const has = (z: MuscleZoneId) =>
    primary.includes(z) ? PRIMARY_ORANGE : secondary.includes(z) ? SECONDARY_AMBER : 'var(--muted)';
  const op = (z: MuscleZoneId) =>
    primary.includes(z) ? 0.95 : secondary.includes(z) ? 0.72 : 0.22;

  const shMid = mid(j.shL, j.shR);
  const hipMid = mid(j.hipL, j.hipR);

  return (
    <g>
      {/* Front Silhouette (Left half, centered x=17) */}
      <g opacity="0.98">
        <circle cx="17" cy="11" r="3.6" fill="var(--fg)" opacity="0.28" />
        {/* Torso outline */}
        <path d="M12 16 H22 L21 34 H13 Z" fill="var(--fg)" opacity="0.14" stroke="var(--fg)" strokeOpacity="0.32" strokeWidth="0.9" />
        {/* Neck */}
        <rect x="15.3" y="14.2" width="3.4" height="2.4" rx="1" fill={has('neck')} opacity={op('neck')} />
        {/* Chest */}
        <rect x="12.6" y="17.5" width="4.1" height="4.4" rx="1.2" fill={has('chest')} opacity={op('chest')} />
        <rect x="17.3" y="17.5" width="4.1" height="4.4" rx="1.2" fill={has('chest')} opacity={op('chest')} />
        {/* Front/Side Delts */}
        <circle cx="10.8" cy="18.2" r="2.2" fill={has('front_delts') !== 'var(--muted)' ? has('front_delts') : has('side_delts')} opacity={Math.max(op('front_delts'), op('side_delts'))} />
        <circle cx="23.2" cy="18.2" r="2.2" fill={has('front_delts') !== 'var(--muted)' ? has('front_delts') : has('side_delts')} opacity={Math.max(op('front_delts'), op('side_delts'))} />
        {/* Biceps */}
        <rect x="8.8" y="20.6" width="2.4" height="6.2" rx="1.2" fill={has('biceps')} opacity={op('biceps')} />
        <rect x="22.8" y="20.6" width="2.4" height="6.2" rx="1.2" fill={has('biceps')} opacity={op('biceps')} />
        {/* Forearms */}
        <rect x="7.8" y="27.2" width="2.1" height="6.4" rx="1" fill={has('forearms')} opacity={op('forearms')} />
        <rect x="24.1" y="27.2" width="2.1" height="6.4" rx="1" fill={has('forearms')} opacity={op('forearms')} />
        {/* Abs & Obliques */}
        <rect x="14.5" y="22.6" width="5" height="8.5" rx="1.2" fill={has('abs')} opacity={op('abs')} />
        <rect x="12.5" y="23.2" width="1.7" height="7.2" rx="0.8" fill={has('obliques')} opacity={op('obliques')} />
        <rect x="19.8" y="23.2" width="1.7" height="7.2" rx="0.8" fill={has('obliques')} opacity={op('obliques')} />
        {/* Hip Flexors / Pelvic Floor */}
        <ellipse cx="17" cy="33" rx="3.8" ry="1.8" fill={has('pelvic_floor') !== 'var(--muted)' ? has('pelvic_floor') : has('hip_flexors')} opacity={Math.max(op('pelvic_floor'), op('hip_flexors'))} />
        {/* Quads */}
        <rect x="12.7" y="34.8" width="3.7" height="10.2" rx="1.6" fill={has('quads')} opacity={op('quads')} />
        <rect x="17.6" y="34.8" width="3.7" height="10.2" rx="1.6" fill={has('quads')} opacity={op('quads')} />
        {/* Shins */}
        <rect x="13" y="45.8" width="2.8" height="8.5" rx="1.2" fill="var(--fg)" opacity="0.2" />
        <rect x="18.2" y="45.8" width="2.8" height="8.5" rx="1.2" fill="var(--fg)" opacity="0.2" />
        <text x="17" y="60.5" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="var(--muted)">FRONT</text>
      </g>

      {/* Subtle center divider */}
      <line x1="32" y1="8" x2="32" y2="57" stroke="var(--border)" strokeWidth="0.8" strokeDasharray="2 2" />

      {/* Rear Silhouette (Right half, centered x=47) */}
      <g opacity="0.98">
        <circle cx="47" cy="11" r="3.6" fill="var(--fg)" opacity="0.28" />
        <path d="M42 16 H52 L51 34 H43 Z" fill="var(--fg)" opacity="0.14" stroke="var(--fg)" strokeOpacity="0.32" strokeWidth="0.9" />
        {/* Upper Back / Traps */}
        <path d="M42.5 16.6 H51.5 L49.6 22.8 H44.4 Z" fill={has('upper_back')} opacity={op('upper_back')} />
        {/* Rear Delts */}
        <circle cx="40.8" cy="18.2" r="2.2" fill={has('rear_delts')} opacity={op('rear_delts')} />
        <circle cx="53.2" cy="18.2" r="2.2" fill={has('rear_delts')} opacity={op('rear_delts')} />
        {/* Lats */}
        <path d="M42.4 20.5 L45.2 21.5 L44.2 29.2 L42.7 26.8 Z" fill={has('lats')} opacity={op('lats')} />
        <path d="M51.6 20.5 L48.8 21.5 L49.8 29.2 L51.3 26.8 Z" fill={has('lats')} opacity={op('lats')} />
        {/* Triceps */}
        <rect x="38.8" y="20.6" width="2.4" height="6.2" rx="1.2" fill={has('triceps')} opacity={op('triceps')} />
        <rect x="52.8" y="20.6" width="2.4" height="6.2" rx="1.2" fill={has('triceps')} opacity={op('triceps')} />
        {/* Forearms */}
        <rect x="37.8" y="27.2" width="2.1" height="6.4" rx="1" fill={has('forearms')} opacity={op('forearms')} />
        <rect x="54.1" y="27.2" width="2.1" height="6.4" rx="1" fill={has('forearms')} opacity={op('forearms')} />
        {/* Lower Back */}
        <rect x="44.7" y="25" width="4.6" height="5.5" rx="1.1" fill={has('lower_back')} opacity={op('lower_back')} />
        {/* Glutes */}
        <ellipse cx="45" cy="32.8" rx="2.5" ry="2.6" fill={has('glutes')} opacity={op('glutes')} />
        <ellipse cx="49" cy="32.8" rx="2.5" ry="2.6" fill={has('glutes')} opacity={op('glutes')} />
        {/* Hamstrings */}
        <rect x="42.7" y="35.8" width="3.7" height="9.2" rx="1.6" fill={has('hamstrings')} opacity={op('hamstrings')} />
        <rect x="47.6" y="35.8" width="3.7" height="9.2" rx="1.6" fill={has('hamstrings')} opacity={op('hamstrings')} />
        {/* Calves */}
        <ellipse cx="44.4" cy="49.5" rx="1.8" ry="4.4" fill={has('calves')} opacity={op('calves')} />
        <ellipse cx="49.6" cy="49.5" rx="1.8" ry="4.4" fill={has('calves')} opacity={op('calves')} />
        <text x="47" y="60.5" textAnchor="middle" fontSize="4.6" fontWeight="700" fill="var(--muted)">BACK</text>
      </g>

      {/* Tiny posture glyph badge at top-center */}
      <g transform="translate(27,2) scale(0.16)" opacity="0.65">
        <circle cx={j.head[0]} cy={j.head[1]} r="5" fill="var(--fg)" />
        <line x1={shMid[0]} y1={shMid[1]} x2={hipMid[0]} y2={hipMid[1]} stroke="var(--fg)" strokeWidth="6" strokeLinecap="round" />
        <line x1={hipMid[0]} y1={hipMid[1]} x2={j.anR[0]} y2={j.anR[1]} stroke="var(--fg)" strokeWidth="5" strokeLinecap="round" />
        <line x1={shMid[0]} y1={shMid[1]} x2={j.wrR[0]} y2={j.wrR[1]} stroke="var(--fg)" strokeWidth="4.5" strokeLinecap="round" />
      </g>
    </g>
  );
}

export const ExerciseDiagram: React.FC<ExerciseDiagramProps> = ({
  id,
  name,
  muscleGroup,
  style = 'hybrid',
  frame: controlledFrame,
  animated = false,
  showFrameLabel = false,
  className = 'w-12 h-12',
}) => {
  const uid = useId().replace(/:/g, '');
  const [autoFrame, setAutoFrame] = useState<0 | 1 | 2>(1);

  useEffect(() => {
    if (!animated) return;
    const timer = window.setInterval(() => {
      setAutoFrame((f) => ((f + 1) % 3) as 0 | 1 | 2);
    }, 1150);
    return () => window.clearInterval(timer);
  }, [animated]);

  const activeFrame = controlledFrame ?? (animated ? autoFrame : 1);
  const { spec } = resolveExerciseVisualSpec({ id, name, muscleGroup });
  const pf = spec.frames[activeFrame] || spec.frames[1];
  const j = pf.j;
  const shMid = mid(j.shL, j.shR);
  const hipMid = mid(j.hipL, j.hipR);

  const markerId = `arrow_${uid}`;
  const grad3dBody = `body3d_${uid}`;
  const grad3dHead = `head3d_${uid}`;
  const grad3dGlow = `glow3d_${uid}`;

  // Clean theme-adaptive colors
  const primaryStroke = 'var(--fg)';

  const renderSkeletonLines = (
    color: string,
    strokeW: number,
    backOpacity = 0.72
  ) => (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* Far / Left limbs */}
      <g stroke={color} strokeWidth={strokeW} opacity={backOpacity}>
        <line x1={j.hipL[0]} y1={j.hipL[1]} x2={j.knL[0]} y2={j.knL[1]} />
        <line x1={j.knL[0]} y1={j.knL[1]} x2={j.anL[0]} y2={j.anL[1]} />
        <line x1={j.shL[0]} y1={j.shL[1]} x2={j.elL[0]} y2={j.elL[1]} />
        <line x1={j.elL[0]} y1={j.elL[1]} x2={j.wrL[0]} y2={j.wrL[1]} />
      </g>
      {/* Torso */}
      <line x1={shMid[0]} y1={shMid[1]} x2={hipMid[0]} y2={hipMid[1]} stroke={color} strokeWidth={strokeW + 1} />
      {spec.view !== 'side' && (
        <>
          <line x1={j.shL[0]} y1={j.shL[1]} x2={j.shR[0]} y2={j.shR[1]} stroke={color} strokeWidth={strokeW} />
          <line x1={j.hipL[0]} y1={j.hipL[1]} x2={j.hipR[0]} y2={j.hipR[1]} stroke={color} strokeWidth={strokeW} />
        </>
      )}
      {/* Near / Right limbs */}
      <g stroke={color} strokeWidth={strokeW}>
        <line x1={j.hipR[0]} y1={j.hipR[1]} x2={j.knR[0]} y2={j.knR[1]} />
        <line x1={j.knR[0]} y1={j.knR[1]} x2={j.anR[0]} y2={j.anR[1]} />
        <line x1={j.shR[0]} y1={j.shR[1]} x2={j.elR[0]} y2={j.elR[1]} />
        <line x1={j.elR[0]} y1={j.elR[1]} x2={j.wrR[0]} y2={j.wrR[1]} />
      </g>
      {/* Head */}
      <circle cx={j.head[0]} cy={j.head[1]} r="4" fill={color} />
    </g>
  );

  return (
    <div
      className={`relative rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0 overflow-hidden select-none ${className}`}
      title={`${name} — ${muscleGroup}`}
    >
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full p-0.5" aria-hidden="true">
        <defs>
          <marker id={markerId} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
            <polygon points="0,0 5,2.5 0,5" fill={style === 'biomechanics' ? BIOMECH_CYAN : PRIMARY_ORANGE} />
          </marker>
          <linearGradient id={grad3dBody} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="55%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <radialGradient id={grad3dHead} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#475569" />
          </radialGradient>
          <radialGradient id={grad3dGlow} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FB923C" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* ===== STYLE 6: ANATOMICAL MUSCLE MAP (DUAL FRONT + REAR) ===== */}
        {style === 'muscle_map' && renderMuscleMap(spec.primaryMuscles, spec.secondaryMuscles, j)}

        {/* ===== STYLE 5: BIOMECHANICS TECHNICAL BLUEPRINT ===== */}
        {style === 'biomechanics' && (
          <g>
            {/* Grid */}
            <g stroke={BIOMECH_CYAN} strokeWidth="0.35" opacity="0.22">
              {[16, 32, 48].map((x) => (
                <line key={`vx${x}`} x1={x} y1="4" x2={x} y2="60" />
              ))}
              {[16, 32, 48].map((y) => (
                <line key={`hy${y}`} x1="4" y1={y} x2="60" y2={y} />
              ))}
            </g>
            {/* Center-of-gravity plumb line */}
            <line
              x1={hipMid[0]}
              y1="6"
              x2={hipMid[0]}
              y2="59"
              stroke={BIOMECH_CYAN}
              strokeWidth="0.65"
              strokeDasharray="2 2"
              opacity="0.55"
            />
            {renderProps(pf.props, j, pf.loadAt)}
            {renderOrbit(pf.orbit, BIOMECH_CYAN)}
            {renderBreathWave(pf.breathWave)}
            {renderMuscleOverlays(j, spec.primaryMuscles, PRIMARY_ORANGE, 0.42, 1.05)}
            {renderSkeletonLines(primaryStroke, 2.2, 0.58)}
            {/* Joint pivot markers */}
            {[j.shL, j.shR, j.elL, j.elR, j.hipL, j.hipR, j.knL, j.knR, j.anL, j.anR].map((pt, i) => (
              <circle key={i} cx={pt[0]} cy={pt[1]} r="1.7" fill="var(--surface)" stroke={BIOMECH_CYAN} strokeWidth="1" />
            ))}
            {renderArrows(pf.arrows, BIOMECH_CYAN, markerId)}
            {pf.angle && (
              <g>
                <rect x={Math.min(43, Math.max(2, pf.angle.at[0] - 10))} y={Math.max(2, pf.angle.at[1] - 11)} width="20" height="7.5" rx="2" fill="var(--surface)" opacity="0.88" stroke={BIOMECH_CYAN} strokeWidth="0.5" />
                <text
                  x={Math.min(53, Math.max(12, pf.angle.at[0]))}
                  y={Math.max(7.2, pf.angle.at[1] - 5.8)}
                  textAnchor="middle"
                  fontSize="4.6"
                  fontWeight="700"
                  fill={BIOMECH_CYAN}
                >
                  {pf.angle.label}
                </text>
              </g>
            )}
          </g>
        )}

        {/* ===== STYLE 1: STICKMAN ILLUSTRATION ===== */}
        {style === 'stickman' && (
          <g>
            {renderProps(pf.props, j, pf.loadAt)}
            {renderOrbit(pf.orbit, PRIMARY_ORANGE)}
            {renderBreathWave(pf.breathWave)}
            {renderSkeletonLines(primaryStroke, 3, 0.72)}
            {renderMuscleOverlays(j, spec.primaryMuscles, PRIMARY_ORANGE, 0.9, 0.92)}
            {renderArrows(pf.arrows, PRIMARY_ORANGE, markerId)}
          </g>
        )}

        {/* ===== STYLE 2: MUSCULAR HUMAN ILLUSTRATION (FITNESS-COMIC PHYSIQUE) ===== */}
        {style === 'muscle_anatomy' && (
          <MuscularAthleteIllustration
            uid={uid}
            view={spec.view}
            frame={pf}
            primaryMuscles={spec.primaryMuscles}
            secondaryMuscles={spec.secondaryMuscles}
            markerId={markerId}
            renderEquipment={renderProps}
            renderArrows={renderArrows}
            renderBreathWave={renderBreathWave}
            renderOrbit={renderOrbit}
          />
        )}

        {/* ===== STYLE 3: 2D FITNESS VECTOR ===== */}
        {style === 'vector_2d' && (
          <g>
            {/* Soft contact shadow */}
            <ellipse cx="32" cy="59" rx="18" ry="2.2" fill="#000000" opacity="0.16" />
            {renderProps(pf.props, j, pf.loadAt)}
            {renderBreathWave(pf.breathWave)}
            {/* Back limbs (skin tone) */}
            <g stroke="#FDBA74" strokeWidth="4.2" strokeLinecap="round" opacity="0.72">
              <line x1={j.hipL[0]} y1={j.hipL[1]} x2={j.knL[0]} y2={j.knL[1]} />
              <line x1={j.knL[0]} y1={j.knL[1]} x2={j.anL[0]} y2={j.anL[1]} />
              <line x1={j.shL[0]} y1={j.shL[1]} x2={j.elL[0]} y2={j.elL[1]} />
              <line x1={j.elL[0]} y1={j.elL[1]} x2={j.wrL[0]} y2={j.wrL[1]} />
            </g>
            {/* Athletic shorts segment */}
            <line x1={hipMid[0]} y1={hipMid[1]} x2={mid(hipMid, j.knR)[0]} y2={mid(hipMid, j.knR)[1]} stroke="#334155" strokeWidth="6.2" strokeLinecap="round" />
            {/* Athletic tee torso */}
            <line x1={shMid[0]} y1={shMid[1]} x2={hipMid[0]} y2={hipMid[1]} stroke="#F97316" strokeWidth="6.6" strokeLinecap="round" />
            {spec.view !== 'side' && (
              <line x1={j.shL[0]} y1={j.shL[1]} x2={j.shR[0]} y2={j.shR[1]} stroke="#F97316" strokeWidth="5.2" strokeLinecap="round" />
            )}
            {/* Front limbs (skin tone) */}
            <g stroke="#FED7AA" strokeWidth="4.2" strokeLinecap="round">
              <line x1={j.hipR[0]} y1={j.hipR[1]} x2={j.knR[0]} y2={j.knR[1]} />
              <line x1={j.knR[0]} y1={j.knR[1]} x2={j.anR[0]} y2={j.anR[1]} />
              <line x1={j.shR[0]} y1={j.shR[1]} x2={j.elR[0]} y2={j.elR[1]} />
              <line x1={j.elR[0]} y1={j.elR[1]} x2={j.wrR[0]} y2={j.wrR[1]} />
            </g>
            {/* Shoes */}
            <circle cx={j.anL[0]} cy={j.anL[1]} r="2" fill="#0F172A" opacity="0.65" />
            <circle cx={j.anR[0]} cy={j.anR[1]} r="2" fill="#0F172A" />
            {/* Head */}
            <circle cx={j.head[0]} cy={j.head[1]} r="4.3" fill="#FED7AA" stroke="#9A3412" strokeWidth="0.6" />
            {renderArrows(pf.arrows, PRIMARY_ORANGE, markerId)}
          </g>
        )}

        {/* ===== STYLE 4: 3D HUMAN MODEL (VOLUMETRIC SHADED SVG MANNEQUIN) ===== */}
        {style === 'model_3d' && (
          <g>
            {/* Ambient radial floor shadow */}
            <ellipse cx="32" cy="59" rx="19" ry="2.8" fill="#000000" opacity="0.28" />
            {renderProps(pf.props, j, pf.loadAt)}
            {renderBreathWave(pf.breathWave)}
            {/* Back limbs (depth darker) */}
            <g stroke="#475569" strokeWidth="4.6" strokeLinecap="round" opacity="0.8">
              <line x1={j.hipL[0]} y1={j.hipL[1]} x2={j.knL[0]} y2={j.knL[1]} />
              <line x1={j.knL[0]} y1={j.knL[1]} x2={j.anL[0]} y2={j.anL[1]} />
              <line x1={j.shL[0]} y1={j.shL[1]} x2={j.elL[0]} y2={j.elL[1]} />
              <line x1={j.elL[0]} y1={j.elL[1]} x2={j.wrL[0]} y2={j.wrL[1]} />
            </g>
            {/* Volumetric torso cylinder */}
            <line x1={shMid[0]} y1={shMid[1]} x2={hipMid[0]} y2={hipMid[1]} stroke={`url(#${grad3dBody})`} strokeWidth="8.2" strokeLinecap="round" />
            {spec.view !== 'side' && (
              <line x1={j.shL[0]} y1={j.shL[1]} x2={j.shR[0]} y2={j.shR[1]} stroke={`url(#${grad3dBody})`} strokeWidth="5.8" strokeLinecap="round" />
            )}
            {/* Muscle glow on mannequin */}
            {renderMuscleOverlays(j, spec.primaryMuscles, `url(#${grad3dGlow})`, 0.9, 1.5)}
            {/* Front limbs (gradient shaded) */}
            <g stroke={`url(#${grad3dBody})`} strokeWidth="4.8" strokeLinecap="round">
              <line x1={j.hipR[0]} y1={j.hipR[1]} x2={j.knR[0]} y2={j.knR[1]} />
              <line x1={j.knR[0]} y1={j.knR[1]} x2={j.anR[0]} y2={j.anR[1]} />
              <line x1={j.shR[0]} y1={j.shR[1]} x2={j.elR[0]} y2={j.elR[1]} />
              <line x1={j.elR[0]} y1={j.elR[1]} x2={j.wrR[0]} y2={j.wrR[1]} />
            </g>
            {/* Specular joint spheres */}
            {[j.shR, j.elR, j.hipR, j.knR].map((pt, i) => (
              <circle key={i} cx={pt[0]} cy={pt[1]} r="2.2" fill={`url(#${grad3dHead})`} />
            ))}
            {/* Sculpted head sphere with specular dot */}
            <circle cx={j.head[0]} cy={j.head[1]} r="4.6" fill={`url(#${grad3dHead})`} />
            <circle cx={j.head[0] - 1.4} cy={j.head[1] - 1.6} r="1.2" fill="#FFFFFF" opacity="0.65" />
            {renderArrows(pf.arrows, PRIMARY_ORANGE, markerId)}
          </g>
        )}

        {/* ===== STYLE 7: HYBRID VISUALISATION (VECTOR + MUSCLE GLOW + MOTION CUE) ===== */}
        {style === 'hybrid' && (
          <g>
            <ellipse cx="32" cy="59" rx="16" ry="1.9" fill="#000000" opacity="0.14" />
            {renderProps(pf.props, j, pf.loadAt)}
            {renderOrbit(pf.orbit, PRIMARY_ORANGE)}
            {renderBreathWave(pf.breathWave)}
            {renderSkeletonLines(primaryStroke, 4.1, 0.42)}
            {renderMuscleOverlays(j, spec.secondaryMuscles, SECONDARY_AMBER, 0.48, 1.05)}
            {renderMuscleOverlays(j, spec.primaryMuscles, PRIMARY_ORANGE, 0.88, 1.25)}
            {renderArrows(pf.arrows, PRIMARY_ORANGE, markerId)}
          </g>
        )}
      </svg>

      {showFrameLabel && (
        <span className="absolute bottom-1 right-1.5 text-[9px] font-semibold tracking-wide text-[var(--muted)] bg-[var(--surface)]/85 px-1.5 py-0.5 rounded">
          {activeFrame === 0 ? 'Start' : activeFrame === 1 ? 'Mid' : 'End'}
        </span>
      )}
    </div>
  );
};
