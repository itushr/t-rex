import {
  PACMAN_CHASE_TILES,
  PACMAN_DANGER_TILES,
} from "./constants";
import type {
  PacmanRLAction,
  PacmanRLConfig,
  PacmanRewardConfig,
} from "./types";
import type { PacmanRLState } from "./state";

const OPPOSITE_ACTION: Record<PacmanRLAction, PacmanRLAction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

function resolveRewardCfg<T extends object>(
  cfg: { rewards?: T; enabledRewards?: Partial<Record<keyof T, boolean>> } | T | any
): {
  rewards: T;
  isEnabled: (key: keyof T) => boolean;
} {
  const rewards: T = cfg?.rewards ?? cfg;
  const enabled: Partial<Record<keyof T, boolean>> = cfg?.enabledRewards ?? {};
  return {
    rewards,
    isEnabled: (key) => enabled[key] !== false,
  };
}

function countNewlyCollected(
  prevKeys: Set<string> | undefined,
  nextKeys: Set<string> | undefined,
  rewardedSet: Set<string>
): number {
  if (!prevKeys || !nextKeys) return 0;
  let count = 0;
  prevKeys.forEach((key) => {
    if (!nextKeys.has(key) && !rewardedSet.has(key)) {
      rewardedSet.add(key);
      count++;
    }
  });
  return count;
}

function countNewlyEatenGhosts(prevStates: number[], nextStates: number[]): number {
  let ghostsEaten = 0;
  for (let i = 0; i < nextStates.length; i++) {
    if (prevStates[i] !== -1 && nextStates[i] === -1) {
      ghostsEaten++;
    }
  }
  return ghostsEaten;
}

function isLevelWon(prevState: PacmanRLState, nextState: PacmanRLState): boolean {
  return (
    nextState.is_level_complete ||
    nextState.level_raw > prevState.level_raw ||
    (prevState.active_normal_keys.size + prevState.active_power_keys.size > 0 &&
      nextState.active_normal_keys.size === 0 &&
      nextState.active_power_keys.size === 0 &&
      !nextState.is_dead)
  );
}

function isActionBlocked(state: PacmanRLState, action: PacmanRLAction): boolean {
  if (action === "up") return !state.legal_up;
  if (action === "down") return !state.legal_down;
  if (action === "left") return !state.legal_left;
  return !state.legal_right;
}

function collectStepEvents(
  prevState: PacmanRLState,
  nextState: PacmanRLState,
  episodeCtx: Record<string, any>
) {
  const rewardedNormal: Set<string> = episodeCtx.rewardedNormalKeys || new Set<string>();
  const rewardedPower: Set<string> = episodeCtx.rewardedPowerKeys || new Set<string>();
  episodeCtx.rewardedNormalKeys = rewardedNormal;
  episodeCtx.rewardedPowerKeys = rewardedPower;

  const wonLevel = isLevelWon(prevState, nextState);
  if (wonLevel) {
    episodeCtx.levelCompleted = true;
  }

  return {
    wonLevel,
    pelletsEaten: countNewlyCollected(
      prevState.active_normal_keys,
      nextState.active_normal_keys,
      rewardedNormal
    ),
    powerEaten: countNewlyCollected(
      prevState.active_power_keys,
      nextState.active_power_keys,
      rewardedPower
    ),
    ghostsEaten: countNewlyEatenGhosts(prevState.ghost_states, nextState.ghost_states),
  };
}

export interface PacmanStepEventTotals {
  wonLevel: boolean;
  died: boolean;
  pelletsEaten: number;
  powerEaten: number;
  ghostsEaten: number;
  wasBlocked?: boolean;
}

