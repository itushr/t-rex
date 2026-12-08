import type { DinoAction, RLConfig } from "./types";
import type { DinoRLState } from "./state";

export function calcCrashPenalty(cfg: RLConfig): number {
  return cfg.enabledRewards.crash_penalty ? Number(cfg.rewards.crash_penalty ?? -10.0) : 0;
}

export function calcStepReward(
  _prevState: DinoRLState,
  action: DinoAction,
  nextState: DinoRLState,
  clearedCount: number,
  cfg: RLConfig
): number {
  const { rewards, enabledRewards } = cfg;

  if (nextState.crashed) {
    return calcCrashPenalty(cfg);
  }

  let reward = 0;

  // Alive frame reward (0.0 by default to prevent premature jump reward hacking)
  if (enabledRewards.survive) {
    reward += Number(rewards.survive ?? 0.0);
  }

  // Primary progress signal when obstacle trailing edge passes behind dino
  if (clearedCount > 0 && enabledRewards.clear_obstacle) {
    reward += clearedCount * Number(rewards.clear_obstacle ?? 1.0);
  }

  // Small energy cost on JUMP or DUCK to favor NOOP when safe
  if ((action === "jump" || action === "duck") && enabledRewards.action_cost) {
    reward += Number(rewards.action_cost ?? -0.02);
  }

  return Number(reward.toFixed(5));
}
