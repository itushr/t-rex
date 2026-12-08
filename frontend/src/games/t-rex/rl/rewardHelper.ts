import type { DinoAction, RLConfig } from "./types";
import type { DinoRLState } from "./state";

const SAFE_TTI_FRAMES = 25;
const MID_BIRD_LATE_TTI_FRAMES = 12;

export function calcCrashPenalty(cfg: RLConfig): number {
  return cfg.enabledRewards.crash_penalty ? Number(cfg.rewards.crash_penalty ?? -1.0) : 0;
}

export function calcStepReward(
  prevState: DinoRLState,
  action: DinoAction,
  nextState: DinoRLState,
  clearedCount: number,
  cfg: RLConfig
): number {
  const { rewards, enabledRewards } = cfg;

  // Terminal crash strictly overrides all other step terms
  if (nextState.crashed) {
    return calcCrashPenalty(cfg);
  }

  let reward = 0;

  // 1. Survival tick (+0.015 per non-terminal 50ms RL step)
  if (enabledRewards.survive) {
    reward += Number(rewards.survive ?? 0.015);
  }

  // 2. Obstacle cleared (+0.35 when trailing edge crosses behind x = 50)
  if (clearedCount > 0 && enabledRewards.clear_obstacle) {
    reward += clearedCount * Number(rewards.clear_obstacle ?? 0.35);
  }

  // 3. Action shaping based on previous decision state
  const threat = prevState.threat;
  const isSafe = !threat || (threat.tti > SAFE_TTI_FRAMES && threat.distFromDino > 0);

  if (!prevState.jumping) {
    if (action === "jump") {
      const isHighBird = threat?.type === "PTERODACTYL" && threat.y === 50;
      const isTooLateMidBird =
        threat?.type === "PTERODACTYL" &&
        threat.y === 75 &&
        threat.tti <= MID_BIRD_LATE_TTI_FRAMES;

      if ((isSafe || isHighBird || isTooLateMidBird) && enabledRewards.wasted_jump) {
        reward += Number(rewards.wasted_jump ?? -0.05);
      }
    } else if (action === "duck") {
      const isGroundObstacle = Boolean(
        threat && (threat.y === 90 || threat.y === 100 || threat.y === 105)
      );

      if ((isSafe || isGroundObstacle) && enabledRewards.wrong_duck) {
        reward += Number(rewards.wrong_duck ?? -0.03);
      }
    }
  } else {
    if (action === "jump" && enabledRewards.redundant_air_jump) {
      reward += Number(rewards.redundant_air_jump ?? -0.02);
    } else if (action === "duck" && enabledRewards.air_speed_drop) {
      reward += Number(rewards.air_speed_drop ?? 0.0);
    }
  }

  return Number(reward.toFixed(5));
}
