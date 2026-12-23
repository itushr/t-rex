import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { WasmRLAgentInstance } from "../../components/modules/modelTypes";
import type { EpisodeScorePoint, StepPredictionSnapshot } from "./visualizerTypes";

interface UseReinforcementLoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  gameConfig: ModuleGameConfig | undefined;
  actions: readonly string[];
  repeat: boolean;
  pausePerPrediction: boolean;
  ready: boolean;
}

function readEpisodeScore(game: WasmGameInstance, fallback: number): number {
  const obsScore = game.observations.score;
  if (typeof obsScore === "number" && Number.isFinite(obsScore)) return obsScore > 0 ? obsScore : fallback;
  return Number.isFinite(game.totalReward) ? Number(game.totalReward.toFixed(2)) : fallback;
}

export function useReinforcementLoop({
  gameRef, agentRef, gameConfig, actions, repeat, pausePerPrediction, ready,
}: UseReinforcementLoopArgs) {
  const [tries, setTries] = useState(1);
  const [scoreHistory, setScoreHistory] = useState<EpisodeScorePoint[]>([]);
  const prevRef = useRef<{ state: string; action: string } | null>(null);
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

    const id = setInterval(() => {
      const g = gameRef.current, a = agentRef.current;
      if (!g || !a) return;
      const status = g.lifecycle.status();

      if (status === "game_over") {
        if (!endedRef.current) {
          endedRef.current = true;
          const finalScore = readEpisodeScore(g, lastScoreRef.current);
          setScoreHistory((prev) => [...prev, { episode: prev.length + 1, score: finalScore }]);
          a.endEpisode(g.consumeReward());
          prevRef.current = null;
        }
        if (flagsRef.current.repeat && !timerRef.current) timerRef.current = setTimeout(restartEpisode, restartDelayMs);
        return;
      }
      if (status !== "playing") return;
      endedRef.current = false;
      lastScoreRef.current = readEpisodeScore(g, lastScoreRef.current);

      const currState = g.stateKey();
      const rawValid = g.controls.validActions();
      const filtered = actions.length > 0 ? rawValid.filter((x) => actions.includes(x)) : rawValid;
      const validActions = filtered.length > 0 ? filtered : [...actions];

      if (prevRef.current) {
        a.recordStep({ state: prevRef.current.state, action: prevRef.current.action, reward: g.consumeReward(), nextState: currState, nextValidActions: validActions, done: false });
        if (flagsRef.current.pausePerPrediction) { prevRef.current = null; g.lifecycle.pause(); return; }
      }
      const action = a.selectAction(currState, validActions);
      lastPredictionRef.current = { stateKey: currState, predictedAction: a.getLastPredictedAction() ?? action, executedAction: action };
      g.controls.action(action, true);
      prevRef.current = { state: currState, action };
    }, tickMs);

    return () => { clearInterval(id); clearTimer(); };
  }, [ready, gameConfig, gameRef, agentRef, actions, restartEpisode, clearTimer]);

  return { tries, scoreHistory, lastPredictionRef, restartEpisode };
}
