import {
  frontPose,
  make3Frame,
  sidePose,
  type ExerciseVisualSpec,
} from './visualTypes';

/**
 * Dedicated 3-frame movement-accurate visual specs for all 91:
 * - Base 35 strength/core exercises
 * - Restored Kettlebell Swings & Ab Wheel Rollouts
 * - Expanded Strength & Resistance additions (20)
 * - Calisthenics & Bodyweight Progressions (18)
 * - Cardio & Endurance (11)
 * - Plyometrics & Explosive Training (5)
 */
export const VISUAL_SPECS_STRENGTH: Record<string, ExerciseVisualSpec> = {
  // ===== CHEST =====
  ex_bench_press: make3Frame(
    'ex_bench_press',
    'side',
    ['chest'],
    ['triceps', 'front_delts'],
    {
      j: sidePose({ head: [15, 36], sh: [22, 39], el: [26, 29], wr: [22, 18], hip: [38, 40], kn: [48, 41], an: [50, 52] }),
      loadAt: [22, 18],
      arrows: [{ from: [22, 19], to: [22, 32] }],
    },
    {
      j: sidePose({ head: [15, 36], sh: [22, 39], el: [29, 44], wr: [23, 33], hip: [38, 40], kn: [48, 41], an: [50, 52] }),
      loadAt: [23, 33],
      angle: { at: [29, 44], label: '45°' },
    },
    { props: ['bench_flat', 'barbell_hands'] }
  ),

  ex_incline_db_press: make3Frame(
    'ex_incline_db_press',
    'side',
    ['chest', 'front_delts'],
    ['triceps'],
    {
      j: sidePose({ head: [16, 22], sh: [22, 29], el: [26, 20], wr: [26, 11], hip: [34, 41], kn: [46, 43], an: [49, 54] }),
      arrows: [{ from: [26, 28], to: [26, 12] }],
    },
    {
      j: sidePose({ head: [16, 22], sh: [22, 29], el: [30, 35], wr: [28, 25], hip: [34, 41], kn: [46, 43], an: [49, 54] }),
      angle: { at: [28, 35], label: '35°' },
    },
    { props: ['bench_incline', 'dumbbells'] }
  ),

  ex_incline_bb_press: make3Frame(
    'ex_incline_bb_press',
    'side',
    ['chest', 'front_delts'],
    ['triceps'],
    {
      j: sidePose({ head: [16, 22], sh: [22, 29], el: [25, 19], wr: [24, 10], hip: [34, 41], kn: [46, 43], an: [49, 54] }),
      loadAt: [24, 10],
      arrows: [{ from: [24, 11], to: [24, 24] }],
    },
    {
      j: sidePose({ head: [16, 22], sh: [22, 29], el: [29, 34], wr: [27, 24], hip: [34, 41], kn: [46, 43], an: [49, 54] }),
      loadAt: [27, 24],
      angle: { at: [29, 34], label: '40°' },
    },
    { props: ['bench_incline', 'barbell_hands'] }
  ),

  ex_decline_bench_press: make3Frame(
    'ex_decline_bench_press',
    'side',
    ['chest'],
    ['triceps', 'front_delts'],
    {
      j: sidePose({ head: [15, 45], sh: [22, 42], el: [27, 31], wr: [25, 19], hip: [37, 36], kn: [48, 33], an: [51, 44] }),
      loadAt: [25, 19],
      arrows: [{ from: [25, 20], to: [25, 35] }],
    },
    {
      j: sidePose({ head: [15, 45], sh: [22, 42], el: [30, 44], wr: [27, 34], hip: [37, 36], kn: [48, 33], an: [51, 44] }),
      loadAt: [27, 34],
      angle: { at: [30, 44], label: '-15°' },
    },
    { props: ['bench_decline', 'barbell_hands'] }
  ),

  ex_machine_chest_press: make3Frame(
    'ex_machine_chest_press',
    'side',
    ['chest'],
    ['triceps', 'front_delts'],
    {
      j: sidePose({ head: [22, 16], sh: [22, 24], el: [24, 30], wr: [31, 29], hip: [23, 39], kn: [35, 39], an: [35, 52] }),
      arrows: [{ from: [32, 28], to: [46, 28] }],
    },
    {
      j: sidePose({ head: [22, 16], sh: [22, 24], el: [34, 27], wr: [45, 26], hip: [23, 39], kn: [35, 39], an: [35, 52] }),
      angle: { at: [34, 27], label: 'Press' },
    },
    { props: ['floor', 'chest_press_machine'] }
  ),

  ex_band_chest_press: make3Frame(
    'ex_band_chest_press',
    'side',
    ['chest'],
    ['front_delts', 'triceps', 'abs'],
    {
      j: sidePose({ head: [28, 14], sh: [28, 22], el: [22, 28], wr: [31, 27], hip: [27, 38], kn: [33, 49], an: [35, 58], knOff: [-6, 10], anOff: [-11, 10] }),
      arrows: [{ from: [33, 26], to: [48, 26] }],
    },
    {
      j: sidePose({ head: [28, 14], sh: [28, 22], el: [37, 25], wr: [47, 25], hip: [27, 38], kn: [33, 49], an: [35, 58], knOff: [-6, 10], anOff: [-11, 10] }),
      angle: { at: [37, 25], label: 'Band' },
    },
    { props: ['floor', 'band_horizontal'] }
  ),

  ex_pushups: make3Frame(
    'ex_pushups',
    'side',
    ['chest'],
    ['triceps', 'front_delts', 'abs'],
    {
      j: sidePose({ head: [47, 28], sh: [42, 31], el: [42, 41], wr: [42, 50], hip: [26, 36], kn: [17, 43], an: [9, 50] }),
      arrows: [{ from: [37, 31], to: [37, 44] }],
    },
    {
      j: sidePose({ head: [47, 39], sh: [42, 42], el: [34, 41], wr: [42, 50], hip: [26, 44], kn: [17, 47], an: [9, 50] }),
      angle: { at: [34, 41], label: '90°' },
    },
    { props: ['mat'] }
  ),

  ex_incline_pushup: make3Frame(
    'ex_incline_pushup',
    'side',
    ['chest'],
    ['triceps', 'front_delts', 'abs'],
    {
      j: sidePose({ head: [46, 17], sh: [41, 21], el: [42, 30], wr: [43, 38], hip: [26, 32], kn: [17, 41], an: [9, 50] }),
      arrows: [{ from: [39, 22], to: [43, 32] }],
    },
    {
      j: sidePose({ head: [48, 25], sh: [44, 29], el: [36, 31], wr: [43, 38], hip: [27, 36], kn: [18, 43], an: [9, 50] }),
      angle: { at: [36, 31], label: 'Easy' },
    },
    { props: ['floor', 'box_right'] }
  ),

  ex_wide_pushup: make3Frame(
    'ex_wide_pushup',
    'front',
    ['chest'],
    ['front_delts', 'triceps'],
    {
      j: frontPose({ hy: 22, sx: 8, sy: 26, elx: 16, ely: 36, wrx: 20, wry: 46, hipx: 6, hipy: 38, knx: 7, kny: 47, anx: 6, any: 51 }),
      arrows: [{ from: [32, 26], to: [32, 39] }],
    },
    {
      j: frontPose({ hy: 33, sx: 8, sy: 37, elx: 22, ely: 37, wrx: 20, wry: 46, hipx: 6, hipy: 43, knx: 7, kny: 48, anx: 6, any: 51 }),
      angle: { at: [52, 37], label: 'Wide' },
    },
    { props: ['mat'] }
  ),

  ex_diamond_pushup: make3Frame(
    'ex_diamond_pushup',
    'front',
    ['triceps', 'chest'],
    ['front_delts', 'abs'],
    {
      j: frontPose({ hy: 21, sx: 8, sy: 25, elx: 8, ely: 36, wrx: 2.5, wry: 46, hipx: 6, hipy: 38, knx: 7, kny: 47, anx: 6, any: 51 }),
      arrows: [{ from: [32, 25], to: [32, 38] }],
    },
    {
      j: frontPose({ hy: 32, sx: 8, sy: 36, elx: 13, ely: 35, wrx: 2.5, wry: 46, hipx: 6, hipy: 43, knx: 7, kny: 48, anx: 6, any: 51 }),
      angle: { at: [32, 46], label: '◇' },
    },
    { props: ['mat'] }
  ),

  ex_decline_pushup: make3Frame(
    'ex_decline_pushup',
    'side',
    ['chest', 'front_delts'],
    ['triceps', 'abs'],
    {
      j: sidePose({ head: [47, 30], sh: [42, 33], el: [42, 42], wr: [42, 50], hip: [25, 31], kn: [17, 33], an: [11, 35] }),
      arrows: [{ from: [39, 34], to: [39, 46] }],
    },
    {
      j: sidePose({ head: [47, 41], sh: [42, 43], el: [34, 42], wr: [42, 50], hip: [25, 38], kn: [17, 36], an: [11, 35] }),
      angle: { at: [11, 35], label: 'Elev' },
    },
    { props: ['floor', 'box_left'] }
  ),

  ex_archer_pushup: make3Frame(
    'ex_archer_pushup',
    'front',
    ['chest', 'triceps'],
    ['front_delts', 'abs'],
    {
      j: frontPose({ hy: 22, sx: 8, sy: 26, elx: 15, ely: 36, wrx: 22, wry: 46, hipx: 6, hipy: 38, knx: 7, kny: 47, anx: 6, any: 51 }),
      arrows: [{ from: [32, 26], to: [19, 37] }],
    },
    {
      j: {
        ...frontPose({ hx: 20, hy: 31, sx: 8, sy: 35, elx: 15, ely: 36, wrx: 22, wry: 46, hipx: 6, hipy: 42, knx: 7, kny: 48, anx: 6, any: 51 }),
        shL: [14, 36], shR: [27, 34], elL: [8, 37], wrL: [10, 46], elR: [40, 40], wrR: [54, 46],
      },
      angle: { at: [14, 36], label: '1-Arm' },
    },
    { props: ['mat'] }
  ),

  ex_plyo_pushup: make3Frame(
    'ex_plyo_pushup',
    'side',
    ['chest', 'triceps'],
    ['front_delts', 'abs'],
    {
      j: sidePose({ head: [47, 39], sh: [42, 42], el: [34, 41], wr: [42, 50], hip: [26, 44], kn: [17, 47], an: [9, 50] }),
      arrows: [{ from: [42, 40], to: [42, 22] }],
    },
    {
      j: sidePose({ head: [48, 22], sh: [43, 25], el: [41, 34], wr: [43, 41], hip: [26, 33], kn: [17, 42], an: [9, 50] }),
      angle: { at: [42, 44], label: 'Explode' },
    },
    { props: ['mat'] }
  ),

  ex_dips: make3Frame(
    'ex_dips',
    'side',
    ['chest', 'triceps'],
    ['front_delts'],
    {
      j: sidePose({ head: [34, 15], sh: [32, 23], el: [31, 31], wr: [31, 37], hip: [30, 38], kn: [29, 47], an: [24, 51] }),
      arrows: [{ from: [32, 22], to: [32, 34] }],
    },
    {
      j: sidePose({ head: [38, 24], sh: [36, 31], el: [26, 31], wr: [31, 37], hip: [30, 42], kn: [29, 50], an: [24, 54] }),
      angle: { at: [26, 31], label: '90°' },
    },
    { props: ['floor', 'dip_bars'] }
  ),

  ex_cable_fly: make3Frame(
    'ex_cable_fly',
    'front',
    ['chest'],
    ['front_delts', 'biceps'],
    {
      j: frontPose({ hy: 14, sx: 7, sy: 22, elx: 17, ely: 23, wrx: 24, wry: 25, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [9, 25], to: [29, 31], curved: [17, 32] }, { from: [55, 25], to: [35, 31], curved: [47, 32] }],
    },
    {
      j: frontPose({ hy: 14, sx: 7, sy: 22, elx: 10, ely: 29, wrx: 2, wry: 31, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [32, 31], label: 'Arc' },
    },
    { props: ['floor', 'cable_high_left', 'cable_high_right'] }
  ),

  // ===== BACK =====
  ex_pullups: make3Frame(
    'ex_pullups',
    'front',
    ['lats', 'upper_back'],
    ['biceps', 'forearms'],
    {
      j: frontPose({ hy: 22, sx: 7, sy: 29, elx: 10, ely: 19, wrx: 11, wry: 9, hipx: 4.5, hipy: 44, knx: 5, kny: 52, anx: 5, any: 59 }),
      arrows: [{ from: [32, 24], to: [32, 11] }],
    },
    {
      j: frontPose({ hy: 9, sx: 7.5, sy: 17, elx: 14, ely: 22, wrx: 11, wry: 9, hipx: 4.5, hipy: 32, knx: 5, kny: 42, anx: 5, any: 50 }),
      angle: { at: [32, 9], label: 'Over' },
    },
    { props: ['pullup_bar'] }
  ),

  ex_chin_up: make3Frame(
    'ex_chin_up',
    'front',
    ['lats', 'biceps'],
    ['upper_back', 'forearms'],
    {
      j: frontPose({ hy: 22, sx: 7, sy: 29, elx: 7, ely: 19, wrx: 6, wry: 9, hipx: 4.5, hipy: 44, knx: 5, kny: 52, anx: 5, any: 59 }),
      arrows: [{ from: [32, 24], to: [32, 11] }],
    },
    {
      j: frontPose({ hy: 9, sx: 7.5, sy: 17, elx: 9, ely: 25, wrx: 6, wry: 9, hipx: 4.5, hipy: 32, knx: 5, kny: 42, anx: 5, any: 50 }),
      angle: { at: [32, 9], label: 'Under' },
    },
    { props: ['pullup_bar'] }
  ),

  ex_scapular_pullup: make3Frame(
    'ex_scapular_pullup',
    'front',
    ['lats', 'upper_back'],
    ['forearms'],
    {
      j: frontPose({ hy: 24, sx: 7, sy: 28, elx: 9, ely: 18, wrx: 10, wry: 9, hipx: 4.5, hipy: 44, knx: 5, kny: 52, anx: 5, any: 59 }),
      arrows: [{ from: [32, 29], to: [32, 22] }],
    },
    {
      j: frontPose({ hy: 20, sx: 7, sy: 29, elx: 9.5, ely: 19, wrx: 10, wry: 9, hipx: 4.5, hipy: 41, knx: 5, kny: 49, anx: 5, any: 57 }),
      angle: { at: [25, 29], label: 'Depress' },
    },
    { props: ['pullup_bar'] }
  ),

  ex_inverted_row: make3Frame(
    'ex_inverted_row',
    'side',
    ['upper_back', 'lats'],
    ['biceps', 'rear_delts', 'abs'],
    {
      j: sidePose({ head: [17, 36], sh: [23, 39], el: [24, 30], wr: [24, 21], hip: [36, 44], kn: [45, 48], an: [52, 52] }),
      arrows: [{ from: [23, 39], to: [23, 25] }],
    },
    {
      j: sidePose({ head: [18, 22], sh: [23, 26], el: [18, 30], wr: [24, 21], hip: [37, 34], kn: [45, 43], an: [52, 52] }),
      angle: { at: [24, 21], label: 'Pull' },
    },
    { props: ['floor', 'dip_bars'] }
  ),

  ex_barbell_row: make3Frame(
    'ex_barbell_row',
    'side',
    ['lats', 'upper_back'],
    ['biceps', 'lower_back', 'rear_delts'],
    {
      j: sidePose({ head: [43, 21], sh: [38, 25], el: [38, 35], wr: [38, 43], hip: [25, 32], kn: [30, 44], an: [30, 56] }),
      loadAt: [38, 43],
      arrows: [{ from: [38, 43], to: [32, 31] }],
    },
    {
      j: sidePose({ head: [43, 21], sh: [38, 25], el: [28, 25], wr: [32, 32], hip: [25, 32], kn: [30, 44], an: [30, 56] }),
      loadAt: [32, 32],
      angle: { at: [25, 32], label: '45°' },
    },
    { props: ['floor', 'barbell_hands'] }
  ),

  ex_db_row: make3Frame(
    'ex_db_row',
    'side',
    ['lats', 'upper_back'],
    ['biceps', 'rear_delts'],
    {
      j: sidePose({ head: [45, 24], sh: [39, 27], el: [41, 35], wr: [41, 41], elOff: [-5, 11], wrOff: [-5, 19], hip: [22, 31], kn: [24, 41], an: [14, 48] }),
      arrows: [{ from: [36, 46], to: [29, 32] }],
    },
    {
      j: sidePose({ head: [45, 24], sh: [39, 27], el: [41, 35], wr: [41, 41], elOff: [-14, 2], wrOff: [-11, 8], hip: [22, 31], kn: [24, 41], an: [14, 48] }),
      angle: { at: [29, 29], label: 'Row' },
    },
    { props: ['bench_flat', 'dumbbells'] }
  ),

  ex_lat_pulldown: make3Frame(
    'ex_lat_pulldown',
    'front',
    ['lats'],
    ['biceps', 'upper_back'],
    {
      j: frontPose({ hy: 22, sx: 7, sy: 29, elx: 11, ely: 20, wrx: 14, wry: 11, hipx: 4.5, hipy: 45, knx: 8, kny: 49, anx: 8, any: 56 }),
      arrows: [{ from: [18, 13], to: [23, 27] }, { from: [46, 13], to: [41, 27] }],
    },
    {
      j: frontPose({ hy: 22, sx: 7, sy: 29, elx: 11, ely: 36, wrx: 11, wry: 26, hipx: 4.5, hipy: 45, knx: 8, kny: 49, anx: 8, any: 56 }),
      angle: { at: [44, 32], label: 'Pulldown' },
    },
    { props: ['floor', 'pullup_bar'] }
  ),

  ex_seated_cable_row: make3Frame(
    'ex_seated_cable_row',
    'side',
    ['lats', 'upper_back'],
    ['biceps', 'rear_delts'],
    {
      j: sidePose({ head: [22, 19], sh: [23, 27], el: [34, 29], wr: [45, 29], hip: [22, 43], kn: [35, 43], an: [46, 44] }),
      arrows: [{ from: [44, 29], to: [27, 31] }],
    },
    {
      j: sidePose({ head: [20, 19], sh: [21, 27], el: [15, 34], wr: [26, 35], hip: [22, 43], kn: [35, 43], an: [46, 44] }),
      angle: { at: [22, 43], label: '90°' },
    },
    { props: ['bench_flat', 'cable_low_right'] }
  ),

  ex_band_row: make3Frame(
    'ex_band_row',
    'side',
    ['lats', 'upper_back'],
    ['biceps', 'rear_delts'],
    {
      j: sidePose({ head: [20, 22], sh: [21, 30], el: [33, 33], wr: [44, 36], hip: [20, 47], kn: [35, 47], an: [50, 48] }),
      arrows: [{ from: [42, 34], to: [25, 36] }],
    },
    {
      j: sidePose({ head: [19, 22], sh: [20, 30], el: [13, 37], wr: [24, 38], hip: [20, 47], kn: [35, 47], an: [50, 48] }),
      angle: { at: [20, 47], label: 'Squeeze' },
    },
    { props: ['mat', 'band_feet'] }
  ),

  ex_db_pullover: make3Frame(
    'ex_db_pullover',
    'side',
    ['lats', 'chest'],
    ['triceps', 'abs'],
    {
      j: sidePose({ head: [15, 36], sh: [22, 39], el: [24, 28], wr: [25, 19], hip: [38, 40], kn: [48, 41], an: [50, 52] }),
      arrows: [{ from: [25, 19], to: [9, 31], curved: [14, 17] }],
    },
    {
      j: sidePose({ head: [15, 36], sh: [22, 39], el: [15, 33], wr: [9, 29], hip: [38, 40], kn: [48, 41], an: [50, 52] }),
      angle: { at: [22, 39], label: 'Arc' },
    },
    { props: ['bench_flat', 'dumbbells'] }
  ),

  ex_barbell_shrug: make3Frame(
    'ex_barbell_shrug',
    'front',
    ['upper_back', 'neck'],
    ['forearms'],
    {
      j: frontPose({ hy: 13, sx: 7.5, sy: 22, elx: 8.5, ely: 32, wrx: 8.5, wry: 42, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      loadAt: [32, 42],
      arrows: [{ from: [24, 22], to: [24, 16] }, { from: [40, 22], to: [40, 16] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7.5, sy: 17.5, elx: 8.5, ely: 28, wrx: 8.5, wry: 38, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      loadAt: [32, 38],
      angle: { at: [32, 18], label: 'Lift' },
    },
    { props: ['floor', 'barbell_hands'] }
  ),

  ex_front_lever_tuck: make3Frame(
    'ex_front_lever_tuck',
    'side',
    ['lats', 'abs'],
    ['upper_back', 'rear_delts'],
    {
      j: sidePose({ head: [32, 27], sh: [32, 29], el: [32, 19], wr: [32, 10], hip: [32, 42], kn: [38, 38], an: [36, 46] }),
      arrows: [{ from: [32, 42], to: [19, 28], curved: [24, 41] }],
    },
    {
      j: sidePose({ head: [43, 28], sh: [36, 28], el: [34, 19], wr: [32, 10], hip: [21, 28], kn: [25, 22], an: [19, 22] }),
      angle: { at: [29, 28], label: 'Hold' },
    },
    { props: ['pullup_bar'] }
  ),

  ex_back_lever_tuck: make3Frame(
    'ex_back_lever_tuck',
    'side',
    ['upper_back', 'biceps'],
    ['front_delts', 'abs'],
    {
      j: sidePose({ head: [30, 30], sh: [32, 28], el: [32, 19], wr: [32, 10], hip: [30, 41], kn: [24, 37], an: [24, 44] }),
      arrows: [{ from: [30, 41], to: [43, 28], curved: [38, 41] }],
    },
    {
      j: sidePose({ head: [21, 28], sh: [27, 28], el: [30, 19], wr: [32, 10], hip: [42, 28], kn: [39, 34], an: [45, 34] }),
      angle: { at: [34, 28], label: 'Tuck' },
    },
    { props: ['pullup_bar'] }
  ),

  // ===== SHOULDERS =====
  ex_ohp: make3Frame(
    'ex_ohp',
    'front',
    ['front_delts', 'side_delts'],
    ['triceps', 'upper_back', 'abs'],
    {
      j: frontPose({ hy: 15, sx: 7, sy: 22, elx: 11, ely: 28, wrx: 11, wry: 19, hipx: 4.5, hipy: 39, knx: 5, kny: 49, anx: 5, any: 58 }),
      loadAt: [32, 19],
      arrows: [{ from: [32, 18], to: [32, 6] }],
    },
    {
      j: frontPose({ hy: 15, sx: 7, sy: 22, elx: 11, ely: 14, wrx: 11, wry: 6, hipx: 4.5, hipy: 39, knx: 5, kny: 49, anx: 5, any: 58 }),
      loadAt: [32, 6],
      angle: { at: [32, 10], label: 'Press' },
    },
    { props: ['floor', 'barbell_hands'] }
  ),

  ex_db_shoulder_press: make3Frame(
    'ex_db_shoulder_press',
    'front',
    ['front_delts', 'side_delts'],
    ['triceps'],
    {
      j: frontPose({ hy: 15, sx: 7, sy: 22, elx: 14, ely: 24, wrx: 14, wry: 16, hipx: 4.5, hipy: 39, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [18, 15], to: [22, 6] }, { from: [46, 15], to: [42, 6] }],
    },
    {
      j: frontPose({ hy: 15, sx: 7, sy: 22, elx: 10, ely: 13, wrx: 8, wry: 6, hipx: 4.5, hipy: 39, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [32, 6], label: 'DB' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_lateral_raise: make3Frame(
    'ex_lateral_raise',
    'front',
    ['side_delts'],
    ['upper_back', 'front_delts'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 9, ely: 31, wrx: 10, wry: 41, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [21, 39], to: [10, 22], curved: [13, 34] }, { from: [43, 39], to: [54, 22], curved: [51, 34] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 16, ely: 22, wrx: 24, wry: 21, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [40, 21], label: '90°' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_rear_delt_fly: make3Frame(
    'ex_rear_delt_fly',
    'side',
    ['rear_delts'],
    ['upper_back', 'side_delts'],
    {
      j: sidePose({ head: [43, 21], sh: [38, 25], el: [39, 34], wr: [39, 43], hip: [24, 31], kn: [29, 44], an: [29, 56] }),
      arrows: [{ from: [39, 42], to: [49, 25], curved: [47, 36] }],
    },
    {
      j: sidePose({ head: [43, 21], sh: [38, 25], el: [47, 25], wr: [54, 23], hip: [24, 31], kn: [29, 44], an: [29, 56] }),
      angle: { at: [38, 25], label: 'Rear' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_band_pull_apart: make3Frame(
    'ex_band_pull_apart',
    'front',
    ['rear_delts', 'upper_back'],
    ['side_delts'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 5, ely: 23, wrx: 4, wry: 23, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [26, 23], to: [12, 23] }, { from: [38, 23], to: [52, 23] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 16, ely: 22, wrx: 24, wry: 22, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [32, 22], label: 'Pull' },
    },
    { props: ['floor', 'band_horizontal'] }
  ),

  ex_face_pull: make3Frame(
    'ex_face_pull',
    'side',
    ['rear_delts', 'upper_back'],
    ['biceps', 'side_delts'],
    {
      j: sidePose({ head: [26, 13], sh: [26, 21], el: [37, 20], wr: [47, 17], hip: [26, 38], kn: [26, 49], an: [26, 58] }),
      arrows: [{ from: [46, 17], to: [29, 13] }],
    },
    {
      j: sidePose({ head: [26, 13], sh: [26, 21], el: [23, 18], wr: [27, 12], hip: [26, 38], kn: [26, 49], an: [26, 58] }),
      angle: { at: [23, 18], label: 'Face' },
    },
    { props: ['floor', 'cable_high_right'] }
  ),

  ex_pike_pushups: make3Frame(
    'ex_pike_pushups',
    'side',
    ['front_delts', 'side_delts'],
    ['triceps', 'upper_back'],
    {
      j: sidePose({ head: [41, 35], sh: [38, 35], el: [43, 42], wr: [47, 50], hip: [29, 22], kn: [21, 36], an: [13, 50] }),
      arrows: [{ from: [40, 35], to: [44, 46] }],
    },
    {
      j: sidePose({ head: [48, 45], sh: [42, 42], el: [36, 41], wr: [46, 50], hip: [29, 24], kn: [21, 37], an: [13, 50] }),
      angle: { at: [29, 23], label: 'Pike' },
    },
    { props: ['mat'] }
  ),

  ex_wall_handstand: make3Frame(
    'ex_wall_handstand',
    'side',
    ['front_delts', 'side_delts'],
    ['triceps', 'abs', 'upper_back'],
    {
      j: sidePose({ head: [40, 44], sh: [38, 40], el: [40, 47], wr: [42, 54], hip: [39, 27], kn: [43, 18], an: [46, 10] }),
      arrows: [{ from: [39, 27], to: [44, 15] }],
    },
    {
      j: sidePose({ head: [43, 42], sh: [42, 40], el: [42, 48], wr: [42, 56], hip: [44, 27], kn: [45, 17], an: [46, 8] }),
      angle: { at: [42, 40], label: '180°' },
    },
    { props: ['floor', 'wall_right'] }
  ),

  ex_hspu_prog: make3Frame(
    'ex_hspu_prog',
    'side',
    ['front_delts', 'triceps'],
    ['upper_back', 'abs'],
    {
      j: sidePose({ head: [43, 42], sh: [42, 40], el: [42, 48], wr: [42, 56], hip: [44, 27], kn: [45, 17], an: [46, 8] }),
      arrows: [{ from: [42, 40], to: [42, 51] }],
    },
    {
      j: sidePose({ head: [40, 50], sh: [42, 48], el: [35, 50], wr: [42, 56], hip: [44, 34], kn: [45, 23], an: [46, 12] }),
      angle: { at: [35, 50], label: 'HSPU' },
    },
    { props: ['floor', 'wall_right'] }
  ),

  ex_planche_lean: make3Frame(
    'ex_planche_lean',
    'side',
    ['front_delts', 'chest'],
    ['abs', 'triceps', 'forearms'],
    {
      j: sidePose({ head: [46, 30], sh: [40, 34], el: [38, 42], wr: [36, 50], hip: [24, 37], kn: [16, 43], an: [9, 50] }),
      arrows: [{ from: [40, 33], to: [49, 34] }],
    },
    {
      j: sidePose({ head: [53, 32], sh: [47, 35], el: [41, 42], wr: [36, 50], hip: [30, 37], kn: [21, 43], an: [12, 50] }),
      angle: { at: [36, 50], label: 'Lean' },
    },
    { props: ['mat'] }
  ),

  // ===== LEGS & GLUTES =====
  ex_back_squat: make3Frame(
    'ex_back_squat',
    'side',
    ['quads', 'glutes'],
    ['hamstrings', 'lower_back', 'abs'],
    {
      j: sidePose({ head: [32, 13], sh: [31, 21], el: [26, 26], wr: [29, 20], hip: [31, 36], kn: [32, 47], an: [32, 58] }),
      loadAt: [29, 20],
      arrows: [{ from: [31, 35], to: [22, 46] }],
    },
    {
      j: sidePose({ head: [37, 25], sh: [33, 31], el: [28, 36], wr: [31, 29], hip: [22, 44], kn: [38, 45], an: [32, 58] }),
      loadAt: [31, 29],
      angle: { at: [22, 44], label: '90°' },
    },
    { props: ['floor', 'barbell_shoulders'] }
  ),

  ex_bodyweight_squat: make3Frame(
    'ex_bodyweight_squat',
    'side',
    ['quads', 'glutes'],
    ['hamstrings', 'abs'],
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [37, 24], wr: [42, 24], hip: [31, 36], kn: [32, 47], an: [32, 58] }),
      arrows: [{ from: [31, 35], to: [22, 46] }],
    },
    {
      j: sidePose({ head: [36, 25], sh: [33, 31], el: [41, 30], wr: [49, 29], hip: [22, 44], kn: [38, 45], an: [32, 58] }),
      angle: { at: [38, 45], label: '90°' },
    },
    { props: ['floor'] }
  ),

  ex_goblet_squat: make3Frame(
    'ex_goblet_squat',
    'front',
    ['quads', 'glutes'],
    ['abs', 'upper_back'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 6, ely: 29, wrx: 2, wry: 25, hipx: 4.5, hipy: 36, knx: 6, kny: 47, anx: 7, any: 58 }),
      arrows: [{ from: [32, 35], to: [32, 47] }],
    },
    {
      j: frontPose({ hy: 26, sx: 7, sy: 33, elx: 6, ely: 41, wrx: 2, wry: 36, hipx: 5, hipy: 47, knx: 11, kny: 46, anx: 8, any: 58 }),
      angle: { at: [32, 47], label: 'Deep' },
    },
    { props: ['floor', 'kettlebell'] }
  ),

  ex_pistol_squat: make3Frame(
    'ex_pistol_squat',
    'side',
    ['quads', 'glutes'],
    ['calves', 'abs', 'hip_flexors'],
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [40, 22], wr: [48, 22], hip: [31, 36], kn: [32, 47], an: [32, 58], knOff: [10, -7], anOff: [20, -10] }),
      arrows: [{ from: [31, 35], to: [25, 48] }],
    },
    {
      j: sidePose({ head: [34, 27], sh: [31, 33], el: [40, 32], wr: [48, 32], hip: [23, 47], kn: [34, 46], an: [32, 58], knOff: [15, -1], anOff: [26, -12] }),
      angle: { at: [23, 47], label: '1-Leg' },
    },
    { props: ['floor'] }
  ),

  ex_rdl: make3Frame(
    'ex_rdl',
    'side',
    ['hamstrings', 'glutes'],
    ['lower_back', 'forearms'],
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [33, 30], wr: [34, 40], hip: [31, 36], kn: [32, 47], an: [32, 58] }),
      loadAt: [34, 40],
      arrows: [{ from: [31, 36], to: [19, 36] }],
    },
    {
      j: sidePose({ head: [47, 25], sh: [41, 27], el: [38, 37], wr: [37, 46], hip: [21, 34], kn: [28, 46], an: [31, 58] }),
      loadAt: [37, 46],
      angle: { at: [21, 34], label: 'Hinge' },
    },
    { props: ['floor', 'barbell_hands'] }
  ),

  ex_sumo_deadlift: make3Frame(
    'ex_sumo_deadlift',
    'front',
    ['glutes', 'hamstrings'],
    ['quads', 'lower_back', 'forearms'],
    {
      j: frontPose({ hy: 22, sx: 7, sy: 29, elx: 5, ely: 39, wrx: 4, wry: 47, hipx: 6, hipy: 42, knx: 11, kny: 49, anx: 14, any: 58 }),
      loadAt: [32, 47],
      arrows: [{ from: [32, 44], to: [32, 31] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 5, ely: 31, wrx: 4, wry: 40, hipx: 6, hipy: 36, knx: 10, kny: 48, anx: 14, any: 58 }),
      loadAt: [32, 40],
      angle: { at: [18, 58], label: 'Wide' },
    },
    { props: ['floor', 'barbell_hands'] }
  ),

  ex_barbell_hip_thrust: make3Frame(
    'ex_barbell_hip_thrust',
    'side',
    ['glutes'],
    ['hamstrings', 'abs'],
    {
      j: sidePose({ head: [14, 30], sh: [20, 35], el: [26, 39], wr: [33, 45], hip: [33, 48], kn: [44, 39], an: [49, 53] }),
      loadAt: [33, 45],
      arrows: [{ from: [33, 46], to: [33, 33] }],
    },
    {
      j: sidePose({ head: [14, 30], sh: [20, 35], el: [26, 37], wr: [33, 36], hip: [34, 37], kn: [46, 37], an: [49, 53] }),
      loadAt: [33, 36],
      angle: { at: [34, 37], label: '180°' },
    },
    { props: ['bench_flat', 'barbell_hips'] }
  ),

  ex_bulgarian_split_squat: make3Frame(
    'ex_bulgarian_split_squat',
    'side',
    ['quads', 'glutes'],
    ['hamstrings', 'hip_flexors'],
    {
      j: sidePose({ head: [35, 13], sh: [34, 21], el: [34, 31], wr: [34, 39], hip: [33, 36], kn: [38, 46], an: [39, 57], knOff: [-11, 5], anOff: [-24, -18] }),
      arrows: [{ from: [33, 35], to: [33, 46] }],
    },
    {
      j: sidePose({ head: [36, 20], sh: [34, 27], el: [34, 37], wr: [34, 44], hip: [31, 43], kn: [42, 43], an: [40, 57], knOff: [-15, 7], anOff: [-26, -4] }),
      angle: { at: [42, 43], label: '90°' },
    },
    { props: ['floor', 'box_left', 'dumbbells'] }
  ),

  ex_walking_lunges: make3Frame(
    'ex_walking_lunges',
    'side',
    ['quads', 'glutes'],
    ['hamstrings', 'calves', 'abs'],
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [31, 31], wr: [31, 40], hip: [31, 36], kn: [35, 47], an: [37, 57], knOff: [-6, 0], anOff: [-12, 0] }),
      arrows: [{ from: [37, 52], to: [48, 52] }],
    },
    {
      j: sidePose({ head: [31, 20], sh: [31, 27], el: [31, 37], wr: [31, 45], hip: [31, 42], kn: [44, 42], an: [44, 57], knOff: [-17, 13], anOff: [-28, 12] }),
      angle: { at: [44, 42], label: '90°' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_step_ups: make3Frame(
    'ex_step_ups',
    'side',
    ['quads', 'glutes'],
    ['calves', 'hamstrings'],
    {
      j: sidePose({ head: [26, 15], sh: [26, 23], el: [26, 32], wr: [26, 40], hip: [26, 38], kn: [36, 37], an: [39, 44], knOff: [-12, 10], anOff: [-16, 14] }),
      arrows: [{ from: [26, 37], to: [39, 25] }],
    },
    {
      j: sidePose({ head: [39, 10], sh: [39, 18], el: [39, 26], wr: [39, 34], hip: [39, 31], kn: [39, 38], an: [39, 44], knOff: [-10, 8], anOff: [-12, 14] }),
      angle: { at: [39, 38], label: 'Drive' },
    },
    { props: ['floor', 'box_right', 'dumbbells'] }
  ),

  ex_leg_press: make3Frame(
    'ex_leg_press',
    'side',
    ['quads', 'glutes'],
    ['hamstrings'],
    {
      j: sidePose({ head: [15, 31], sh: [20, 38], el: [25, 42], wr: [29, 45], hip: [27, 46], kn: [35, 34], an: [45, 29] }),
      arrows: [{ from: [37, 33], to: [48, 22] }],
    },
    {
      j: sidePose({ head: [15, 31], sh: [20, 38], el: [25, 42], wr: [29, 45], hip: [27, 46], kn: [41, 35], an: [53, 25] }),
      angle: { at: [41, 35], label: '45°' },
    },
    { props: ['floor', 'leg_press_sled'] }
  ),

  ex_leg_extension: make3Frame(
    'ex_leg_extension',
    'side',
    ['quads'],
    [],
    {
      j: sidePose({ head: [20, 16], sh: [20, 24], el: [23, 32], wr: [27, 38], hip: [22, 39], kn: [35, 39], an: [35, 52] }),
      arrows: [{ from: [37, 50], to: [49, 40], curved: [46, 48] }],
    },
    {
      j: sidePose({ head: [20, 16], sh: [20, 24], el: [23, 32], wr: [27, 38], hip: [22, 39], kn: [35, 39], an: [49, 39] }),
      angle: { at: [35, 39], label: '180°' },
    },
    { props: ['floor', 'leg_ext_machine'] }
  ),

  ex_leg_curl: make3Frame(
    'ex_leg_curl',
    'side',
    ['hamstrings'],
    ['calves'],
    {
      j: sidePose({ head: [20, 16], sh: [20, 24], el: [24, 31], wr: [29, 36], hip: [22, 39], kn: [35, 39], an: [49, 39] }),
      arrows: [{ from: [49, 41], to: [36, 52], curved: [47, 50] }],
    },
    {
      j: sidePose({ head: [20, 16], sh: [20, 24], el: [24, 31], wr: [29, 36], hip: [22, 39], kn: [35, 39], an: [35, 53] }),
      angle: { at: [35, 39], label: '90°' },
    },
    { props: ['floor', 'leg_curl_machine'] }
  ),

  ex_calf_raise: make3Frame(
    'ex_calf_raise',
    'side',
    ['calves'],
    [],
    {
      j: sidePose({ head: [32, 14], sh: [32, 22], el: [32, 31], wr: [32, 40], hip: [32, 37], kn: [32, 47], an: [32, 57] }),
      arrows: [{ from: [26, 55], to: [26, 47] }],
    },
    {
      j: sidePose({ head: [32, 10], sh: [32, 18], el: [32, 27], wr: [32, 36], hip: [32, 33], kn: [32, 43], an: [32, 53] }),
      angle: { at: [32, 53], label: 'Tip-Toe' },
    },
    { props: ['floor'] }
  ),

  ex_seated_calf_raise: make3Frame(
    'ex_seated_calf_raise',
    'side',
    ['calves'],
    [],
    {
      j: sidePose({ head: [22, 17], sh: [22, 25], el: [26, 33], wr: [34, 37], hip: [22, 39], kn: [35, 39], an: [35, 54] }),
      arrows: [{ from: [39, 53], to: [39, 46] }],
    },
    {
      j: sidePose({ head: [22, 15], sh: [22, 23], el: [26, 31], wr: [34, 35], hip: [22, 39], kn: [35, 35], an: [35, 49] }),
      angle: { at: [35, 49], label: 'Soleus' },
    },
    { props: ['bench_flat'] }
  ),

  // ===== ARMS =====
  ex_bicep_curl: make3Frame(
    'ex_bicep_curl',
    'side',
    ['biceps'],
    ['forearms'],
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [31, 31], wr: [33, 41], hip: [31, 38], kn: [31, 49], an: [31, 58] }),
      arrows: [{ from: [35, 40], to: [39, 22], curved: [43, 33] }],
    },
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [32, 31], wr: [38, 22], hip: [31, 38], kn: [31, 49], an: [31, 58] }),
      angle: { at: [32, 31], label: 'Curl' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_hammer_curl: make3Frame(
    'ex_hammer_curl',
    'front',
    ['biceps', 'forearms'],
    [],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 8.5, ely: 31, wrx: 9, wry: 40, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [21, 39], to: [21, 23] }, { from: [43, 39], to: [43, 23] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 8.5, ely: 31, wrx: 8.5, wry: 21, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [42, 31], label: 'Neutral' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_tricep_pushdown: make3Frame(
    'ex_tricep_pushdown',
    'side',
    ['triceps'],
    ['abs'],
    {
      j: sidePose({ head: [25, 13], sh: [26, 21], el: [28, 30], wr: [38, 26], hip: [25, 38], kn: [26, 49], an: [26, 58] }),
      arrows: [{ from: [39, 27], to: [36, 42], curved: [43, 36] }],
    },
    {
      j: sidePose({ head: [25, 13], sh: [26, 21], el: [28, 30], wr: [33, 41], hip: [25, 38], kn: [26, 49], an: [26, 58] }),
      angle: { at: [28, 30], label: 'Extend' },
    },
    { props: ['floor', 'cable_high_right'] }
  ),

  ex_overhead_tricep: make3Frame(
    'ex_overhead_tricep',
    'side',
    ['triceps'],
    ['abs'],
    {
      j: sidePose({ head: [32, 16], sh: [31, 24], el: [29, 13], wr: [21, 18], hip: [31, 40], kn: [31, 50], an: [31, 58] }),
      arrows: [{ from: [21, 17], to: [31, 5], curved: [22, 8] }],
    },
    {
      j: sidePose({ head: [32, 16], sh: [31, 24], el: [30, 14], wr: [31, 5], hip: [31, 40], kn: [31, 50], an: [31, 58] }),
      angle: { at: [30, 14], label: 'OH' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_wrist_curl: make3Frame(
    'ex_wrist_curl',
    'side',
    ['forearms'],
    [],
    {
      j: sidePose({ head: [20, 18], sh: [20, 26], el: [24, 34], wr: [37, 38], hip: [20, 40], kn: [34, 40], an: [34, 54] }),
      arrows: [{ from: [39, 41], to: [41, 32] }],
    },
    {
      j: sidePose({ head: [20, 18], sh: [20, 26], el: [24, 34], wr: [38, 34], hip: [20, 40], kn: [34, 40], an: [34, 54] }),
      angle: { at: [38, 36], label: 'Flex' },
    },
    { props: ['bench_flat', 'dumbbells'] }
  ),

  ex_reverse_wrist_curl: make3Frame(
    'ex_reverse_wrist_curl',
    'side',
    ['forearms'],
    [],
    {
      j: sidePose({ head: [20, 18], sh: [20, 26], el: [24, 34], wr: [38, 41], hip: [20, 40], kn: [34, 40], an: [34, 54] }),
      arrows: [{ from: [40, 41], to: [41, 32] }],
    },
    {
      j: sidePose({ head: [20, 18], sh: [20, 26], el: [24, 34], wr: [38, 33], hip: [20, 40], kn: [34, 40], an: [34, 54] }),
      angle: { at: [38, 37], label: 'Ext' },
    },
    { props: ['bench_flat', 'dumbbells'] }
  ),

  // ===== CORE & ABS =====
  ex_plank: make3Frame(
    'ex_plank',
    'side',
    ['abs'],
    ['lower_back', 'front_delts', 'glutes'],
    {
      j: sidePose({ head: [47, 36], sh: [42, 38], el: [41, 48], wr: [48, 48], hip: [26, 40], kn: [17, 44], an: [9, 49] }),
      angle: { at: [26, 40], label: '180°' },
    },
    {
      j: sidePose({ head: [47, 36], sh: [42, 38], el: [41, 48], wr: [48, 48], hip: [26, 40], kn: [17, 44], an: [9, 49] }),
      breathWave: 'neutral',
      angle: { at: [34, 39], label: 'Brace' },
    },
    { props: ['mat'] }
  ),

  ex_side_plank: make3Frame(
    'ex_side_plank',
    'front',
    ['obliques'],
    ['abs', 'side_delts', 'glutes'],
    {
      j: {
        head: [48, 28], shL: [42, 27], shR: [42, 35], elL: [42, 19], wrL: [42, 14],
        elR: [43, 47], wrR: [49, 47], hipL: [26, 36], hipR: [26, 42],
        knL: [17, 42], knR: [17, 45], anL: [9, 48], anR: [9, 49],
      },
      angle: { at: [26, 39], label: 'Side' },
    },
    {
      j: {
        head: [48, 26], shL: [42, 25], shR: [42, 33], elL: [42, 17], wrL: [42, 12],
        elR: [43, 47], wrR: [49, 47], hipL: [26, 34], hipR: [26, 40],
        knL: [17, 41], knR: [17, 44], anL: [9, 48], anR: [9, 49],
      },
      angle: { at: [34, 36], label: 'Line' },
    },
    { props: ['mat'] }
  ),

  ex_dead_hang: make3Frame(
    'ex_dead_hang',
    'front',
    ['forearms', 'lats'],
    ['upper_back', 'abs'],
    {
      j: frontPose({ hy: 22, sx: 7, sy: 29, elx: 9, ely: 19, wrx: 10, wry: 9, hipx: 4.5, hipy: 44, knx: 4.5, kny: 52, anx: 4.5, any: 59 }),
      arrows: [{ from: [32, 30], to: [32, 38] }],
    },
    {
      j: frontPose({ hy: 23, sx: 7, sy: 30, elx: 9, ely: 19, wrx: 10, wry: 9, hipx: 4.5, hipy: 45, knx: 4.5, kny: 53, anx: 4.5, any: 59 }),
      angle: { at: [32, 9], label: 'Grip' },
    },
    { props: ['pullup_bar'] }
  ),

  ex_hanging_leg_raise: make3Frame(
    'ex_hanging_leg_raise',
    'side',
    ['abs', 'hip_flexors'],
    ['forearms', 'lats'],
    {
      j: sidePose({ head: [32, 22], sh: [32, 29], el: [32, 19], wr: [32, 10], hip: [32, 43], kn: [32, 52], an: [32, 59] }),
      arrows: [{ from: [35, 55], to: [47, 40], curved: [46, 51] }],
    },
    {
      j: sidePose({ head: [32, 22], sh: [32, 29], el: [32, 19], wr: [32, 10], hip: [32, 42], kn: [42, 41], an: [51, 41] }),
      angle: { at: [32, 42], label: '90°' },
    },
    { props: ['pullup_bar'] }
  ),

  ex_lying_leg_raise: make3Frame(
    'ex_lying_leg_raise',
    'side',
    ['abs', 'hip_flexors'],
    [],
    {
      j: sidePose({ head: [14, 46], sh: [20, 47], el: [26, 48], wr: [32, 48], hip: [34, 48], kn: [43, 47], an: [53, 47] }),
      arrows: [{ from: [52, 45], to: [36, 26], curved: [50, 31] }],
    },
    {
      j: sidePose({ head: [14, 46], sh: [20, 47], el: [26, 48], wr: [32, 48], hip: [34, 48], kn: [34, 36], an: [34, 24] }),
      angle: { at: [34, 48], label: '90°' },
    },
    { props: ['mat'] }
  ),

  ex_russian_twist: make3Frame(
    'ex_russian_twist',
    'front',
    ['obliques', 'abs'],
    ['hip_flexors'],
    {
      j: {
        head: [32, 20], shL: [26, 28], shR: [38, 28], elL: [22, 35], elR: [35, 36],
        wrL: [18, 38], wrR: [25, 38], hipL: [29, 44], hipR: [35, 44],
        knL: [26, 37], knR: [38, 37], anL: [28, 49], anR: [36, 49],
      },
      arrows: [{ from: [19, 36], to: [45, 36], curved: [32, 31] }],
    },
    {
      j: {
        head: [32, 20], shL: [26, 28], shR: [38, 28], elL: [29, 36], elR: [42, 35],
        wrL: [39, 38], wrR: [46, 38], hipL: [29, 44], hipR: [35, 44],
        knL: [26, 37], knR: [38, 37], anL: [28, 49], anR: [36, 49],
      },
      angle: { at: [32, 36], label: 'Twist' },
    },
    { props: ['mat'] }
  ),

  ex_cable_crunch: make3Frame(
    'ex_cable_crunch',
    'side',
    ['abs'],
    ['obliques', 'lats'],
    {
      j: sidePose({ head: [26, 22], sh: [27, 29], el: [32, 28], wr: [33, 21], hip: [24, 41], kn: [26, 51], an: [14, 51] }),
      arrows: [{ from: [31, 27], to: [33, 43], curved: [38, 34] }],
    },
    {
      j: sidePose({ head: [35, 33], sh: [32, 37], el: [33, 43], wr: [34, 34], hip: [23, 42], kn: [26, 51], an: [14, 51] }),
      angle: { at: [29, 39], label: 'Flex' },
    },
    { props: ['mat', 'cable_high_right'] }
  ),

  ex_weighted_crunch: make3Frame(
    'ex_weighted_crunch',
    'side',
    ['abs'],
    [],
    {
      j: sidePose({ head: [14, 45], sh: [21, 46], el: [24, 39], wr: [23, 42], hip: [36, 48], kn: [45, 37], an: [50, 49] }),
      arrows: [{ from: [21, 43], to: [29, 31] }],
    },
    {
      j: sidePose({ head: [24, 31], sh: [27, 36], el: [32, 34], wr: [30, 38], hip: [36, 48], kn: [45, 37], an: [50, 49] }),
      angle: { at: [32, 43], label: 'Curl' },
    },
    { props: ['mat'] }
  ),

  ex_bicycle_crunch: make3Frame(
    'ex_bicycle_crunch',
    'side',
    ['obliques', 'abs'],
    ['hip_flexors'],
    {
      j: sidePose({ head: [23, 35], sh: [26, 39], el: [33, 36], wr: [24, 34], hip: [36, 47], kn: [38, 36], an: [46, 38], knOff: [11, 8], anOff: [17, 7] }),
      arrows: [{ from: [33, 36], to: [41, 36] }],
    },
    {
      j: sidePose({ head: [23, 35], sh: [26, 39], el: [34, 35], wr: [24, 34], hip: [36, 47], kn: [47, 45], an: [55, 45], knOff: [-2, -9], anOff: [-10, -8] }),
      angle: { at: [36, 47], label: 'Alt' },
    },
    { props: ['mat'] }
  ),

  ex_ab_wheel: make3Frame(
    'ex_ab_wheel',
    'side',
    ['abs'],
    ['lats', 'front_delts', 'hip_flexors'],
    {
      j: sidePose({ head: [32, 24], sh: [30, 30], el: [30, 40], wr: [32, 49], hip: [21, 36], kn: [22, 49], an: [10, 49] }),
      arrows: [{ from: [34, 49], to: [51, 49] }],
    },
    {
      j: sidePose({ head: [47, 36], sh: [43, 39], el: [47, 44], wr: [52, 49], hip: [28, 41], kn: [20, 49], an: [9, 49] }),
      angle: { at: [35, 42], label: 'Roll' },
    },
    { props: ['mat', 'ab_wheel'] }
  ),

  ex_cable_woodchopper: make3Frame(
    'ex_cable_woodchopper',
    'front',
    ['obliques', 'abs'],
    ['front_delts', 'glutes'],
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 7, ely: 21, wrx: 11, wry: 17, hipx: 4.5, hipy: 38, knx: 6, kny: 49, anx: 6, any: 58 }),
        elL: [40, 19], wrL: [46, 16], elR: [43, 21], wrR: [47, 16],
      },
      arrows: [{ from: [46, 18], to: [19, 41] }],
    },
    {
      j: {
        ...frontPose({ hy: 15, sx: 7, sy: 23, elx: 7, ely: 23, wrx: 11, wry: 30, hipx: 4.5, hipy: 39, knx: 6, kny: 49, anx: 6, any: 58 }),
        elL: [24, 33], wrL: [18, 40], elR: [27, 34], wrR: [19, 41],
      },
      angle: { at: [32, 31], label: 'Chop' },
    },
    { props: ['floor', 'cable_high_right'] }
  ),

  ex_l_sit: make3Frame(
    'ex_l_sit',
    'side',
    ['abs', 'hip_flexors'],
    ['triceps', 'front_delts', 'quads'],
    {
      j: sidePose({ head: [26, 20], sh: [26, 28], el: [26, 38], wr: [26, 48], hip: [26, 44], kn: [35, 39], an: [39, 48] }),
      arrows: [{ from: [40, 47], to: [51, 41] }],
    },
    {
      j: sidePose({ head: [26, 19], sh: [26, 27], el: [26, 38], wr: [26, 48], hip: [26, 41], kn: [39, 41], an: [51, 41] }),
      angle: { at: [26, 41], label: '90°' },
    },
    { props: ['floor', 'dip_bars'] }
  ),

  ex_v_sit: make3Frame(
    'ex_v_sit',
    'side',
    ['abs', 'hip_flexors'],
    ['triceps', 'quads'],
    {
      j: sidePose({ head: [26, 19], sh: [26, 27], el: [26, 38], wr: [26, 48], hip: [26, 41], kn: [39, 41], an: [51, 41] }),
      arrows: [{ from: [50, 40], to: [43, 21] }],
    },
    {
      j: sidePose({ head: [24, 19], sh: [25, 27], el: [26, 38], wr: [28, 48], hip: [28, 42], kn: [37, 30], an: [44, 18] }),
      angle: { at: [28, 42], label: 'V-Sit' },
    },
    { props: ['floor', 'dip_bars'] }
  ),

  ex_human_flag_prog: make3Frame(
    'ex_human_flag_prog',
    'front',
    ['obliques', 'lats'],
    ['side_delts', 'abs'],
    {
      j: {
        head: [26, 24], shL: [24, 28], shR: [24, 36], elL: [17, 25], wrL: [12, 22],
        elR: [17, 38], wrR: [12, 41], hipL: [34, 39], hipR: [34, 44],
        knL: [38, 47], knR: [38, 50], anL: [34, 53], anR: [34, 55],
      },
      arrows: [{ from: [34, 41], to: [46, 31] }],
    },
    {
      j: {
        head: [26, 29], shL: [24, 28], shR: [24, 36], elL: [18, 25], wrL: [12, 22],
        elR: [18, 39], wrR: [12, 41], hipL: [38, 29], hipR: [38, 35],
        knL: [46, 28], knR: [46, 34], anL: [41, 36], anR: [41, 40],
      },
      angle: { at: [32, 32], label: 'Flag' },
    },
    { props: ['floor', 'vertical_pole'] }
  ),

  // ===== FULL BODY, CARDIO & PLYOMETRICS =====
  ex_kb_swing: make3Frame(
    'ex_kb_swing',
    'side',
    ['glutes', 'hamstrings'],
    ['lower_back', 'abs', 'front_delts'],
    {
      j: sidePose({ head: [43, 21], sh: [38, 25], el: [31, 34], wr: [25, 42], hip: [22, 33], kn: [29, 45], an: [30, 58] }),
      arrows: [{ from: [26, 42], to: [51, 24], curved: [41, 42] }],
    },
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [41, 22], wr: [51, 22], hip: [31, 36], kn: [31, 47], an: [31, 58] }),
      angle: { at: [31, 36], label: 'Snap' },
    },
    { props: ['floor', 'kettlebell'] }
  ),

  ex_farmers_carry: make3Frame(
    'ex_farmers_carry',
    'side',
    ['forearms', 'upper_back'],
    ['abs', 'glutes', 'calves'],
    {
      j: sidePose({ head: [30, 13], sh: [30, 21], el: [30, 31], wr: [30, 41], hip: [30, 37], kn: [34, 48], an: [36, 58], knOff: [-6, 10], anOff: [-11, 10] }),
      arrows: [{ from: [32, 13], to: [44, 13] }],
    },
    {
      j: sidePose({ head: [34, 13], sh: [34, 21], el: [34, 31], wr: [34, 41], hip: [34, 37], kn: [31, 48], an: [29, 58], knOff: [8, 10], anOff: [13, 10] }),
      angle: { at: [34, 21], label: 'Tall' },
    },
    { props: ['floor', 'dumbbells'] }
  ),

  ex_muscle_up_prog: make3Frame(
    'ex_muscle_up_prog',
    'side',
    ['lats', 'chest'],
    ['triceps', 'biceps', 'abs'],
    {
      j: sidePose({ head: [32, 29], sh: [31, 34], el: [31, 26], wr: [32, 19], hip: [31, 44], kn: [31, 51], an: [31, 58] }),
      arrows: [{ from: [31, 33], to: [31, 11] }],
    },
    {
      j: sidePose({ head: [33, 6], sh: [32, 11], el: [32, 15], wr: [32, 19], hip: [31, 26], kn: [31, 36], an: [31, 45] }),
      angle: { at: [32, 19], label: 'Top' },
    },
    { props: ['pullup_bar'] }
  ),

  ex_brisk_walking: make3Frame(
    'ex_brisk_walking',
    'side',
    ['quads', 'glutes'],
    ['calves', 'hamstrings'],
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [36, 28], wr: [41, 28], elOff: [-8, 0], wrOff: [-14, 1], hip: [31, 37], kn: [36, 48], an: [39, 58], knOff: [-9, 10], anOff: [-15, 10] }),
      arrows: [{ from: [34, 13], to: [46, 13] }],
    },
    {
      j: sidePose({ head: [33, 13], sh: [33, 21], el: [27, 29], wr: [23, 28], elOff: [10, -1], wrOff: [16, -2], hip: [33, 37], kn: [30, 48], an: [26, 58], knOff: [9, 10], anOff: [15, 10] }),
      angle: { at: [33, 37], label: 'Brisk' },
    },
    { props: ['floor'] }
  ),

  ex_easy_jogging: make3Frame(
    'ex_easy_jogging',
    'side',
    ['quads', 'calves'],
    ['glutes', 'hamstrings', 'abs'],
    {
      j: sidePose({ head: [34, 13], sh: [32, 21], el: [27, 28], wr: [24, 24], elOff: [11, 0], wrOff: [17, -2], hip: [30, 36], kn: [38, 44], an: [41, 56], knOff: [-13, 10], anOff: [-22, 9] }),
      arrows: [{ from: [36, 12], to: [48, 12] }],
    },
    {
      j: sidePose({ head: [35, 12], sh: [33, 20], el: [40, 26], wr: [45, 22], elOff: [-12, 2], wrOff: [-17, 0], hip: [31, 35], kn: [27, 45], an: [22, 54], knOff: [13, 9], anOff: [19, 13] }),
      angle: { at: [31, 35], label: 'Jog' },
    },
    { props: ['floor'] }
  ),

  ex_steady_running: make3Frame(
    'ex_steady_running',
    'side',
    ['hamstrings', 'quads'],
    ['glutes', 'calves', 'abs'],
    {
      j: sidePose({ head: [36, 13], sh: [33, 20], el: [26, 27], wr: [23, 22], elOff: [14, 0], wrOff: [21, -2], hip: [29, 36], kn: [40, 42], an: [45, 55], knOff: [-15, 11], anOff: [-27, 8] }),
      arrows: [{ from: [38, 12], to: [51, 12] }],
    },
    {
      j: sidePose({ head: [36, 12], sh: [33, 19], el: [41, 25], wr: [47, 20], elOff: [-15, 2], wrOff: [-22, 0], hip: [29, 34], kn: [41, 41], an: [44, 52], knOff: [-17, 10], anOff: [-29, 6] }),
      angle: { at: [32, 20], label: 'Pace' },
    },
    { props: ['floor'] }
  ),

  ex_interval_sprinting: make3Frame(
    'ex_interval_sprinting',
    'side',
    ['hamstrings', 'glutes'],
    ['quads', 'calves', 'abs'],
    {
      j: sidePose({ head: [39, 14], sh: [34, 21], el: [24, 25], wr: [19, 18], elOff: [20, 0], wrOff: [28, -3], hip: [28, 36], kn: [44, 36], an: [43, 49], knOff: [-21, 12], anOff: [-31, 13] }),
      arrows: [{ from: [41, 12], to: [56, 12] }],
    },
    {
      j: sidePose({ head: [40, 12], sh: [35, 19], el: [46, 22], wr: [52, 14], elOff: [-22, 5], wrOff: [-30, 3], hip: [29, 34], kn: [45, 34], an: [46, 47], knOff: [-21, 14], anOff: [-31, 15] }),
      angle: { at: [44, 36], label: 'Sprint' },
    },
    { props: ['floor'] }
  ),

  ex_cycling: make3Frame(
    'ex_cycling',
    'side',
    ['quads', 'glutes'],
    ['calves', 'hamstrings'],
    {
      j: sidePose({ head: [37, 17], sh: [31, 24], el: [39, 28], wr: [45, 29], hip: [24, 33], kn: [34, 39], an: [33, 50], knOff: [-2, 6], anOff: [-6, -2] }),
      arrows: [{ from: [36, 49], to: [29, 44], curved: [32, 52] }],
    },
    {
      j: sidePose({ head: [37, 17], sh: [31, 24], el: [39, 28], wr: [45, 29], hip: [24, 33], kn: [31, 45], an: [29, 53], knOff: [4, -7], anOff: [8, -7] }),
      angle: { at: [31, 45], label: 'Spin' },
    },
    { props: ['floor', 'bike'] }
  ),

  ex_jump_rope: make3Frame(
    'ex_jump_rope',
    'front',
    ['calves', 'quads'],
    ['forearms', 'side_delts', 'abs'],
    {
      j: frontPose({ hy: 14, sx: 7, sy: 22, elx: 10, ely: 31, wrx: 15, wry: 34, hipx: 4.5, hipy: 38, knx: 4.5, kny: 49, anx: 4.5, any: 58 }),
      arrows: [{ from: [32, 14], to: [32, 7] }],
    },
    {
      j: frontPose({ hy: 10, sx: 7, sy: 18, elx: 10, ely: 27, wrx: 15, wry: 30, hipx: 4.5, hipy: 34, knx: 4.5, kny: 45, anx: 4.5, any: 53 }),
      angle: { at: [32, 55], label: 'Hop' },
    },
    { props: ['floor', 'jump_rope'] }
  ),

  ex_jumping_jacks: make3Frame(
    'ex_jumping_jacks',
    'front',
    ['calves', 'side_delts'],
    ['glutes', 'quads', 'abs'],
    {
      j: frontPose({ hy: 14, sx: 7, sy: 22, elx: 9, ely: 32, wrx: 9, wry: 41, hipx: 4, hipy: 38, knx: 4, kny: 49, anx: 4, any: 58 }),
      arrows: [{ from: [21, 37], to: [18, 9], curved: [10, 22] }, { from: [43, 37], to: [46, 9], curved: [54, 22] }],
    },
    {
      j: frontPose({ hy: 12, sx: 7, sy: 20, elx: 15, ely: 12, wrx: 6, wry: 6, hipx: 5, hipy: 37, knx: 9, kny: 47, anx: 13, any: 57 }),
      angle: { at: [32, 6], label: 'Jack' },
    },
    { props: ['floor'] }
  ),

  ex_high_knees: make3Frame(
    'ex_high_knees',
    'side',
    ['hip_flexors', 'calves'],
    ['abs', 'quads'],
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [26, 28], wr: [33, 28], elOff: [7, -1], wrOff: [11, -6], hip: [31, 37], kn: [42, 37], an: [42, 47], knOff: [-10, 12], anOff: [-11, 11] }),
      arrows: [{ from: [42, 45], to: [42, 30] }],
    },
    {
      j: sidePose({ head: [31, 13], sh: [31, 21], el: [37, 27], wr: [42, 23], elOff: [-5, 1], wrOff: [-2, 6], hip: [31, 37], kn: [31, 49], an: [31, 58], knOff: [11, -12], anOff: [11, -11] }),
      angle: { at: [42, 37], label: '90°' },
    },
    { props: ['floor'] }
  ),

  ex_mountain_climbers: make3Frame(
    'ex_mountain_climbers',
    'side',
    ['abs', 'hip_flexors'],
    ['front_delts', 'quads'],
    {
      j: sidePose({ head: [47, 29], sh: [42, 32], el: [42, 41], wr: [42, 50], hip: [26, 36], kn: [36, 40], an: [32, 48], knOff: [-19, 4], anOff: [-23, 2] }),
      arrows: [{ from: [20, 44], to: [38, 39] }],
    },
    {
      j: sidePose({ head: [47, 29], sh: [42, 32], el: [42, 41], wr: [42, 50], hip: [26, 36], kn: [17, 44], an: [9, 50], knOff: [19, -4], anOff: [23, -2] }),
      angle: { at: [36, 40], label: 'Drive' },
    },
    { props: ['mat'] }
  ),

  ex_burpees: make3Frame(
    'ex_burpees',
    'side',
    ['quads', 'chest'],
    ['abs', 'front_delts', 'calves'],
    {
      j: sidePose({ head: [47, 30], sh: [42, 33], el: [42, 42], wr: [42, 50], hip: [26, 37], kn: [17, 43], an: [9, 50] }),
      arrows: [{ from: [32, 33], to: [32, 10] }],
    },
    {
      j: sidePose({ head: [32, 11], sh: [32, 19], el: [32, 11], wr: [32, 4], hip: [32, 34], kn: [32, 43], an: [32, 52] }),
      angle: { at: [32, 54], label: 'Jump' },
    },
    { props: ['floor'] }
  ),

  ex_stair_climbing: make3Frame(
    'ex_stair_climbing',
    'side',
    ['glutes', 'quads'],
    ['calves', 'hamstrings'],
    {
      j: sidePose({ head: [30, 15], sh: [29, 23], el: [24, 30], wr: [31, 29], elOff: [8, 0], wrOff: [12, -2], hip: [27, 37], kn: [37, 37], an: [39, 44], knOff: [-11, 10], anOff: [-15, 13] }),
      arrows: [{ from: [29, 34], to: [43, 21] }],
    },
    {
      j: sidePose({ head: [40, 10], sh: [39, 18], el: [34, 25], wr: [41, 23], elOff: [8, 0], wrOff: [12, -2], hip: [38, 32], kn: [46, 31], an: [47, 37], knOff: [-9, 10], anOff: [-10, 12] }),
      angle: { at: [39, 44], label: 'Step' },
    },
    { props: ['stairs'] }
  ),

  ex_jump_squat: make3Frame(
    'ex_jump_squat',
    'side',
    ['quads', 'glutes'],
    ['calves', 'abs'],
    {
      j: sidePose({ head: [36, 25], sh: [33, 31], el: [26, 34], wr: [19, 36], hip: [23, 44], kn: [37, 45], an: [32, 58] }),
      arrows: [{ from: [32, 26], to: [32, 8] }],
    },
    {
      j: sidePose({ head: [32, 10], sh: [32, 18], el: [33, 10], wr: [34, 4], hip: [32, 33], kn: [32, 42], an: [32, 51] }),
      angle: { at: [32, 54], label: 'Air' },
    },
    { props: ['floor'] }
  ),

  ex_box_jump: make3Frame(
    'ex_box_jump',
    'side',
    ['quads', 'glutes'],
    ['calves', 'abs'],
    {
      j: sidePose({ head: [23, 25], sh: [21, 31], el: [14, 34], wr: [8, 36], hip: [13, 44], kn: [25, 45], an: [20, 58] }),
      arrows: [{ from: [21, 34], to: [43, 23], curved: [32, 13] }],
    },
    {
      j: sidePose({ head: [46, 17], sh: [45, 24], el: [50, 26], wr: [54, 24], hip: [40, 34], kn: [49, 34], an: [46, 40] }),
      angle: { at: [46, 40], label: 'Soft' },
    },
    { props: ['floor', 'box_right'] }
  ),

  ex_broad_jump: make3Frame(
    'ex_broad_jump',
    'side',
    ['glutes', 'quads'],
    ['hamstrings', 'calves', 'abs'],
    {
      j: sidePose({ head: [21, 25], sh: [18, 31], el: [12, 35], wr: [6, 37], hip: [11, 44], kn: [22, 46], an: [17, 58] }),
      arrows: [{ from: [18, 34], to: [49, 35], curved: [34, 17] }],
    },
    {
      j: sidePose({ head: [47, 25], sh: [45, 31], el: [51, 31], wr: [56, 29], hip: [38, 43], kn: [50, 44], an: [48, 58] }),
      angle: { at: [50, 44], label: 'Stick' },
    },
    { props: ['floor'] }
  ),

  ex_skater_hops: make3Frame(
    'ex_skater_hops',
    'front',
    ['glutes', 'quads'],
    ['calves', 'obliques'],
    {
      j: {
        head: [21, 16], shL: [15, 24], shR: [27, 24], elL: [11, 31], elR: [32, 29],
        wrL: [10, 36], wrR: [26, 32], hipL: [18, 39], hipR: [25, 39],
        knL: [19, 49], knR: [31, 49], anL: [19, 58], anR: [33, 53],
      },
      arrows: [{ from: [21, 26], to: [43, 26], curved: [32, 17] }],
    },
    {
      j: {
        head: [43, 16], shL: [37, 24], shR: [49, 24], elL: [32, 29], elR: [53, 31],
        wrL: [38, 32], wrR: [54, 36], hipL: [39, 39], hipR: [46, 39],
        knL: [33, 49], knR: [45, 49], anL: [31, 53], anR: [45, 58],
      },
      angle: { at: [45, 49], label: 'Lat' },
    },
    { props: ['floor'] }
  ),
};
