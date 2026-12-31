import {
  frontPose,
  make3Frame,
  sidePose,
  type ExerciseVisualSpec,
} from './visualTypes';

/**
 * Dedicated 3-frame movement-accurate visual specs for:
 * - Shoulder Mobility & Stretching (18 dedicated drills)
 * - Full-Body Flexibility & Mobility (11 drills)
 * - Balance, Stability & Coordination (5 drills)
 * - Yoga & Controlled Movement (5 drills)
 * - Pelvic Floor Training — discreet educational visuals (5 drills)
 */
export const VISUAL_SPECS_MOBILITY: Record<string, ExerciseVisualSpec> = {
  // ===== SHOULDER MOBILITY & STRETCHING (SPECIAL PRIORITY) =====
  ex_shoulder_circles: make3Frame(
    'ex_shoulder_circles',
    'front',
    ['side_delts', 'upper_back'],
    ['neck', 'front_delts'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 9, ely: 31, wrx: 9, wry: 40, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      orbit: { cx: 25, cy: 21, r: 4 },
      arrows: [{ from: [21, 21], to: [25, 16] }, { from: [43, 21], to: [39, 16] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7.5, sy: 18, elx: 9.5, ely: 28, wrx: 9.5, wry: 37, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      orbit: { cx: 39, cy: 21, r: 4 },
      angle: { at: [39, 19], label: '360°' },
    },
    { props: ['floor'] }
  ),

  ex_shoulder_rolls: make3Frame(
    'ex_shoulder_rolls',
    'side',
    ['upper_back', 'front_delts'],
    ['neck', 'rear_delts'],
    {
      j: sidePose({ head: [32, 13], sh: [30, 21], el: [30, 31], wr: [31, 40], hip: [31, 38], kn: [31, 49], an: [31, 58] }),
      arrows: [{ from: [29, 20], to: [35, 17], curved: [30, 15] }],
      orbit: { cx: 31, cy: 21, r: 4.5 },
    },
    {
      j: sidePose({ head: [32, 13], sh: [34, 21.5], el: [33, 31], wr: [32, 40], hip: [31, 38], kn: [31, 49], an: [31, 58] }),
      angle: { at: [34, 21], label: 'Back' },
    },
    { props: ['floor'] }
  ),

  ex_arm_circles: make3Frame(
    'ex_arm_circles',
    'front',
    ['side_delts', 'front_delts'],
    ['rear_delts', 'upper_back'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 16, ely: 22, wrx: 24, wry: 23, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      orbit: { cx: 8, cy: 22, r: 6 },
      arrows: [{ from: [56, 22], to: [56, 15], curved: [60, 18] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 16, ely: 19, wrx: 24, wry: 17, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      orbit: { cx: 56, cy: 22, r: 6 },
      angle: { at: [39, 21], label: '90°' },
    },
    { props: ['floor'] }
  ),

  ex_shoulder_cars: make3Frame(
    'ex_shoulder_cars',
    'side',
    ['front_delts', 'rear_delts'],
    ['side_delts', 'upper_back'],
    {
      j: sidePose({ head: [30, 13], sh: [30, 21], el: [30, 31], wr: [30, 40], hip: [30, 38], kn: [30, 49], an: [30, 58] }),
      orbit: { cx: 30, cy: 21, r: 15 },
      arrows: [{ from: [42, 29], to: [41, 12], curved: [47, 20] }],
    },
    {
      j: sidePose({ head: [30, 13], sh: [30, 21], el: [20, 19], wr: [14, 24], elOff: [10, 12], wrOff: [16, 16], hip: [30, 38], kn: [30, 49], an: [30, 58] }),
      orbit: { cx: 30, cy: 21, r: 15 },
      angle: { at: [30, 21], label: 'CAR' },
    },
    { props: ['floor'] }
  ),

  ex_wall_slides: make3Frame(
    'ex_wall_slides',
    'side',
    ['front_delts', 'upper_back'],
    ['side_delts', 'lats'],
    {
      j: sidePose({ head: [28, 13], sh: [29, 21], el: [38, 25], wr: [45, 19], hip: [29, 38], kn: [29, 49], an: [29, 58] }),
      arrows: [{ from: [44, 19], to: [44, 9] }],
    },
    {
      j: sidePose({ head: [28, 13], sh: [29, 20], el: [37, 15], wr: [45, 8], hip: [29, 38], kn: [29, 49], an: [29, 58] }),
      angle: { at: [29, 20], label: '150°' },
    },
    { props: ['floor', 'wall_right'] }
  ),

  ex_wall_angels: make3Frame(
    'ex_wall_angels',
    'front',
    ['upper_back', 'rear_delts'],
    ['side_delts', 'lats'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 14, ely: 23, wrx: 15, wry: 15, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [17, 15], to: [21, 7] }, { from: [47, 15], to: [43, 7] }],
    },
    {
      j: frontPose({ hy: 13, sx: 7, sy: 20, elx: 13, ely: 14, wrx: 9, wry: 6, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [44, 22], label: '90°' },
    },
    { props: ['floor', 'wall_right'] }
  ),

  ex_scapular_retraction: make3Frame(
    'ex_scapular_retraction',
    'back',
    ['upper_back'],
    ['rear_delts', 'neck'],
    {
      j: frontPose({ hy: 13, sx: 8, sy: 21, elx: 10, ely: 31, wrx: 10, wry: 40, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [25, 22], to: [30, 22] }, { from: [39, 22], to: [34, 22] }],
    },
    {
      j: frontPose({ hy: 13, sx: 6.5, sy: 22.5, elx: 9, ely: 32, wrx: 9.5, wry: 41, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [32, 23], label: 'Set' },
    },
    { props: ['floor'] }
  ),

  ex_scapular_pushup: make3Frame(
    'ex_scapular_pushup',
    'side',
    ['upper_back', 'chest'],
    ['abs', 'front_delts'],
    {
      j: sidePose({ head: [47, 29], sh: [42, 33], el: [42, 42], wr: [42, 50], hip: [26, 36], kn: [17, 42], an: [9, 50] }),
      arrows: [{ from: [42, 31], to: [42, 26] }],
    },
    {
      j: sidePose({ head: [47, 26], sh: [42, 29], el: [42, 40], wr: [42, 50], hip: [26, 34], kn: [17, 42], an: [9, 50] }),
      angle: { at: [42, 29], label: 'Protract' },
    },
    { props: ['mat'] }
  ),

  ex_shoulder_flexion_mob: make3Frame(
    'ex_shoulder_flexion_mob',
    'side',
    ['front_delts', 'lats'],
    ['side_delts', 'upper_back'],
    {
      j: sidePose({ head: [25, 13], sh: [26, 21], el: [36, 22], wr: [45, 22], hip: [26, 38], kn: [26, 49], an: [26, 58] }),
      arrows: [{ from: [44, 21], to: [44, 8] }],
    },
    {
      j: sidePose({ head: [25, 13], sh: [26, 20], el: [36, 13], wr: [45, 7], hip: [26, 38], kn: [26, 49], an: [26, 58] }),
      angle: { at: [26, 20], label: '165°' },
    },
    { props: ['floor', 'wall_right'] }
  ),

  ex_shoulder_ext_mob: make3Frame(
    'ex_shoulder_ext_mob',
    'side',
    ['front_delts', 'chest'],
    ['rear_delts', 'upper_back'],
    {
      j: sidePose({ head: [34, 13], sh: [34, 21], el: [31, 30], wr: [27, 38], hip: [34, 38], kn: [34, 49], an: [34, 58] }),
      arrows: [{ from: [26, 38], to: [17, 32], curved: [21, 37] }],
    },
    {
      j: sidePose({ head: [35, 13], sh: [34, 21], el: [26, 27], wr: [18, 32], hip: [34, 38], kn: [34, 49], an: [34, 58] }),
      angle: { at: [34, 21], label: '45°' },
    },
    { props: ['floor'] }
  ),

  ex_shoulder_ext_rot: make3Frame(
    'ex_shoulder_ext_rot',
    'front',
    ['rear_delts', 'upper_back'],
    ['side_delts'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 8, ely: 30, wrx: 2, wry: 31, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [36, 31], to: [48, 30] }],
    },
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 8, ely: 30, wrx: 8, wry: 31, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
        wrL: [28, 31],
        wrR: [49, 30],
      },
      angle: { at: [40, 30], label: 'ER' },
    },
    { props: ['floor', 'band_horizontal'] }
  ),

  ex_shoulder_int_rot: make3Frame(
    'ex_shoulder_int_rot',
    'front',
    ['front_delts', 'chest'],
    ['rear_delts'],
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 8, ely: 30, wrx: 16, wry: 30, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
        wrL: [28, 31],
        wrR: [49, 30],
      },
      arrows: [{ from: [48, 30], to: [33, 31] }],
    },
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 8, ely: 30, wrx: 8, wry: 31, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
        wrL: [28, 31],
        wrR: [31, 31],
      },
      angle: { at: [40, 30], label: 'IR' },
    },
    { props: ['floor', 'band_horizontal'] }
  ),

  ex_cross_body_stretch: make3Frame(
    'ex_cross_body_stretch',
    'front',
    ['rear_delts', 'side_delts'],
    ['upper_back'],
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 14, ely: 23, wrx: 20, wry: 23, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
        elR: [34, 22],
        wrR: [23, 21],
        elL: [24, 28],
        wrL: [28, 22],
      },
      arrows: [{ from: [26, 21], to: [20, 21] }],
    },
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 14, ely: 23, wrx: 20, wry: 23, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
        elR: [31, 22],
        wrR: [20, 20],
        elL: [25, 29],
        wrL: [30, 23],
      },
      angle: { at: [32, 22], label: '30s' },
    },
    { props: ['floor'] }
  ),

  ex_doorway_chest_stretch: make3Frame(
    'ex_doorway_chest_stretch',
    'front',
    ['chest', 'front_delts'],
    ['side_delts'],
    {
      j: frontPose({ hy: 14, sx: 7, sy: 22, elx: 15, ely: 23, wrx: 15, wry: 15, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [32, 23], to: [32, 29] }],
    },
    {
      j: frontPose({ hy: 15, sx: 7.5, sy: 23, elx: 15.5, ely: 23, wrx: 15.5, wry: 15, hipx: 4.5, hipy: 39, knx: 6, kny: 49, anx: 6, any: 58 }),
      angle: { at: [32, 23], label: 'Open' },
    },
    { props: ['doorway'] }
  ),

  ex_overhead_stretch: make3Frame(
    'ex_overhead_stretch',
    'front',
    ['lats', 'obliques'],
    ['side_delts', 'triceps'],
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 10, ely: 29, wrx: 10, wry: 38, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
        elR: [39, 13],
        wrR: [36, 6],
      },
      arrows: [{ from: [36, 6], to: [25, 9], curved: [30, 5] }],
    },
    {
      j: {
        ...frontPose({ hx: 29, hy: 14, sx: 7, sy: 22, elx: 10, ely: 30, wrx: 9, wry: 39, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
        shR: [37, 20],
        shL: [24, 24],
        elR: [35, 11],
        wrR: [25, 7],
      },
      angle: { at: [36, 26], label: 'Side' },
    },
    { props: ['floor'] }
  ),

  ex_thoracic_rotation: make3Frame(
    'ex_thoracic_rotation',
    'side',
    ['upper_back', 'chest'],
    ['obliques', 'front_delts'],
    {
      j: sidePose({ head: [20, 42], sh: [27, 43], el: [37, 44], wr: [46, 44], hip: [38, 45], kn: [46, 38], an: [50, 47] }),
      arrows: [{ from: [45, 42], to: [19, 25], curved: [36, 24] }],
    },
    {
      j: sidePose({ head: [20, 42], sh: [27, 43], el: [36, 44], wr: [45, 44], elOff: [-8, -14], wrOff: [-15, -20], hip: [38, 45], kn: [46, 38], an: [50, 47] }),
      angle: { at: [27, 43], label: 'Open' },
    },
    { props: ['mat'] }
  ),

  ex_thread_the_needle: make3Frame(
    'ex_thread_the_needle',
    'side',
    ['upper_back', 'rear_delts'],
    ['lats', 'lower_back'],
    {
      j: sidePose({ head: [46, 30], sh: [40, 32], el: [40, 41], wr: [40, 49], hip: [22, 33], kn: [22, 48], an: [10, 49] }),
      arrows: [{ from: [40, 41], to: [25, 48] }],
    },
    {
      j: sidePose({ head: [44, 44], sh: [38, 45], el: [31, 47], wr: [23, 49], elOff: [6, -12], wrOff: [20, -2], hip: [22, 31], kn: [22, 48], an: [10, 49] }),
      angle: { at: [34, 40], label: 'Twist' },
    },
    { props: ['mat'] }
  ),

  ex_pendulum_swing: make3Frame(
    'ex_pendulum_swing',
    'side',
    ['front_delts', 'rear_delts'],
    ['side_delts', 'upper_back'],
    {
      j: sidePose({ head: [38, 22], sh: [34, 27], el: [43, 30], wr: [49, 34], elOff: [0, 10], wrOff: [0, 20], hip: [20, 33], kn: [20, 46], an: [20, 56] }),
      orbit: { cx: 34, cy: 48, r: 5 },
      arrows: [{ from: [29, 48], to: [39, 48] }],
    },
    {
      j: sidePose({ head: [38, 22], sh: [34, 27], el: [43, 30], wr: [49, 34], elOff: [4, 9], wrOff: [8, 18], hip: [20, 33], kn: [20, 46], an: [20, 56] }),
      orbit: { cx: 34, cy: 48, r: 5 },
      angle: { at: [34, 44], label: 'Relax' },
    },
    { props: ['chair_support'] }
  ),

  // ===== FULL-BODY FLEXIBILITY & MOBILITY =====
  ex_neck_side_stretch: make3Frame(
    'ex_neck_side_stretch',
    'front',
    ['neck', 'upper_back'],
    ['side_delts'],
    {
      j: frontPose({ hy: 13, sx: 7.5, sy: 21, elx: 9.5, ely: 31, wrx: 9.5, wry: 40, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      arrows: [{ from: [32, 10], to: [25, 14] }],
    },
    {
      j: frontPose({ hx: 27, hy: 14, sx: 7.5, sy: 21, elx: 9.5, ely: 31, wrx: 9.5, wry: 40, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
      angle: { at: [32, 19], label: '20s' },
    },
    { props: ['floor'] }
  ),

  ex_cat_cow: make3Frame(
    'ex_cat_cow',
    'side',
    ['lower_back', 'upper_back'],
    ['abs', 'neck'],
    {
      j: sidePose({ head: [47, 29], sh: [41, 34], el: [41, 42], wr: [41, 50], hip: [22, 33], kn: [22, 48], an: [10, 50] }),
      arrows: [{ from: [31, 37], to: [31, 24] }],
    },
    {
      j: sidePose({ head: [46, 36], sh: [41, 30], el: [41, 40], wr: [41, 50], hip: [22, 32], kn: [22, 48], an: [10, 50] }),
      angle: { at: [32, 27], label: 'Arc' },
    },
    { props: ['mat'] }
  ),

  ex_childs_pose: make3Frame(
    'ex_childs_pose',
    'side',
    ['lats', 'lower_back'],
    ['glutes', 'front_delts'],
    {
      j: sidePose({ head: [42, 36], sh: [38, 39], el: [44, 45], wr: [50, 49], hip: [22, 40], kn: [28, 49], an: [14, 49] }),
      arrows: [{ from: [50, 49], to: [56, 49] }],
    },
    {
      j: sidePose({ head: [43, 45], sh: [39, 44], el: [47, 48], wr: [55, 49], hip: [20, 42], kn: [28, 49], an: [13, 49] }),
      angle: { at: [22, 44], label: '45s' },
    },
    { props: ['mat'] }
  ),

  ex_hip_90_90: make3Frame(
    'ex_hip_90_90',
    'front',
    ['glutes', 'hip_flexors'],
    ['quads', 'hamstrings'],
    {
      j: {
        head: [32, 18], shL: [25, 25], shR: [39, 25],
        elL: [22, 34], elR: [42, 34], wrL: [20, 44], wrR: [44, 44],
        hipL: [27, 42], hipR: [37, 42],
        knL: [18, 48], knR: [48, 44], anL: [27, 52], anR: [46, 54],
      },
      arrows: [{ from: [18, 48], to: [25, 39] }, { from: [48, 44], to: [41, 37] }],
    },
    {
      j: {
        head: [32, 18], shL: [25, 25], shR: [39, 25],
        elL: [22, 34], elR: [42, 34], wrL: [20, 44], wrR: [44, 44],
        hipL: [27, 42], hipR: [37, 42],
        knL: [16, 44], knR: [46, 48], anL: [18, 54], anR: [37, 52],
      },
      angle: { at: [18, 48], label: '90/90' },
    },
    { props: ['mat'] }
  ),

  ex_hip_flexor_stretch: make3Frame(
    'ex_hip_flexor_stretch',
    'side',
    ['hip_flexors', 'quads'],
    ['glutes', 'abs'],
    {
      j: sidePose({ head: [28, 16], sh: [28, 23], el: [31, 31], wr: [34, 37], hip: [28, 39], kn: [38, 39], an: [39, 50], knOff: [-7, 11], anOff: [-20, 11] }),
      arrows: [{ from: [28, 39], to: [36, 39] }],
    },
    {
      j: sidePose({ head: [34, 17], sh: [34, 24], el: [36, 32], wr: [39, 38], hip: [34, 40], kn: [44, 39], an: [42, 50], knOff: [-14, 10], anOff: [-26, 10] }),
      angle: { at: [34, 40], label: 'Tuck' },
    },
    { props: ['mat'] }
  ),

  ex_standing_quad_stretch: make3Frame(
    'ex_standing_quad_stretch',
    'side',
    ['quads'],
    ['hip_flexors'],
    {
      j: sidePose({ head: [32, 13], sh: [32, 21], el: [41, 23], wr: [47, 23], elOff: [-5, 10], wrOff: [-11, 17], hip: [32, 38], kn: [32, 49], an: [32, 58], knOff: [-1, 0], anOff: [-8, -9] }),
      arrows: [{ from: [24, 48], to: [25, 39] }],
    },
    {
      j: sidePose({ head: [32, 13], sh: [32, 21], el: [41, 23], wr: [47, 23], elOff: [-7, 10], wrOff: [-13, 16], hip: [32, 38], kn: [32, 49], an: [32, 58], knOff: [-2, 1], anOff: [-7, -18] }),
      angle: { at: [30, 49], label: '30s' },
    },
    { props: ['floor', 'wall_right'] }
  ),

  ex_hamstring_stretch: make3Frame(
    'ex_hamstring_stretch',
    'side',
    ['hamstrings', 'calves'],
    ['lower_back'],
    {
      j: sidePose({ head: [20, 21], sh: [20, 29], el: [26, 37], wr: [34, 42], hip: [20, 48], kn: [36, 48], an: [50, 48] }),
      arrows: [{ from: [22, 26], to: [35, 34] }],
    },
    {
      j: sidePose({ head: [34, 28], sh: [30, 35], el: [38, 41], wr: [48, 45], hip: [20, 48], kn: [36, 48], an: [50, 48] }),
      angle: { at: [20, 48], label: 'Hinge' },
    },
    { props: ['mat'] }
  ),

  ex_figure_4_stretch: make3Frame(
    'ex_figure_4_stretch',
    'side',
    ['glutes', 'hip_flexors'],
    ['hamstrings'],
    {
      j: sidePose({ head: [14, 44], sh: [20, 46], el: [27, 46], wr: [34, 44], hip: [36, 47], kn: [43, 35], an: [49, 46], knOff: [-3, -1], anOff: [-9, -11] }),
      arrows: [{ from: [43, 35], to: [35, 31] }],
    },
    {
      j: sidePose({ head: [14, 44], sh: [20, 46], el: [28, 41], wr: [36, 36], hip: [36, 47], kn: [36, 31], an: [45, 37], knOff: [-1, 3], anOff: [-11, -3] }),
      angle: { at: [36, 47], label: 'Fig-4' },
    },
    { props: ['mat'] }
  ),

  ex_calf_wall_stretch: make3Frame(
    'ex_calf_wall_stretch',
    'side',
    ['calves'],
    ['hamstrings'],
    {
      j: sidePose({ head: [34, 15], sh: [36, 23], el: [43, 25], wr: [48, 25], hip: [30, 39], kn: [37, 48], an: [39, 57], knOff: [-10, 9], anOff: [-19, 18] }),
      arrows: [{ from: [11, 56], to: [11, 58] }, { from: [36, 23], to: [44, 23] }],
    },
    {
      j: sidePose({ head: [37, 16], sh: [39, 24], el: [44, 25], wr: [48, 25], hip: [33, 40], kn: [41, 48], an: [41, 57], knOff: [-13, 9], anOff: [-22, 17] }),
      angle: { at: [14, 56], label: 'Heel' },
    },
    { props: ['floor', 'wall_right'] }
  ),

  ex_ankle_dorsiflexion: make3Frame(
    'ex_ankle_dorsiflexion',
    'side',
    ['calves'],
    ['quads'],
    {
      j: sidePose({ head: [30, 19], sh: [30, 26], el: [34, 33], wr: [38, 39], hip: [28, 41], kn: [36, 42], an: [37, 52], knOff: [-10, 10], anOff: [-21, 10] }),
      arrows: [{ from: [36, 41], to: [46, 41] }],
    },
    {
      j: sidePose({ head: [36, 20], sh: [36, 27], el: [41, 33], wr: [46, 36], hip: [33, 41], kn: [45, 42], an: [38, 52], knOff: [-15, 10], anOff: [-24, 10] }),
      angle: { at: [38, 52], label: 'DF' },
    },
    { props: ['mat', 'wall_right'] }
  ),

  ex_worlds_greatest_stretch: make3Frame(
    'ex_worlds_greatest_stretch',
    'side',
    ['hip_flexors', 'upper_back'],
    ['hamstrings', 'front_delts'],
    {
      j: sidePose({ head: [43, 31], sh: [38, 34], el: [37, 43], wr: [37, 50], hip: [23, 39], kn: [39, 39], an: [41, 50], knOff: [-12, 8], anOff: [-23, 10] }),
      arrows: [{ from: [38, 41], to: [38, 16] }],
    },
    {
      j: sidePose({ head: [43, 30], sh: [38, 33], el: [37, 42], wr: [37, 50], elOff: [1, -10], wrOff: [2, -19], hip: [23, 39], kn: [39, 39], an: [41, 50], knOff: [-12, 8], anOff: [-23, 10] }),
      angle: { at: [38, 33], label: 'Reach' },
    },
    { props: ['mat'] }
  ),

  // ===== BALANCE, STABILITY & COORDINATION =====
  ex_single_leg_stand: make3Frame(
    'ex_single_leg_stand',
    'front',
    ['glutes', 'calves'],
    ['abs', 'quads'],
    {
      j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 11, ely: 28, wrx: 14, wry: 31, hipx: 4.5, hipy: 38, knx: 4.5, kny: 49, anx: 4.5, any: 58 }),
      arrows: [{ from: [38, 56], to: [41, 44] }],
    },
    {
      j: {
        ...frontPose({ hy: 13, sx: 7, sy: 21, elx: 12, ely: 27, wrx: 16, wry: 30, hipx: 4.5, hipy: 38, knx: 4.5, kny: 49, anx: 4.5, any: 58 }),
        knR: [42, 41],
        anR: [39, 48],
      },
      angle: { at: [32, 49], label: '30s' },
    },
    { props: ['floor'] }
  ),

  ex_bird_dog: make3Frame(
    'ex_bird_dog',
    'side',
    ['lower_back', 'glutes'],
    ['abs', 'rear_delts'],
    {
      j: sidePose({ head: [47, 30], sh: [41, 33], el: [41, 42], wr: [41, 50], hip: [23, 34], kn: [23, 49], an: [11, 50] }),
      arrows: [{ from: [44, 33], to: [56, 31] }, { from: [18, 34], to: [6, 32] }],
    },
    {
      j: sidePose({ head: [47, 29], sh: [41, 32], el: [41, 42], wr: [41, 50], elOff: [9, -1], wrOff: [17, -1], hip: [23, 33], kn: [23, 49], an: [11, 50], knOff: [-9, -16], anOff: [-17, -17] }),
      angle: { at: [32, 32], label: 'Flat' },
    },
    { props: ['mat'] }
  ),

  ex_dead_bug: make3Frame(
    'ex_dead_bug',
    'side',
    ['abs'],
    ['hip_flexors', 'front_delts'],
    {
      j: sidePose({ head: [15, 45], sh: [21, 46], el: [21, 35], wr: [21, 25], hip: [38, 47], kn: [38, 35], an: [49, 35] }),
      arrows: [{ from: [20, 26], to: [8, 41] }, { from: [48, 35], to: [57, 45] }],
    },
    {
      j: sidePose({ head: [15, 45], sh: [21, 46], el: [13, 42], wr: [7, 45], elOff: [0, -11], wrOff: [0, -21], hip: [38, 47], kn: [38, 35], an: [49, 35], knOff: [10, 10], anOff: [18, 10] }),
      angle: { at: [30, 47], label: 'Brace' },
    },
    { props: ['mat'] }
  ),

  ex_y_balance_reach: make3Frame(
    'ex_y_balance_reach',
    'front',
    ['glutes', 'quads'],
    ['calves', 'abs'],
    {
      j: frontPose({ hy: 14, sx: 7, sy: 22, elx: 10, ely: 30, wrx: 6, wry: 36, hipx: 4.5, hipy: 38, knx: 4.5, kny: 49, anx: 4.5, any: 58 }),
      arrows: [{ from: [37, 56], to: [52, 56] }],
    },
    {
      j: {
        ...frontPose({ hy: 16, sx: 7, sy: 24, elx: 10, ely: 32, wrx: 6, wry: 37, hipx: 4.5, hipy: 40, knx: 4, kny: 50, anx: 4.5, any: 58 }),
        knR: [44, 49],
        anR: [53, 56],
      },
      angle: { at: [28, 50], label: 'Reach' },
    },
    { props: ['floor'] }
  ),

  ex_heel_toe_walk: make3Frame(
    'ex_heel_toe_walk',
    'side',
    ['calves', 'abs'],
    ['glutes', 'quads'],
    {
      j: sidePose({ head: [30, 13], sh: [30, 21], el: [24, 29], wr: [17, 30], elOff: [6, 0], wrOff: [13, 0], hip: [30, 38], kn: [32, 48], an: [33, 58], knOff: [-4, 10], anOff: [-9, 10] }),
      arrows: [{ from: [32, 13], to: [44, 13] }],
    },
    {
      j: sidePose({ head: [34, 13], sh: [34, 21], el: [28, 29], wr: [21, 30], elOff: [6, 0], wrOff: [13, 0], hip: [34, 38], kn: [41, 48], an: [44, 58], knOff: [-2, 10], anOff: [-7, 10] }),
      angle: { at: [38, 57], label: 'Line' },
    },
    { props: ['floor'] }
  ),

  // ===== YOGA & CONTROLLED MOVEMENT =====
  ex_downward_dog: make3Frame(
    'ex_downward_dog',
    'side',
    ['hamstrings', 'calves'],
    ['front_delts', 'upper_back'],
    {
      j: sidePose({ head: [43, 35], sh: [41, 36], el: [46, 43], wr: [52, 50], hip: [29, 25], kn: [22, 39], an: [14, 50] }),
      arrows: [{ from: [29, 26], to: [29, 16] }],
    },
    {
      j: sidePose({ head: [41, 34], sh: [39, 34], el: [46, 42], wr: [52, 50], hip: [28, 21], kn: [20, 36], an: [13, 50] }),
      angle: { at: [28, 21], label: 'Inv-V' },
    },
    { props: ['mat'] }
  ),

  ex_warrior_2: make3Frame(
    'ex_warrior_2',
    'front',
    ['quads', 'glutes'],
    ['side_delts', 'hip_flexors'],
    {
      j: frontPose({ hy: 15, sx: 7, sy: 23, elx: 16, ely: 23, wrx: 24, wry: 23, hipx: 5, hipy: 39, knx: 11, kny: 48, anx: 16, any: 58 }),
      arrows: [{ from: [12, 23], to: [6, 23] }, { from: [52, 23], to: [58, 23] }],
    },
    {
      j: {
        ...frontPose({ hy: 17, sx: 7, sy: 25, elx: 16, ely: 25, wrx: 25, wry: 25, hipx: 5, hipy: 41, knx: 13, kny: 48, anx: 17, any: 58 }),
        knR: [47, 46],
        anR: [49, 58],
        knL: [20, 49],
        anL: [13, 58],
      },
      angle: { at: [47, 46], label: '90°' },
    },
    { props: ['mat'] }
  ),

  ex_glute_bridge_pose: make3Frame(
    'ex_glute_bridge_pose',
    'side',
    ['glutes', 'hamstrings'],
    ['abs', 'lower_back'],
    {
      j: sidePose({ head: [14, 46], sh: [20, 47], el: [28, 48], wr: [36, 49], hip: [35, 48], kn: [44, 38], an: [49, 49] }),
      arrows: [{ from: [35, 47], to: [35, 34] }],
    },
    {
      j: sidePose({ head: [14, 46], sh: [20, 47], el: [28, 48], wr: [36, 49], hip: [35, 37], kn: [46, 36], an: [49, 49] }),
      angle: { at: [35, 37], label: '180°' },
    },
    { props: ['mat'] }
  ),

  ex_cobra_pose: make3Frame(
    'ex_cobra_pose',
    'side',
    ['lower_back', 'upper_back'],
    ['chest', 'abs'],
    {
      j: sidePose({ head: [47, 46], sh: [41, 47], el: [37, 43], wr: [42, 49], hip: [27, 48], kn: [18, 49], an: [9, 49] }),
      arrows: [{ from: [45, 46], to: [48, 30], curved: [49, 39] }],
    },
    {
      j: sidePose({ head: [48, 31], sh: [43, 35], el: [41, 43], wr: [43, 49], hip: [27, 48], kn: [18, 49], an: [9, 49] }),
      angle: { at: [36, 44], label: 'Lift' },
    },
    { props: ['mat'] }
  ),

  ex_supine_twist: make3Frame(
    'ex_supine_twist',
    'side',
    ['lower_back', 'upper_back'],
    ['glutes', 'obliques'],
    {
      j: sidePose({ head: [14, 45], sh: [21, 46], el: [21, 37], wr: [21, 30], hip: [37, 46], kn: [42, 34], an: [47, 44] }),
      arrows: [{ from: [42, 34], to: [46, 46] }],
    },
    {
      j: sidePose({ head: [14, 45], sh: [21, 46], el: [21, 37], wr: [21, 30], hip: [37, 47], kn: [45, 43], an: [51, 49], knOff: [0, 4], anOff: [-2, 0] }),
      angle: { at: [37, 47], label: 'Twist' },
    },
    { props: ['mat'] }
  ),

  // ===== PELVIC FLOOR TRAINING (DISCREET, EDUCATIONAL & RELAXATION-FIRST) =====
  ex_pf_awareness: make3Frame(
    'ex_pf_awareness',
    'side',
    ['pelvic_floor'],
    ['abs'],
    {
      j: sidePose({ head: [25, 22], sh: [25, 30], el: [29, 37], wr: [34, 42], hip: [25, 46], kn: [38, 45], an: [47, 52] }),
      breathWave: 'neutral',
      arrows: [{ from: [28, 47], to: [28, 41] }],
    },
    {
      j: sidePose({ head: [25, 22], sh: [25, 30], el: [29, 37], wr: [34, 42], hip: [25, 46], kn: [38, 45], an: [47, 52] }),
      breathWave: 'inhale',
      angle: { at: [25, 46], label: 'Sense' },
    },
    { props: ['mat'] }
  ),

  ex_pf_gentle_hold: make3Frame(
    'ex_pf_gentle_hold',
    'side',
    ['pelvic_floor'],
    ['abs'],
    {
      j: sidePose({ head: [14, 44], sh: [21, 46], el: [27, 47], wr: [33, 46], hip: [36, 47], kn: [44, 38], an: [50, 49] }),
      breathWave: 'exhale',
      arrows: [{ from: [36, 49], to: [36, 42] }],
    },
    {
      j: sidePose({ head: [14, 44], sh: [21, 46], el: [27, 47], wr: [33, 46], hip: [36, 47], kn: [44, 38], an: [50, 49] }),
      breathWave: 'neutral',
      angle: { at: [36, 47], label: '3–5s' },
    },
    { props: ['mat'] }
  ),

  ex_pf_quick_release: make3Frame(
    'ex_pf_quick_release',
    'front',
    ['pelvic_floor'],
    ['abs'],
    {
      j: frontPose({ hy: 18, sx: 7, sy: 26, elx: 10, ely: 35, wrx: 12, wry: 42, hipx: 5, hipy: 44, knx: 13, kny: 47, anx: 6, any: 51 }),
      breathWave: 'exhale',
      arrows: [{ from: [32, 47], to: [32, 39] }],
    },
    {
      j: frontPose({ hy: 18, sx: 7, sy: 26, elx: 10, ely: 35, wrx: 12, wry: 42, hipx: 5, hipy: 44, knx: 13, kny: 47, anx: 6, any: 51 }),
      breathWave: 'inhale',
      arrows: [{ from: [32, 39], to: [32, 47] }],
      angle: { at: [32, 44], label: 'Drop' },
    },
    { props: ['mat'] }
  ),

  ex_pf_relaxation: make3Frame(
    'ex_pf_relaxation',
    'side',
    ['pelvic_floor'],
    ['abs', 'lower_back'],
    {
      j: sidePose({ head: [14, 44], sh: [21, 46], el: [27, 44], wr: [33, 43], hip: [36, 47], kn: [44, 38], an: [50, 49] }),
      breathWave: 'inhale',
      arrows: [{ from: [36, 42], to: [36, 49] }],
    },
    {
      j: sidePose({ head: [14, 44], sh: [21, 46], el: [27, 42], wr: [33, 41], hip: [36, 47], kn: [44, 38], an: [50, 49] }),
      breathWave: 'inhale',
      angle: { at: [36, 47], label: 'Soften' },
    },
    { props: ['mat'] }
  ),

  ex_pf_breathing_coord: make3Frame(
    'ex_pf_breathing_coord',
    'side',
    ['pelvic_floor', 'abs'],
    ['lower_back'],
    {
      j: sidePose({ head: [14, 44], sh: [21, 46], el: [25, 42], wr: [27, 42], elOff: [6, 1], wrOff: [10, 0], hip: [36, 47], kn: [44, 38], an: [50, 49] }),
      breathWave: 'inhale',
      arrows: [{ from: [30, 46], to: [30, 38] }, { from: [36, 43], to: [36, 49] }],
    },
    {
      j: sidePose({ head: [14, 44], sh: [21, 46], el: [25, 42], wr: [27, 42], elOff: [6, 1], wrOff: [10, 0], hip: [36, 47], kn: [44, 38], an: [50, 49] }),
      breathWave: 'exhale',
      arrows: [{ from: [30, 38], to: [30, 46] }, { from: [36, 49], to: [36, 43] }],
      angle: { at: [33, 45], label: '4s / 6s' },
    },
    { props: ['mat'] }
  ),
};
