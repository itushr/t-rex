import type { PacmanRLAction, PacmanRLConfig, PacmanRewardConfig } from "./types";
import type { PacmanRLState } from "./state";

const OPPOSITE_ACTION: Record<PacmanRLAction, PacmanRLAction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

function resolveRewardCfg(cfg: PacmanRLConfig | PacmanRewardConfig | any): {
  rewards: PacmanRewardConfig;
  isEnabled: (key: keyof PacmanRewardConfig) => boolean;
} {
  const rewards: PacmanRewardConfig = cfg?.rewards ?? cfg;
  const enabled: Partial<Record<keyof PacmanRewardConfig, boolean>> = cfg?.enabledRewards ?? {};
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

function isActionBlocked(state: PacmanRLState, action: PacmanRLAction): boolean {
  if (action === "up") return !state.legal_up;
  if (action === "down") return !state.legal_down;
  if (action === "left") return !state.legal_left;
  return !state.legal_right;
}

export function scorePacmanStep(
  _score: number,
  prevState: PacmanRLState,
  action: PacmanRLAction,
  nextState: PacmanRLState,
  episodeCtx: Record<string, any>,
  cfg: PacmanRLConfig | PacmanRewardConfig | any
): number {
  const { rewards, isEnabled } = resolveRewardCfg(cfg);

  const wonLevel =
    nextState.is_level_complete ||
    nextState.level_raw > prevState.level_raw ||
    (prevState.active_normal_keys.size + prevState.active_power_keys.size > 0 &&
      nextState.active_normal_keys.size === 0 &&
      nextState.active_power_keys.size === 0 &&
      !nextState.is_dead);

  if (nextState.is_dead || nextState.lives_raw < prevState.lives_raw) {
    return isEnabled("death_penalty") ? Number(rewards.death_penalty ?? -20.0) : 0;
  }

  let reward = 0;
  let ateSomething = false;

  if (wonLevel) {
    episodeCtx.levelCompleted = true;
    if (isEnabled("complete_level")) {
      reward += Number(rewards.complete_level ?? 20.0);
    }
    ateSomething = true;
  }

  const rewardedNormal: Set<string> = episodeCtx.rewardedNormalKeys || new Set<string>();
  const rewardedPower: Set<string> = episodeCtx.rewardedPowerKeys || new Set<string>();
  episodeCtx.rewardedNormalKeys = rewardedNormal;
  episodeCtx.rewardedPowerKeys = rewardedPower;

  const pelletsEaten = countNewlyCollected(
    prevState.active_normal_keys,
    nextState.active_normal_keys,
    rewardedNormal
  );
  if (pelletsEaten > 0) {
    if (isEnabled("collect_pellet")) {
      reward += pelletsEaten * Number(rewards.collect_pellet ?? 1.0);
    }
    ateSomething = true;
  }

  const powerEaten = countNewlyCollected(
    prevState.active_power_keys,
    nextState.active_power_keys,
    rewardedPower
  );
  if (powerEaten > 0) {
    if (isEnabled("collect_power_pellet")) {
      reward += powerEaten * Number(rewards.collect_power_pellet ?? 2.0);
    }
    ateSomething = true;
  }

  let ghostsEaten = 0;
  for (let i = 0; i < nextState.ghost_states.length; i++) {
    if (prevState.ghost_states[i] !== -1 && nextState.ghost_states[i] === -1) {
      ghostsEaten++;
    }
  }
  if (ghostsEaten > 0) {
    if (isEnabled("eat_ghost")) {
      reward += ghostsEaten * Number(rewards.eat_ghost ?? 5.0);
    }
    ateSomething = true;
  }

  if (!ateSomething && isEnabled("empty_step")) {
    reward += Number(rewards.empty_step ?? -0.05);
  }

  // Anti-oscillation: penalize immediate 180-degree reversals when no lethal ghost is within 2 tiles
  const prevDecisionAction = episodeCtx.lastDecisionAction as PacmanRLAction | undefined;
  const closestLethalDist = Math.min(
    prevState.nearest_lethal_ghost_bfs ?? 999,
    nextState.nearest_lethal_ghost_bfs ?? 999
  );
  if (
    prevDecisionAction &&
    OPPOSITE_ACTION[prevDecisionAction] === action &&
    closestLethalDist > 2 &&
    isEnabled("reverse_penalty")
  ) {
    reward += Number(rewards.reverse_penalty ?? -0.1);
  }

  // Fallback penalty if an illegal/wall action is ever taken unmasked
  const stayedStill = Math.hypot(nextState.px - prevState.px, nextState.py - prevState.py) < 0.5;
  if (isActionBlocked(prevState, action) && stayedStill && isEnabled("wall_collision")) {
    reward += Number(rewards.wall_collision ?? -0.5);
  }

  episodeCtx.lastDecisionAction = action;
  return Number(reward.toFixed(5));
}

export function calcPacmanDeathPenalty(cfg: PacmanRLConfig | PacmanRewardConfig | any): number {
  const { rewards, isEnabled } = resolveRewardCfg(cfg);
  return isEnabled("death_penalty") ? Number(rewards.death_penalty ?? -20.0) : 0;
}

export function calcPacmanTerminalReward(
  episodeCtx: Record<string, any>,
  cfg: PacmanRLConfig | PacmanRewardConfig | any
): number {
  if (episodeCtx?.levelCompleted) {
    return 0; // already credited in scorePacmanStep when wonLevel triggered
  }
  return calcPacmanDeathPenalty(cfg);
}
