import type { PacmanRLAction, PacmanRLConfig } from "./types";
import type { PacmanRLState } from "./state";

const DANGER_RADIUS = 3.0;

export function calcPacmanStepReward(
  prevState: PacmanRLState,
  action: PacmanRLAction,
  nextState: PacmanRLState,
  scoreDelta: number,
  cfg: PacmanRLConfig,
  episodeCtx: Record<string, any> = {}
): number {
  const { rewards, enabledRewards } = cfg;

  // Rule 8: Terminal events (death / life loss / level completion) take strict precedence.
  const lostLife = nextState.lives_raw < prevState.lives_raw;
  if (nextState.is_dead || lostLife) {
    return enabledRewards.death_penalty ? rewards.death_penalty : -100;
  }
  if (nextState.is_level_complete || nextState.level_raw > prevState.level_raw) {
    return enabledRewards.complete_level ? rewards.complete_level : 200;
  }

  let reward = 0;

  // Rule 2: Track collected pellet coordinates so no pellet is rewarded twice.
  const rewardedNormal: Set<string> =
    episodeCtx.rewardedNormalKeys instanceof Set
      ? episodeCtx.rewardedNormalKeys
      : (episodeCtx.rewardedNormalKeys = new Set<string>());
  const rewardedPower: Set<string> =
    episodeCtx.rewardedPowerKeys instanceof Set
      ? episodeCtx.rewardedPowerKeys
      : (episodeCtx.rewardedPowerKeys = new Set<string>());

  const nextNormalSet = new Set(nextState.active_normal_keys);
  const nextPowerSet = new Set(nextState.active_power_keys);

  let collectedNormal = 0;
  for (const key of prevState.active_normal_keys) {
    if (!nextNormalSet.has(key) && !rewardedNormal.has(key)) {
      rewardedNormal.add(key);
      collectedNormal += 1;
    }
  }

  let collectedPower = 0;
  for (const key of prevState.active_power_keys) {
    if (!nextPowerSet.has(key) && !rewardedPower.has(key)) {
      rewardedPower.add(key);
      collectedPower += 1;
    }
  }

  if (collectedNormal > 0 && enabledRewards.collect_pellet) {
    reward += collectedNormal * rewards.collect_pellet;
  }
  if (collectedPower > 0 && enabledRewards.collect_power_pellet) {
    reward += collectedPower * rewards.collect_power_pellet;
  }

  // Eat vulnerable ghost: verify state transition from frightened (1) -> eaten (-1)
  // or combo score event while a ghost was frightened.
  let ghostsEaten = 0;
  for (let i = 0; i < nextState.ghost_states.length; i++) {
    if (prevState.ghost_states[i] === 1 && nextState.ghost_states[i] === -1) {
      ghostsEaten += 1;
    }
  }
  if (ghostsEaten === 0 && scoreDelta >= 200 && prevState.ghost_states.some((s) => s === 1)) {
    ghostsEaten = 1;
  }
  if (ghostsEaten > 0 && enabledRewards.eat_ghost) {
    reward += ghostsEaten * rewards.eat_ghost;
  }

  // Rule 3: Wall collision penalty (penalize invalid move into wall, avoid repeated same-wall spam)
  const bumpedWall =
    (action === "up" && !prevState.legal_up) ||
    (action === "down" && !prevState.legal_down) ||
    (action === "left" && !prevState.legal_left) ||
    (action === "right" && !prevState.legal_right);

  const wallBumpKey = `${prevState.col},${prevState.row},${action}`;
  if (bumpedWall) {
    if (enabledRewards.wall_collision && episodeCtx.lastWallBumpKey !== wallBumpKey) {
      reward += rewards.wall_collision;
    }
    episodeCtx.lastWallBumpKey = wallBumpKey;
  } else if (prevState.col !== nextState.col || prevState.row !== nextState.row) {
    episodeCtx.lastWallBumpKey = null;
  }

  // Unnecessary stationary penalty (check actual pixel displacement so smooth intra-tile travel is not penalized)
  const pixelMoved = Math.hypot(nextState.px - prevState.px, nextState.py - prevState.py);
  const tileChanged = nextState.col !== prevState.col || nextState.row !== prevState.row;
  const collectedAnything = collectedNormal > 0 || collectedPower > 0 || ghostsEaten > 0;
  if (!bumpedWall && !tileChanged && !collectedAnything && pixelMoved < 0.5 && enabledRewards.stationary) {
    reward += rewards.stationary;
  }

  // Rule 6: Detect immediate back-and-forth tile oscillation without collecting anything
  const currentTileKey = `${nextState.col},${nextState.row}`;
  const prevTileKey = `${prevState.col},${prevState.row}`;
  if (collectedAnything) {
    episodeCtx.lastDistinctTileKey = currentTileKey;
    episodeCtx.prevDistinctTileKey = null;
  }

  let isOscillating = false;
  if (tileChanged && !collectedAnything) {
    if (
      episodeCtx.prevDistinctTileKey &&
      currentTileKey === episodeCtx.prevDistinctTileKey
    ) {
      isOscillating = true;
    }
    episodeCtx.prevDistinctTileKey = prevTileKey;
    episodeCtx.lastDistinctTileKey = currentTileKey;
  }

  // Rule 3C & 3D: Ghost interaction (only penalize non-vulnerable ghosts; encourage chasing vulnerable ghosts)
  const prevDanger = prevState.nearest_danger_ghost_dist;
  const nextDanger = nextState.nearest_danger_ghost_dist;
  if (Number.isFinite(prevDanger) && prevDanger <= DANGER_RADIUS) {
    if (Number.isFinite(nextDanger) && nextDanger > prevDanger && !isOscillating) {
      if (enabledRewards.escape_ghost) reward += rewards.escape_ghost;
    } else if (enabledRewards.danger_proximity) {
      reward += rewards.danger_proximity;
    }
  } else if (Number.isFinite(nextDanger) && nextDanger <= DANGER_RADIUS && enabledRewards.danger_proximity) {
    reward += rewards.danger_proximity;
  }

  const prevVuln = prevState.nearest_vuln_ghost_dist;
  const nextVuln = nextState.nearest_vuln_ghost_dist;
  if (
    Number.isFinite(prevVuln) &&
    Number.isFinite(nextVuln) &&
    prevDanger > DANGER_RADIUS &&
    nextDanger > DANGER_RADIUS &&
    nextVuln < prevVuln &&
    !isOscillating &&
    ghostsEaten === 0 &&
    enabledRewards.approach_vulnerable_ghost
  ) {
    reward += rewards.approach_vulnerable_ghost;
  }

  // Rules 4, 5, 6, 7: Nearest reachable pellet BFS distance shaping (prioritize actual collection)
  if (!collectedAnything && tileChanged) {
    const prevBfs = prevState.nearest_pellet_bfs_dist;
    const nextBfs = nextState.nearest_pellet_bfs_dist;
    const sameTarget =
      prevState.nearest_pellet_key &&
      prevState.nearest_pellet_key === nextState.nearest_pellet_key;

    if (prevBfs >= 0 && nextBfs >= 0 && sameTarget) {
      if (nextBfs < prevBfs && !isOscillating && enabledRewards.move_closer_pellet) {
        reward += rewards.move_closer_pellet;
      } else if (nextBfs > prevBfs && enabledRewards.move_farther_pellet) {
        reward += rewards.move_farther_pellet;
      }
    }
  }

  return Number(reward.toFixed(4));
}

export function calcPacmanDeathPenalty(cfg: PacmanRLConfig): number {
  return cfg.enabledRewards.death_penalty ? cfg.rewards.death_penalty : -100;
}

export function calcPacmanTerminalReward(
  episodeCtx: Record<string, any>,
  cfg: PacmanRLConfig
): number {
  if (episodeCtx?.levelCompleted) {
    return cfg.enabledRewards.complete_level ? cfg.rewards.complete_level : 200;
  }
  if (episodeCtx?.maxStepsReached) {
    return 0;
  }
  return calcPacmanDeathPenalty(cfg);
}
