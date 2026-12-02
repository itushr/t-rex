import { useEffect, useRef, useState, useCallback, RefObject } from "react";
import { getGameDefinition } from "../constants/games";
import { getModelDefinition } from "../constants/models";
import type { GameStatus } from "../games/types";
import type { GameRLEnvironment, RLAgentInstance, RLConfig, RLInspectData } from "../types/rl";

export interface ReinforcementSession {
  tries: number;
  repeat: boolean;
  setRepeat: React.Dispatch<React.SetStateAction<boolean>>;
  config: RLConfig<any>;
  updateConfig: (cfg: RLConfig<any>) => void;
  getInspectData: () => RLInspectData;
  saveModel: () => Promise<any>;
  actions: string[];
  stateHeader: string;
}

const EMPTY_CONFIG: RLConfig<any> = {
  alpha: 0.1,
  gamma: 0.95,
  rewards: {},
  enabledRewards: {},
  actions: [],
};

export function useReinforcementSession(
  gameId: string,
  modelId: string,
  engineRef: RefObject<any>,
  gameStatus: GameStatus,
  restart: () => void
): ReinforcementSession | null {
  const gameDef = getGameDefinition(gameId);
  const modelDef = getModelDefinition(modelId);

  const envRef = useRef<GameRLEnvironment | null>(null);
  const envGameIdRef = useRef<string>("");
  if (gameDef?.createRLEnvironment && envGameIdRef.current !== gameDef.id) {
    envRef.current = gameDef.createRLEnvironment(engineRef);
    envGameIdRef.current = gameDef.id;
  }

  const [tries, setTries] = useState(1);
  const [repeat, setRepeat] = useState(true);
  const [config, setConfig] = useState<RLConfig<any>>(
    () => envRef.current?.defaultConfig ?? EMPTY_CONFIG
  );

  // Sync config if game changes
  useEffect(() => {
    if (envRef.current?.defaultConfig) {
      setConfig(envRef.current.defaultConfig);
    }
  }, [gameDef?.id]);

  const agentRef = useRef<RLAgentInstance | null>(null);
  const prevStateRef = useRef<any>(null);
  const prevActionRef = useRef<any>(null);
  const episodeCtxRef = useRef<Record<string, any>>({});
  const restartTimerRef = useRef<any>(null);
  const crashedHandledRef = useRef(false);
  const gameStatusRef = useRef<GameStatus>(gameStatus);
  gameStatusRef.current = gameStatus;
  const configRef = useRef<RLConfig<any>>(config);
  configRef.current = config;

  // Create or swap RL agent whenever active model plugin or game environment changes
  useEffect(() => {
    const env = envRef.current;
    if (!env || !modelDef?.createRLAgent) {
      agentRef.current = null;
      return;
    }
    agentRef.current = modelDef.createRLAgent({
      actions: configRef.current.actions,
      alpha: configRef.current.alpha,
      gamma: configRef.current.gamma,
      nStep: env.nStep,
      serializeState: env.serializeState,
      toFeatureVector: env.toFeatureVector,
      stateSize: env.stateSize,
    });
    prevStateRef.current = null;
    prevActionRef.current = null;
    episodeCtxRef.current = {};
    env.onEpisodeStart?.(episodeCtxRef.current);
  }, [modelDef?.id, gameDef?.id]);

  const updateConfig = useCallback((cfg: RLConfig<any>) => {
    setConfig(cfg);
    configRef.current = cfg;
    agentRef.current?.updateConfig(cfg);
  }, []);

  const getInspectData = useCallback((): RLInspectData => {
    return agentRef.current?.getInspectData() ?? { entries: [] };
  }, []);

  const saveModel = useCallback(async () => {
    if (!modelDef?.saveModel || !agentRef.current) {
      throw new Error(`Saving is not supported for model: ${modelDef?.name || modelId}`);
    }
    return modelDef.saveModel({
      gameId: gameDef?.id || gameId,
      policy: agentRef.current.serializePolicy(),
      actions: configRef.current.actions,
      tries,
    });
  }, [modelDef, gameDef?.id, gameId, modelId, tries]);

  useEffect(() => {
    const env = envRef.current;
    if (!env) return;

    const tickMs = env.tickMs ?? 50;
    const interval = setInterval(() => {
      const agent = agentRef.current;
      if (!agent) return;

      const isDead = env.isDead();
      const isGameOver = env.isGameOver();

      if (isDead || isGameOver) {
        if (!crashedHandledRef.current) {
          crashedHandledRef.current = true;
          agent.endEpisode(env.calcTerminalPenalty(configRef.current));
          prevStateRef.current = null;
          prevActionRef.current = null;
        }

        if (isGameOver && repeat && !restartTimerRef.current) {
          restartTimerRef.current = setTimeout(() => {
            restartTimerRef.current = null;
            crashedHandledRef.current = false;
            setTries((t) => t + 1);
            episodeCtxRef.current = {};
            env.onEpisodeStart?.(episodeCtxRef.current);
            restart();
          }, env.restartDelayMs ?? 300);
        }
        return;
      }

      crashedHandledRef.current = false;
      if (!env.isPlaying(gameStatusRef.current)) return;

      const currState = env.extractState();
      const validNow = env.getValidActions(currState, configRef.current.actions);

      if (prevStateRef.current !== null && prevActionRef.current !== null) {
        const reward = env.calcStepReward(
          prevStateRef.current,
          prevActionRef.current,
          currState,
          episodeCtxRef.current,
          configRef.current
        );
        agent.recordStep({
          state: prevStateRef.current,
          action: prevActionRef.current,
          reward,
          nextState: currState,
          nextValidActions: validNow,
          done: false,
        });
      }

      const action = agent.selectAction(currState, validNow);
      env.dispatchAction(action);
      prevStateRef.current = currState;
      prevActionRef.current = action;
    }, tickMs);

    return () => {
      clearInterval(interval);
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
    };
  }, [repeat, restart, gameDef?.id, modelDef?.id]);

  if (!envRef.current) return null;

  return {
    tries,
    repeat,
    setRepeat,
    config,
    updateConfig,
    getInspectData,
    saveModel,
    actions: config.actions,
    stateHeader: envRef.current.stateHeader,
  };
}
