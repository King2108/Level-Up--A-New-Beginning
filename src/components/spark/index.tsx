import React from 'react';
import type { DailySparkEntry } from '../../data/dailySparkQuotes';
import type { SceneRenderProps } from './sceneShared';
import {
  SceneActionsIntroducePotential,
  SceneBuildStaircase,
  SceneCrackAndGold,
  SceneDeepRootsWisdom,
  SceneFutureReflection,
  SceneHourglassGold,
  SceneKeepPromisesSeal,
  SceneLayOneBrick,
  SceneNegotiatingWithWork,
  SceneQuietResultsReveal,
  SceneSteelTempered,
  SceneStopAdmiringEarn,
  SceneSummitHorizon,
  SceneTiredStartingOver,
  SceneVanishingTomorrows,
} from './scenesPartA';
import {
  SceneBridgeTheGap,
  SceneChiselMarble,
  SceneCompassOverNoise,
  SceneCrownInDark,
  SceneExcusesExplain,
  SceneLaunchIgnition,
  SceneNoApplauseWalk,
  SceneOnePercentStairs,
  SceneRivalInMirror,
  SceneSecondWindDawn,
  SceneShowUpTorch,
  SceneStandardsDoor,
  SceneStillWaterClarity,
  SceneSunsetNoRefunds,
  SceneUnshakeablePendulum,
} from './scenesPartB';

export const SPARK_SCENE_REGISTRY: Record<string, React.FC<SceneRenderProps>> = {
  build_staircase: SceneBuildStaircase,
  vanishing_tomorrows: SceneVanishingTomorrows,
  future_reflection: SceneFutureReflection,
  quiet_results_reveal: SceneQuietResultsReveal,
  actions_introduce_potential: SceneActionsIntroducePotential,
  tired_starting_over: SceneTiredStartingOver,
  lay_one_brick: SceneLayOneBrick,
  crack_and_gold: SceneCrackAndGold,
  summit_horizon: SceneSummitHorizon,
  deep_roots_wisdom: SceneDeepRootsWisdom,
  stop_admiring_earn: SceneStopAdmiringEarn,
  negotiating_with_work: SceneNegotiatingWithWork,
  keep_promises_seal: SceneKeepPromisesSeal,
  hourglass_gold: SceneHourglassGold,
  steel_tempered: SceneSteelTempered,
  show_up_torch: SceneShowUpTorch,
  still_water_clarity: SceneStillWaterClarity,
  bridge_the_gap: SceneBridgeTheGap,
  compass_over_noise: SceneCompassOverNoise,
  crown_in_dark: SceneCrownInDark,
  excuses_explain: SceneExcusesExplain,
  chisel_marble: SceneChiselMarble,
  rival_in_mirror: SceneRivalInMirror,
  standards_door: SceneStandardsDoor,
  unshakeable_pendulum: SceneUnshakeablePendulum,
  second_wind_dawn: SceneSecondWindDawn,
  sunset_no_refunds: SceneSunsetNoRefunds,
  one_percent_stairs: SceneOnePercentStairs,
  no_applause_walk: SceneNoApplauseWalk,
  launch_ignition: SceneLaunchIgnition,
};

export const SPARK_SCENE_KEYS = Object.keys(SPARK_SCENE_REGISTRY);

export const DedicatedSparkScene: React.FC<{
  entry: DailySparkEntry;
  uid: string;
  vivid: boolean;
}> = ({ entry, uid, vivid }) => {
  const Scene = SPARK_SCENE_REGISTRY[entry.sceneKey];
  if (!Scene) {
    return null;
  }
  return (
    <Scene
      palette={entry.palette}
      uid={uid}
      vivid={vivid}
      durationSec={entry.storyboard.durationSec}
    />
  );
};
