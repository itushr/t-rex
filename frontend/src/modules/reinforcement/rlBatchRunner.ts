import type { RefObject } from "react";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type { WasmRLAgentInstance } from "../../components/modules/modelTypes";
import { advanceVirtualTick, readEpisodeScore, runRLDecisionStep, type PrevStepState } from "./rlStep";
import type { StepPredictionSnapshot } from "./visualizerTypes";

const BATCH_BUDGET_MS = 10;

export interface StartSpeedUpLoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  actions: readonly string[];
  tickMs: number;
  prevRef: RefObject<PrevStepState | null>;
  lastPredictionRef: RefObject<StepPredictionSnapshot | null>;
  lastScoreRef: RefObject<number>;
  endedRef: RefObject<boolean>;
  flagsRef: RefObject<{ repeat: boolean; pausePerPrediction: boolean }>;
  onBatchCommit: (newTries: number, newScores: number[]) => void;
}

/** Runs time-sliced max-CPU RL + exact-1x-physics batches; yields every ~10ms for UI responsiveness. */
export function startSpeedUpLoop({
  gameRef, agentRef, actions, tickMs, prevRef, lastPredictionRef,
  lastScoreRef, endedRef, flagsRef, onBatchCommit,
}: StartSpeedUpLoopArgs): () => void {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const runBatch = () => {
    if (cancelled) return;
    const g = gameRef.current, a = agentRef.current;
    if (!g || !a) { timer = setTimeout(runBatch, 50); return; }

    const start = performance.now();
    let newTries = 0;
    const newScores: number[] = [];
    let active = false;

    while (!cancelled && performance.now() - start < BATCH_BUDGET_MS) {
      const status = g.lifecycle.status();
      if (status === "game_over") {
        if (!endedRef.current) {
          endedRef.current = true;
          newScores.push(readEpisodeScore(g, lastScoreRef.current));
          a.endEpisode(g.consumeReward());
          prevRef.current = null;
        }
        if (!flagsRef.current.repeat) break;
        endedRef.current = false; lastScoreRef.current = 0; newTries++;
        g.resetReward(); g.lifecycle.restart(); active = true;
        continue;
      }
      if (status !== "playing") break;
      active = true; endedRef.current = false;
      lastScoreRef.current = readEpisodeScore(g, lastScoreRef.current);
      if (runRLDecisionStep(g, a, actions, prevRef, lastPredictionRef, flagsRef.current.pausePerPrediction)) break;
      advanceVirtualTick(g, tickMs);
    }

    if (newTries > 0 || newScores.length > 0) onBatchCommit(newTries, newScores);
    if (!cancelled) timer = setTimeout(runBatch, active ? 0 : 50);
  };

  timer = setTimeout(runBatch, 0);
  return () => { cancelled = true; if (timer) clearTimeout(timer); };
}
