import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { WasmRLAgentInstance } from "../../components/modules/modelTypes";
import { startSpeedUpLoop } from "./rlBatchRunner";
import { readEpisodeScore, runRLDecisionStep, type PrevStepState } from "./rlStep";
import type { EpisodeScorePoint, StepPredictionSnapshot } from "./visualizerTypes";

interface UseReinforcementLoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  gameConfig: ModuleGameConfig | undefined;
  actions: readonly string[];
  repeat: boolean;
  speedUp: boolean;
  pausePerPrediction: boolean;
  ready: boolean;
}

export function useReinforcementLoop({
  gameRef, agentRef, gameConfig, actions, repeat, speedUp, pausePerPrediction, ready,
}: UseReinforcementLoopArgs) {
  const [tries, setTries] = useState(1);
  const [scoreHistory, setScoreHistory] = useState<EpisodeScorePoint[]>([]);
  const prevRef = useRef<PrevStepState | null>(null);
  const lastPredictionRef = useRef<StepPredictionSnapshot | null>(null);
  const lastScoreRef = useRef(0);
  const endedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flagsRef = useRef({ repeat, pausePerPrediction });
  flagsRef.current = { repeat, pausePerPrediction };

  const clearTimer = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  }, []);

  const restartEpisode = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    clearTimer();
    prevRef.current = null; endedRef.current = false; lastScoreRef.current = 0;
    setTries((n) => n + 1);
    game.resetReward(); game.lifecycle.restart();
  }, [gameRef, clearTimer]);

  useEffect(() => {
    setTries(1); setScoreHistory([]);
    prevRef.current = null; lastPredictionRef.current = null; lastScoreRef.current = 0; endedRef.current = false;
    clearTimer();
  }, [gameConfig?.id, clearTimer]);

  useEffect(() => {
    if (!ready || !gameConfig) return;
    const tickMs = gameConfig.rl?.tickMs ?? 50;
    const restartDelayMs = gameConfig.rl?.restartDelayMs ?? 300;
    const g0 = gameRef.current, a0 = agentRef.current;
    if (g0 && a0 && actions.length === 0) a0.updateConfig({ actions: g0.controls.validActions() });

    if (speedUp) {
      return startSpeedUpLoop({
        gameRef, agentRef, actions, tickMs, prevRef, lastPredictionRef, lastScoreRef, endedRef, flagsRef,
        onBatchCommit: (newTries, newScores) => {
          if (newTries > 0) setTries((n) => n + newTries);
          if (newScores.length > 0) setScoreHistory((p) => [...p, ...newScores.map((s, i) => ({ episode: p.length + i + 1, score: s }))]);
        },
      });
    }

    const id = setInterval(() => {
      const g = gameRef.current, a = agentRef.current;
      if (!g || !a) return;
      const status = g.lifecycle.status();
      if (status === "game_over") {
        if (!endedRef.current) {
          endedRef.current = true;
          const score = readEpisodeScore(g, lastScoreRef.current);
          setScoreHistory((p) => [...p, { episode: p.length + 1, score }]);
          a.endEpisode(g.consumeReward());
          prevRef.current = null;
        }
        if (flagsRef.current.repeat && !timerRef.current) timerRef.current = setTimeout(restartEpisode, restartDelayMs);
        return;
      }
      if (status !== "playing") return;
      endedRef.current = false;
      lastScoreRef.current = readEpisodeScore(g, lastScoreRef.current);
      runRLDecisionStep(g, a, actions, prevRef, lastPredictionRef, flagsRef.current.pausePerPrediction);
    }, tickMs);
    return () => { clearInterval(id); clearTimer(); };
  }, [ready, speedUp, gameConfig, gameRef, agentRef, actions, restartEpisode, clearTimer]);

  return { tries, scoreHistory, lastPredictionRef, restartEpisode };
}
