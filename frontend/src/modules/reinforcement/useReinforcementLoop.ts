import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { WasmRLAgentInstance } from "../../components/modules/modelTypes";

interface UseReinforcementLoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  gameConfig: ModuleGameConfig | undefined;
  actions: readonly string[];
  repeat: boolean;
  ready: boolean;
}

export function useReinforcementLoop({
  gameRef, agentRef, gameConfig, actions, repeat, ready,
}: UseReinforcementLoopArgs) {
  const [tries, setTries] = useState(1);
  const prevRef = useRef<{ state: string; action: string } | null>(null);
  const endedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const restartEpisode = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    clearTimer();
    prevRef.current = null;
    endedRef.current = false;
    setTries((n) => n + 1);
    game.resetReward();
    game.lifecycle.restart();
  }, [gameRef, clearTimer]);

  useEffect(() => {
    setTries(1);
    prevRef.current = null;
    endedRef.current = false;
    clearTimer();
  }, [gameConfig?.id, clearTimer]);

  useEffect(() => {
    if (!ready || !gameConfig) return;
    const tickMs = gameConfig.rl?.tickMs ?? 50;
    const restartDelayMs = gameConfig.rl?.restartDelayMs ?? 300;
    const game = gameRef.current;
    const agent = agentRef.current;
    if (game && agent && actions.length === 0) {
      agent.updateConfig({ actions: game.controls.validActions() });
    }

    const id = setInterval(() => {
      const g = gameRef.current;
      const a = agentRef.current;
      if (!g || !a) return;

      const status = g.lifecycle.status();
      if (status === "game_over") {
        if (!endedRef.current) {
          endedRef.current = true;
          a.endEpisode(g.consumeReward());
          prevRef.current = null;
        }
        if (repeatRef.current && !timerRef.current) {
          timerRef.current = setTimeout(restartEpisode, restartDelayMs);
        }
        return;
      }
      if (status !== "playing") return;
      endedRef.current = false;

      const currState = g.stateKey();
      const rawValid = g.controls.validActions();
      const filtered = actions.length > 0 ? rawValid.filter((x) => actions.includes(x)) : rawValid;
      const validActions = filtered.length > 0 ? filtered : [...actions];

      if (prevRef.current) {
        a.recordStep({
          state: prevRef.current.state, action: prevRef.current.action,
          reward: g.consumeReward(), nextState: currState, nextValidActions: validActions, done: false,
        });
      }
      const action = a.selectAction(currState, validActions);
      g.controls.action(action, true);
      prevRef.current = { state: currState, action };
    }, tickMs);

    return () => { clearInterval(id); clearTimer(); };
  }, [ready, gameConfig, gameRef, agentRef, actions, restartEpisode, clearTimer]);

  return { tries, restartEpisode };
}
