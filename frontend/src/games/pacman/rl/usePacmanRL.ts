import { useEffect, useRef, useState, useCallback, RefObject } from "react";
import { QLearningAgent, NStepBuffer } from "../../../models/q-learning";
import { createPacmanController, PacmanController } from "../controller";
import { DEFAULT_PACMAN_RL_CONFIG } from "./constants";
import { extractPacmanRLState, serializePacmanState, PacmanRLState } from "./state";
import { calcPacmanStepReward, calcPacmanDeathPenalty } from "./rewardHelper";
import type { PacmanRLAction, PacmanRLConfig } from "./types";

export function usePacmanRL(
  engineRef: RefObject<PacmanController | null>,
  gameStatus: string,
  restart: () => void
) {
  const [tries, setTries] = useState(1);
  const [repeat, setRepeat] = useState(true);
  const [config, setConfig] = useState<PacmanRLConfig>(DEFAULT_PACMAN_RL_CONFIG);

  const fallbackControllerRef = useRef<PacmanController | null>(null);
  const getController = (): PacmanController => {
    if (engineRef.current && typeof engineRef.current.dispatchAction === "function") {
      return engineRef.current;
    }
    if (!fallbackControllerRef.current) {
      fallbackControllerRef.current = createPacmanController();
    }
    return fallbackControllerRef.current;
  };

  const agentRef = useRef<QLearningAgent<PacmanRLState, PacmanRLAction>>(
    new QLearningAgent({
      actions: DEFAULT_PACMAN_RL_CONFIG.actions,
      alpha: DEFAULT_PACMAN_RL_CONFIG.alpha,
      gamma: DEFAULT_PACMAN_RL_CONFIG.gamma,
      serializeState: serializePacmanState,
    })
  );

  const bufferRef = useRef(new NStepBuffer<PacmanRLState, PacmanRLAction>(4, DEFAULT_PACMAN_RL_CONFIG.gamma));
  const prevStateRef = useRef<PacmanRLState | null>(null);
  const prevActionRef = useRef<PacmanRLAction | null>(null);
  const lastScoreRef = useRef(0);
  const restartTimerRef = useRef<any>(null);
  const crashedHandledRef = useRef(false);
  const gameStatusRef = useRef(gameStatus);
  gameStatusRef.current = gameStatus;

  const updateConfig = useCallback((cfg: PacmanRLConfig) => {
    setConfig(cfg);
    agentRef.current.actions = cfg.actions;
    agentRef.current.alpha = cfg.alpha;
    agentRef.current.gamma = cfg.gamma;
    bufferRef.current.gamma = cfg.gamma;
  }, []);

  const getQTableEntries = useCallback(() => agentRef.current.getTableEntries(), []);
  const getRawQTable = useCallback(() => agentRef.current.getRawTable(), []);
  const getEpsilon = useCallback(() => agentRef.current.epsilon, []);

  useEffect(() => {
    const agent = agentRef.current;
    const buffer = bufferRef.current;

    const interval = setInterval(() => {
      const controller = getController();
      const isDead = controller.isDead();
      const isGameOver = controller.isGameOver();

      // 1. Terminal transition: flush crash penalty once on death
      if (isDead || isGameOver) {
        if (!crashedHandledRef.current) {
          crashedHandledRef.current = true;
          const pen = calcPacmanDeathPenalty(config);
          const updates = buffer.flushTerminal(pen, true);
          for (const u of updates) {
            agent.updateQ(u.state, u.action, u.target);
          }
          agent.onEpisodeEnd();
          prevStateRef.current = null;
          prevActionRef.current = null;
        }

        // Wait until death animation finishes and GAMEOVER is true before restarting
        if (isGameOver && repeat && !restartTimerRef.current) {
          restartTimerRef.current = setTimeout(() => {
            restartTimerRef.current = null;
            crashedHandledRef.current = false;
            setTries((t) => t + 1);
            lastScoreRef.current = 0;
            restart();
          }, 300);
        }
        return;
      }

      crashedHandledRef.current = false;
      if (gameStatusRef.current !== "playing" || !controller.isPlaying()) return;

      const currentScore = controller.getScore();
      const scoreDelta = currentScore >= lastScoreRef.current ? currentScore - lastScoreRef.current : 0;
      lastScoreRef.current = currentScore;

      const currState = extractPacmanRLState();

      // 2. Bellman Q-value update on transition
      if (prevStateRef.current && prevActionRef.current) {
        const r = calcPacmanStepReward(prevStateRef.current, prevActionRef.current, currState, scoreDelta, config);
        const popped = buffer.add({
          state: prevStateRef.current,
          action: prevActionRef.current,
          reward: r,
          nextState: currState,
          nextValidActions: config.actions,
          done: false,
        });

        if (popped) {
          const maxNext = agent.getMaxQ(currState, config.actions);
          agent.updateQ(popped.state, popped.action, buffer.computeReturn(popped, maxNext));
        }
      }

      // 3. Select action from legally open corridors
      const validActions = config.actions.filter((a) => {
        if (a === "up") return currState.legal_up;
        if (a === "down") return currState.legal_down;
        if (a === "left") return currState.legal_left;
        if (a === "right") return currState.legal_right;
        return true;
      });

      const candidateActions = validActions.length > 0 ? validActions : config.actions;
      const action = agent.selectAction(currState, candidateActions);

      // 4. Bot plays separately via the Pac-Man controller script
      controller.dispatchAction(action);

      prevStateRef.current = currState;
      prevActionRef.current = action;
    }, 70);

    return () => {
      clearInterval(interval);
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
    };
  }, [config, repeat, restart, engineRef]);

  return {
    tries,
    repeat,
    setRepeat,
    config,
    updateConfig,
    getQTableEntries,
    getRawQTable,
    getEpsilon,
    actions: config.actions,
    stateHeader: "State (Moves | Ghost Prox | Food)",
  };
}
