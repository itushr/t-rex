import type { RefObject } from "react";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type { WasmRLAgentInstance } from "../../components/modules/modelTypes";
import type { StepPredictionSnapshot } from "./visualizerTypes";

const FRAME_MS = 1000 / 60;

export function readEpisodeScore(game: WasmGameInstance, fallback: number): number {
  const obsScore = game.observations.score;
  if (typeof obsScore === "number" && Number.isFinite(obsScore)) return obsScore > 0 ? obsScore : fallback;
  return Number.isFinite(game.totalReward) ? Number(game.totalReward.toFixed(2)) : fallback;
}

/** Steps exact 1x 60fps physics & reward frames for one RL decision interval (`tickMs`). */
export function advanceVirtualTick(game: WasmGameInstance, tickMs: number): void {
  const speed = Math.max(0.1, Number(game.settings.speed) || 1);
  let remaining = tickMs;
  while (remaining > 1e-3 && game.lifecycle.status() === "playing") {
    const simSlice = Math.min(FRAME_MS, remaining);
    let rawDt = simSlice / speed;
    while (rawDt > 1e-3 && game.lifecycle.status() === "playing") {
      const chunk = Math.min(100, rawDt);
      game.lifecycle.step(chunk);
      rawDt -= chunk;
    }
    remaining -= simSlice;
  }
}

export interface PrevStepState {
  state: string;
  action: string;
}

/** Runs one RL decision step. Returns true if paused for step-by-step inspection. */
export function runRLDecisionStep(
  game: WasmGameInstance,
  agent: WasmRLAgentInstance,
  actions: readonly string[],
  prevRef: RefObject<PrevStepState | null>,
  lastPredictionRef: RefObject<StepPredictionSnapshot | null>,
  pausePerPrediction: boolean
): boolean {
  const currState = game.stateKey();
  const rawValid = game.controls.validActions();
  const filtered = actions.length > 0 ? rawValid.filter((x) => actions.includes(x)) : rawValid;
  const validActions = filtered.length > 0 ? filtered : [...actions];

  if (prevRef.current) {
    agent.recordStep({
      state: prevRef.current.state,
      action: prevRef.current.action,
      reward: game.consumeReward(),
      nextState: currState,
      nextValidActions: validActions,
      done: false,
    });
    if (pausePerPrediction) {
      prevRef.current = null;
      game.lifecycle.pause();
      return true;
    }
  }

  const action = agent.selectAction(currState, validActions);
  lastPredictionRef.current = {
    stateKey: currState,
    predictedAction: agent.getLastPredictedAction() ?? action,
    executedAction: action,
  };
  game.controls.action(action, true);
  prevRef.current = { state: currState, action };
  return false;
}
