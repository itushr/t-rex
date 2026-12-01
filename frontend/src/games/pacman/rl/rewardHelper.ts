import type { PacmanRLAction, PacmanRLConfig } from "./types";
import type { PacmanRLState } from "./state";

export function calcPacmanStepReward(
  prevState: PacmanRLState,
  action: PacmanRLAction,
  nextState: PacmanRLState,
  scoreDelta: number,
  cfg: PacmanRLConfig
): number {
  const { rewards, enabledRewards } = cfg;
  let r = enabledRewards.survive ? rewards.survive : 0.05;

  // 1. Pellets / Energizers / Ghost Consumption
  if (scoreDelta >= 200 && enabledRewards.eat_ghost) {
    r += rewards.eat_ghost;
  } else if (scoreDelta >= 50 && enabledRewards.eat_energizer) {
    r += rewards.eat_energizer;
  } else if (
    (scoreDelta >= 10 || nextState.pellets_remaining < prevState.pellets_remaining) &&
    enabledRewards.eat_pellet
  ) {
    r += rewards.eat_pellet;
  }

  // 2. Wall Collision Check (attempting an invalid direction)
  const bumpedWall =
    (action === "up" && !prevState.legal_up) ||
    (action === "down" && !prevState.legal_down) ||
    (action === "left" && !prevState.legal_left) ||
    (action === "right" && !prevState.legal_right);

  if (bumpedWall && enabledRewards.wall_bump) {
    r += rewards.wall_bump;
  }

  // 3. Ghost Danger Avoidance & Evasion
  if (prevState.ghost_dist !== "safe" && enabledRewards.danger_proximity) {
    if (action === prevState.ghost_dir) {
      r += rewards.danger_proximity;
    } else if (nextState.ghost_dist_raw > prevState.ghost_dist_raw) {
      r += 0.30;
    }
  }

  // 4. Food Seeking (reward shaping when not in immediate danger)
  if (enabledRewards.move_toward_food && prevState.ghost_dist === "safe") {
    if (nextState.food_dist_raw < prevState.food_dist_raw) {
      r += rewards.move_toward_food;
    } else if (nextState.food_dist_raw > prevState.food_dist_raw) {
      r -= rewards.move_toward_food * 0.5;
    }
  }

  return Number(r.toFixed(4));
}

export function calcPacmanDeathPenalty(cfg: PacmanRLConfig): number {
  return cfg.enabledRewards.ghost_penalty ? cfg.rewards.ghost_penalty : -20.0;
}