function computePacmanRewardFromEvents(
  prevState: PacmanRLState,
  action: PacmanRLAction,
  nextState: PacmanRLState,
  events: PacmanStepEventTotals,
  episodeCtx: Record<string, any>,
  cfg: PacmanRLConfig | PacmanRewardConfig | any
): number {
  const { rewards, isEnabled } = resolveRewardCfg<PacmanRewardConfig>(cfg);
  const { wonLevel, died, pelletsEaten, powerEaten, ghostsEaten, wasBlocked } = events;

  let reward = 0;

  if (ghostsEaten > 0 && isEnabled("eat_ghost")) {
    reward += ghostsEaten * Number(rewards.eat_ghost ?? 2.0);
  }
  if (powerEaten > 0 && isEnabled("collect_power_pellet")) {
    reward += powerEaten * Number(rewards.collect_power_pellet ?? 0.8);
  }
  if (pelletsEaten > 0 && isEnabled("collect_pellet")) {
    reward += pelletsEaten * Number(rewards.collect_pellet ?? 0.5);
  }

  if (died) {
    if (isEnabled("death_penalty")) {
      reward += Number(rewards.death_penalty ?? -10.0);
    }
    episodeCtx.lastDecisionAction = action;
    return Number(reward.toFixed(5));
  }

  if (wonLevel && isEnabled("complete_level")) {
    reward += Number(rewards.complete_level ?? 10.0);
  }

  const prevLethal = prevState.nearest_lethal_ghost_bfs ?? 999;
  const nextLethal = nextState.nearest_lethal_ghost_bfs ?? 999;
  const inDanger = prevLethal <= PACMAN_DANGER_TILES || nextLethal <= PACMAN_DANGER_TILES;
  const isSafe = prevLethal > PACMAN_DANGER_TILES && nextLethal > PACMAN_DANGER_TILES;

  // Normal ghost distance shaping inside D_danger (skip delta if power pellet just scared ghosts)
  if (inDanger && powerEaten === 0) {
    if (nextLethal < prevLethal && nextLethal <= PACMAN_DANGER_TILES) {
      if (isEnabled("normal_ghost_closer")) {
        reward += Number(rewards.normal_ghost_closer ?? -0.04);
      }
    } else if (nextLethal > prevLethal && prevLethal <= PACMAN_DANGER_TILES) {
      if (isEnabled("normal_ghost_farther")) {
        reward += Number(rewards.normal_ghost_farther ?? 0.02);
      }
    }
  }

  // Closest egg distance shaping when safe (skip on steps that just ate an egg so target switches aren't penalized)
  const prevEgg = prevState.closest_egg_bfs ?? 999;
  const nextEgg = nextState.closest_egg_bfs ?? 999;
  if (isSafe && pelletsEaten === 0 && powerEaten === 0 && prevEgg < 999 && nextEgg < 999) {
    if (nextEgg < prevEgg && isEnabled("egg_closer")) {
      reward += Number(rewards.egg_closer ?? 0.02);
    } else if (nextEgg > prevEgg && isEnabled("egg_farther")) {
      reward += Number(rewards.egg_farther ?? -0.02);
    }
  }

  // Scared ghost pursuit inside D_chase
  const prevScared = prevState.nearest_scared_ghost_bfs ?? 999;
  const nextScared = nextState.nearest_scared_ghost_bfs ?? 999;
  if (
    ghostsEaten === 0 &&
    prevScared < 999 &&
    nextScared < 999 &&
    nextScared <= PACMAN_CHASE_TILES &&
    nextScared < prevScared &&
    isEnabled("scared_ghost_closer")
  ) {
    reward += Number(rewards.scared_ghost_closer ?? 0.03);
  }

  // Time / living, wall-bump, and reversal penalties apply once per macro-step
  if (!wonLevel) {
    if (isEnabled("living_step")) {
      reward += Number(rewards.living_step ?? -0.01);
    }

    const stayedStill = Math.hypot(nextState.px - prevState.px, nextState.py - prevState.py) < 0.5;
    if ((wasBlocked || isActionBlocked(prevState, action) || stayedStill) && isEnabled("wall_collision")) {
      reward += Number(rewards.wall_collision ?? -0.05);
    }

    const prevDecisionAction = episodeCtx.lastDecisionAction as PacmanRLAction | undefined;
    if (
      prevDecisionAction &&
      OPPOSITE_ACTION[prevDecisionAction] === action &&
      isSafe &&
      pelletsEaten === 0 &&
      powerEaten === 0 &&
      isEnabled("reverse_penalty")
    ) {
      reward += Number(rewards.reverse_penalty ?? -0.03);
    }
  }

  episodeCtx.lastDecisionAction = action;
  return Number(reward.toFixed(5));
}

/**
 * Common Pac-Man RL reward policy shared across all RL models (Q-Learning, DQN, etc.),
 * combining terminal anchors, collection rewards, BFS distance-based egg shaping,
 * danger-zone ghost evasion, scared ghost pursuit, living penalty, wall-bump penalty,
 * and anti-jitter shaping.
 */
export function scorePacmanStep(
  _score: number,
  prevState: PacmanRLState,
  action: PacmanRLAction,
  nextState: PacmanRLState,
  episodeCtx: Record<string, any>,
  cfg: PacmanRLConfig | PacmanRewardConfig | any
): number {
  const died = Boolean(nextState.is_dead || nextState.lives_raw < prevState.lives_raw);
  const events = collectStepEvents(prevState, nextState, episodeCtx);
  return computePacmanRewardFromEvents(
    prevState,
    action,
    nextState,
    { ...events, died },
    episodeCtx,
    cfg
  );
}

/**
 * Macro-step reward helper using sub-tick accumulated egg/ghost/terminal counts
 * while applying living_step (-0.01) and reverse_penalty (-0.03) once per macro-step.
 */
export function scorePacmanMacroStep(
  prevState: PacmanRLState,
  action: PacmanRLAction,
  nextState: PacmanRLState,
  events: PacmanStepEventTotals,
  episodeCtx: Record<string, any>,
  cfg: PacmanRLConfig | PacmanRewardConfig | any
): number {
  return computePacmanRewardFromEvents(prevState, action, nextState, events, episodeCtx, cfg);
}

export function calcPacmanDeathPenalty(
  cfg: PacmanRLConfig | PacmanRewardConfig | any
): number {
  const { rewards, isEnabled } = resolveRewardCfg<PacmanRewardConfig>(cfg);
  return isEnabled("death_penalty") ? Number(rewards.death_penalty ?? -10.0) : 0;
}

export function calcPacmanTerminalReward(
  episodeCtx: Record<string, any>,
  cfg: PacmanRLConfig | PacmanRewardConfig | any
): number {
  if (episodeCtx?.levelCompleted || episodeCtx?.terminalRecorded) {
    return 0; // already credited in step / macro-step when terminal triggered
  }
  return calcPacmanDeathPenalty(cfg);
}
