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
  const [config, setConfig] = useState<RLConfig<any>>(() => ({
    ...(envRef.current?.defaultConfig ?? EMPTY_CONFIG),
    featureDefs: gameDef?.features,
  }));

  // Sync config if game changes
  useEffect(() => {
    if (envRef.current?.defaultConfig) {
      setConfig({
        ...envRef.current.defaultConfig,
        featureDefs: gameDef?.features,
      });
    }
  }, [gameDef?.id]);

  const useRecorder = modelDef?.inputSource === "recorder";

  const extractObservation = useCallback((currState: any) => {
    if (!useRecorder) return currState;
    const adapter = gameDef?.adapter;
    const inst = engineRef.current ?? adapter?.getRunnerInstance?.();
    const snap = adapter?.snapshot?.(inst, "none");
    if (!snap || typeof snap !== "object") return currState;
    const { action: _action, ...features } = snap as Record<string, any>;
    return features;
  }, [useRecorder, gameDef, engineRef]);

  const agentRef = useRef<RLAgentInstance | null>(null);
  const prevStateRef = useRef<any>(null);
  const prevObsRef = useRef<any>(null);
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
    const passEnvVectors = !useRecorder || Boolean(env.useEnvFeaturesForRecorder);
    agentRef.current = modelDef.createRLAgent({
      actions: configRef.current.actions,
      alpha: configRef.current.alpha,
      gamma: configRef.current.gamma,
      nStep: env.nStep,
      serializeState: useRecorder ? undefined : env.serializeState,
      toFeatureVector: passEnvVectors ? env.toFeatureVector : undefined,
      stateSize: passEnvVectors ? env.stateSize : undefined,
      featureOrder: env.featureOrder,
      normalization: env.normalization,
    });
    prevStateRef.current = null;
    prevObsRef.current = null;
    prevActionRef.current = null;
    episodeCtxRef.current = {};
    env.onEpisodeStart?.(episodeCtxRef.current);
  }, [modelDef?.id, gameDef?.id, useRecorder]);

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
    const featureNames = useRecorder
      ? envRef.current?.featureOrder ?? gameDef?.features?.map((f) => f.id) ?? []
      : envRef.current?.defaultConfig?.stateDefs?.map((s) => s.key) ??
        gameDef?.features?.map((f) => f.id) ??
        [];
    return modelDef.saveModel({
      gameId: gameDef?.id || gameId,
      policy: agentRef.current.serializePolicy(),
      actions: configRef.current.actions,
      features: featureNames,
      normalization: envRef.current?.normalization,
      tries,
    });
  }, [modelDef, gameDef?.id, gameDef?.features, gameId, modelId, tries, useRecorder]);

  useEffect(() => {
    const env = envRef.current;
    if (!env) return;

    const tickMs = env.tickMs ?? 50;
    const interval = setInterval(() => {
      const agent = agentRef.current;
      if (!agent) return;

      const isDead = env.isDead();
      const isGameOver = env.isGameOver();
      const isLevelComplete = env.isLevelComplete ? env.isLevelComplete() : false;
      const steps = Number(episodeCtxRef.current.steps ?? 0);
      const maxStepsReached = Boolean(env.maxEpisodeSteps && steps >= env.maxEpisodeSteps);

      if (isDead || isGameOver || isLevelComplete || maxStepsReached) {
        if (!crashedHandledRef.current) {
          crashedHandledRef.current = true;
          episodeCtxRef.current.levelCompleted = isLevelComplete;
          episodeCtxRef.current.maxStepsReached = maxStepsReached && !isDead && !isGameOver && !isLevelComplete;
          const terminalReward = env.calcTerminalReward
            ? env.calcTerminalReward(episodeCtxRef.current, configRef.current)
            : env.calcTerminalPenalty(configRef.current);
          agent.endEpisode(terminalReward, {
            won: isLevelComplete,
            score: env.getScore ? env.getScore() : undefined,
          });
          prevStateRef.current = null;
          prevObsRef.current = null;
          prevActionRef.current = null;
        }

        if ((isGameOver || isLevelComplete || maxStepsReached) && repeat && !restartTimerRef.current) {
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

      episodeCtxRef.current.steps = steps + 1;
      if (agent.setScore && env.getScore) {
        agent.setScore(env.getScore());
      }

      const currState = env.extractState();
      const currObs = extractObservation(currState);
      const validNow = env.getValidActions(currState, configRef.current.actions);

      if (prevStateRef.current !== null && prevObsRef.current !== null && prevActionRef.current !== null) {
        const reward = env.calcStepReward(
          prevStateRef.current,
          prevActionRef.current,
          currState,
          episodeCtxRef.current,
          configRef.current
        );
        agent.recordStep({
          state: prevObsRef.current,
          action: prevActionRef.current,
          reward,
          nextState: currObs,
          nextValidActions: validNow,
          done: false,
        });
      }

      const action = agent.selectAction(currObs, validNow);
      env.dispatchAction(action);
      prevStateRef.current = currState;
      prevObsRef.current = currObs;
      prevActionRef.current = action;
    }, tickMs);

    return () => {
      clearInterval(interval);
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
    };
  }, [repeat, restart, gameDef?.id, modelDef?.id, extractObservation]);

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
    stateHeader: useRecorder ? "Recorder Features" : envRef.current.stateHeader,
  };
}
