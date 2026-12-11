import { useEffect, useRef, useState, useCallback, RefObject } from "react";
import { getGameDefinition } from "../constants/games";
import { getModelDefinition } from "../constants/models";
import type { GameStatus } from "../games/types";
import type {
  GameRLEnvironment,
  RLAgentInstance,
  RLBackgroundRunner,
  RLConfig,
  RLInspectData,
  RLScorePoint,
  RLStepPrediction,
} from "../types/rl";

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
  background: false,
  rewards: {},
  enabledRewards: {},
  actions: [],
};

export function useReinforcementSession(
  gameId: string,
  modelId: string,
  engineRef: RefObject<any>,
  gameStatus: GameStatus,
  restart: () => void,
  isBackgroundPlaying = false,
  onBackgroundStop?: () => void,
  onPauseForPrediction?: () => void
): ReinforcementSession | null {
  const gameDef = getGameDefinition(gameId);
  const modelDef = getModelDefinition(modelId);

  const envRef = useRef<GameRLEnvironment | null>(null);
  const envKeyRef = useRef<string>("");
  const targetEnvKey = `${gameDef?.id || ""}:${modelDef?.id || ""}`;
  if (gameDef?.createRLEnvironment && envKeyRef.current !== targetEnvKey) {
    envRef.current = gameDef.createRLEnvironment(engineRef, modelDef?.id);
    envKeyRef.current = targetEnvKey;
  }

  const getDefaultSelectedFeatures = useCallback(
    () => envRef.current?.featureOrder ?? gameDef?.features?.map((f) => f.id) ?? [],
    [gameDef?.features]
  );

  const [tries, setTries] = useState(1);
  const [repeat, setRepeat] = useState(true);
  const [, setScoreHistoryVersion] = useState(0);
  const lastConfigGameIdRef = useRef<string>(gameDef?.id || "");
  const [config, setConfig] = useState<RLConfig<any>>(() => ({
    ...(envRef.current?.defaultConfig ?? EMPTY_CONFIG),
    epsilonEnabled: envRef.current?.defaultConfig?.epsilonEnabled ?? true,
    featureDefs: gameDef?.features,
    selectedFeatures: envRef.current?.featureOrder ?? gameDef?.features?.map((f) => f.id) ?? [],
    gameConfig: envRef.current?.defaultGameConfig ?? gameDef?.defaultGameConfig,
  }));

  // Sync config if game or active RL model changes
  useEffect(() => {
    const gameChanged = lastConfigGameIdRef.current !== (gameDef?.id || "");
    lastConfigGameIdRef.current = gameDef?.id || "";
    if (envRef.current?.defaultConfig) {
      setConfig((prev) => ({
        ...envRef.current!.defaultConfig,
        epsilonEnabled: gameChanged
          ? (envRef.current?.defaultConfig?.epsilonEnabled ?? true)
          : (prev.epsilonEnabled ?? envRef.current?.defaultConfig?.epsilonEnabled ?? true),
        featureDefs: gameDef?.features,
        selectedFeatures: getDefaultSelectedFeatures(),
        gameConfig: gameChanged
          ? (envRef.current?.defaultGameConfig ?? gameDef?.defaultGameConfig)
          : (prev.gameConfig ?? envRef.current?.defaultGameConfig ?? gameDef?.defaultGameConfig),
      }));
    }
  }, [gameDef?.id, modelDef?.id, getDefaultSelectedFeatures, gameDef?.defaultGameConfig]);

  const useRecorder = modelDef?.inputSource === "recorder";

  const extractObservation = useCallback((currState: any, overrideInst?: any) => {
    if (!useRecorder) return currState;
    const adapter = gameDef?.adapter;
    const inst = overrideInst ?? engineRef.current ?? adapter?.getRunnerInstance?.();
    const snap = adapter?.snapshot?.(inst, "none");
    if (!snap || typeof snap !== "object") return currState;
    const { action: _action, ...features } = snap as Record<string, any>;
    const selected = configRef.current.selectedFeatures;
    if (Array.isArray(selected) && selected.length > 0) {
      const filtered: Record<string, any> = {};
      for (const k of selected) {
        if (k in features) filtered[k] = features[k];
      }
      return filtered;
    }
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
  const repeatRef = useRef<boolean>(repeat);
  repeatRef.current = repeat;
  const bgRunnerRef = useRef<RLBackgroundRunner | null>(null);
  const pendingBgResetRef = useRef(false);
  const scoreHistoryRef = useRef<RLScorePoint[]>([]);
  const onBackgroundStopRef = useRef(onBackgroundStop);
  onBackgroundStopRef.current = onBackgroundStop;
  const onPauseForPredictionRef = useRef(onPauseForPrediction);
  onPauseForPredictionRef.current = onPauseForPrediction;
  const [pausePerPrediction, setPausePerPredictionState] = useState(false);
  const pausePerPredictionRef = useRef(false);
  const setPausePerPrediction = useCallback((enabled: boolean) => {
    pausePerPredictionRef.current = enabled;
    setPausePerPredictionState(enabled);
  }, []);
  const lastPredictionRef = useRef<RLStepPrediction | null>(null);
  const pendingPredictionRef = useRef<Omit<RLStepPrediction, "timestamp"> | null>(null);

  const promoteExecutedPrediction = useCallback(() => {
    if (pendingPredictionRef.current) {
      lastPredictionRef.current = {
        ...pendingPredictionRef.current,
        timestamp: Date.now(),
      };
      pendingPredictionRef.current = null;
    }
  }, []);

  const readRecorderSnapshot = useCallback((overrideInst?: any): Record<string, any> | null => {
    const adapter = gameDef?.adapter;
    if (!adapter?.snapshot) return null;
    const inst =
      overrideInst ??
      bgRunnerRef.current?.getContext() ??
      engineRef.current ??
      adapter.getRunnerInstance?.();
    const snap = adapter.snapshot(inst, "none");
    if (!snap || typeof snap !== "object") return null;
    return snap as Record<string, any>;
  }, [gameDef, engineRef]);

  const readCurrentStateKey = useCallback((): string | null => {
    const env = envRef.current;
    if (!env?.serializeState) return null;
    try {
      const bg = bgRunnerRef.current;
      const rawState = bg ? bg.extractState() : env.extractState();
      return env.serializeState(rawState) ?? null;
    } catch {
      return null;
    }
  }, []);

  const appendEpisodeScore = useCallback((rawScore: number, isGameOver: boolean): number => {
    const prevScore = Number(episodeCtxRef.current.lastTrackedScore ?? 0);
    const finalScore = isGameOver && rawScore === 0 ? prevScore : rawScore;
    scoreHistoryRef.current = [
      ...scoreHistoryRef.current,
      { episode: scoreHistoryRef.current.length + 1, score: finalScore },
    ];
    setScoreHistoryVersion((v) => v + 1);
    return finalScore;
  }, []);

  const resetEpisodeTracking = useCallback((env: GameRLEnvironment) => {
    prevStateRef.current = null;
    prevObsRef.current = null;
    prevActionRef.current = null;
    pendingPredictionRef.current = null;
    crashedHandledRef.current = false;
    episodeCtxRef.current = {};
    env.onEpisodeStart?.(episodeCtxRef.current);
  }, []);

  // Create or swap RL agent whenever active model plugin or game environment changes
  useEffect(() => {
    const env = envRef.current;
    if (!env || !modelDef?.createRLAgent) {
      agentRef.current = null;
      return;
    }
    const passEnvVectors = !useRecorder || Boolean(env.useEnvFeaturesForRecorder);
    const activeFeatures =
      configRef.current.selectedFeatures && configRef.current.selectedFeatures.length > 0
        ? configRef.current.selectedFeatures
        : env.featureOrder;
    agentRef.current = modelDef.createRLAgent({
      actions: configRef.current.actions,
      alpha: configRef.current.alpha,
      gamma: configRef.current.gamma,
      nStep: env.nStep,
      epsilon: env.epsilon,
      minEpsilon: env.minEpsilon,
      epsilonDecay:
        typeof configRef.current.epsilonDecay === "number"
          ? configRef.current.epsilonDecay
          : env.epsilonDecay,
      epsilonEnabled: configRef.current.epsilonEnabled !== false,
      dropDeadFrame: env.dropDeadFrame,
      serializeState: useRecorder ? undefined : env.serializeState,
      toFeatureVector: passEnvVectors ? env.toFeatureVector : undefined,
      stateSize: passEnvVectors ? (activeFeatures?.length || env.stateSize) : undefined,
      featureOrder: activeFeatures,
      normalization:
        env.normalization && activeFeatures
          ? { ...env.normalization, featureOrder: activeFeatures }
          : env.normalization,
    });
    scoreHistoryRef.current = [];
    lastPredictionRef.current = null;
    setScoreHistoryVersion((v) => v + 1);
    resetEpisodeTracking(env);
  }, [modelDef?.id, gameDef?.id, useRecorder, resetEpisodeTracking]);

  const updateConfig = useCallback((cfg: RLConfig<any>) => {
    setConfig(cfg);
    configRef.current = cfg;
    agentRef.current?.updateConfig(cfg);
    if (cfg.gameConfig) {
      (envRef.current?.applyGameConfig ?? gameDef?.applyGameConfig)?.(cfg.gameConfig, engineRef.current);
      bgRunnerRef.current?.applyGameConfig?.(cfg.gameConfig);
    }
  }, [gameDef, engineRef]);

  const getInspectData = useCallback((): RLInspectData => {
    const base = agentRef.current?.getInspectData() ?? { entries: [] };
    return {
      ...base,
      scoreHistory: scoreHistoryRef.current,
      scoreLabel: envRef.current?.scoreLabel,
      getRecorderSnapshot: () => readRecorderSnapshot(),
      getCurrentStateKey: () => readCurrentStateKey(),
      getLastPrediction: () => lastPredictionRef.current,
      pausePerPrediction,
      setPausePerPrediction,
    };
  }, [readRecorderSnapshot, readCurrentStateKey, pausePerPrediction, setPausePerPrediction]);

  const saveModel = useCallback(async () => {
    if (!modelDef?.saveModel || !agentRef.current) {
      throw new Error(`Saving is not supported for model: ${modelDef?.name || modelId}`);
    }
    const featureNames = useRecorder
      ? (configRef.current.selectedFeatures?.length
          ? configRef.current.selectedFeatures
          : envRef.current?.featureOrder ?? gameDef?.features?.map((f) => f.id) ?? [])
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

  const backgroundEnabled = Boolean(config.background && envRef.current?.createBackgroundRunner);

  // Foreground real-time RL loop
  useEffect(() => {
    if (backgroundEnabled) return;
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
          const rawScore = env.getScore ? env.getScore() : 0;
          const finalScore = appendEpisodeScore(rawScore, isGameOver);
          promoteExecutedPrediction();
          agent.endEpisode(terminalReward, {
            won: isLevelComplete,
            score: finalScore,
          });
          prevStateRef.current = null;
          prevObsRef.current = null;
          prevActionRef.current = null;
        }

        if ((isGameOver || isLevelComplete || maxStepsReached) && repeat && !restartTimerRef.current) {
          restartTimerRef.current = setTimeout(() => {
            restartTimerRef.current = null;
            setTries((t) => t + 1);
            resetEpisodeTracking(env);
            restart();
          }, env.restartDelayMs ?? 300);
        }
        return;
      }

      crashedHandledRef.current = false;
      if (!env.isPlaying(gameStatusRef.current)) return;

      episodeCtxRef.current.steps = steps + 1;
      if (env.getScore) {
        const scoreNow = env.getScore();
        episodeCtxRef.current.lastTrackedScore = scoreNow;
        agent.setScore?.(scoreNow);
      }

      const currState = env.extractState();
      if (
        env.shouldStep &&
        !env.shouldStep(prevStateRef.current, prevActionRef.current, currState, episodeCtxRef.current)
      ) {
        return;
      }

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
        promoteExecutedPrediction();

        if (pausePerPredictionRef.current) {
          prevStateRef.current = currState;
          prevObsRef.current = currObs;
          prevActionRef.current = null;
          onPauseForPredictionRef.current?.();
          return;
        }
      }

      const action = agent.selectAction(currObs, validNow);
      pendingPredictionRef.current = {
        executedAction: String(action),
        predictedAction: String(agent.getLastPredictedAction?.() ?? action),
        stateKey: env.serializeState?.(currState),
        recorderSnapshot: readRecorderSnapshot(),
      };
      env.dispatchAction(action);
      prevStateRef.current = currState;
      prevObsRef.current = currObs;
      prevActionRef.current = action;
    }, tickMs);

      return () => {
      clearInterval(interval);
      env.onSessionEnd?.();
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
    };
  }, [backgroundEnabled, repeat, restart, gameDef?.id, modelDef?.id, extractObservation, resetEpisodeTracking]);

  // Manage isolated background runner lifecycle when background mode is active
  useEffect(() => {
    const env = envRef.current;
    if (!backgroundEnabled || !env?.createBackgroundRunner) {
      if (bgRunnerRef.current) {
        bgRunnerRef.current.destroy();
        bgRunnerRef.current = null;
      }
      pendingBgResetRef.current = false;
      return;
    }

    const bg = env.createBackgroundRunner(configRef.current.gameConfig);
    bgRunnerRef.current = bg;
    if (configRef.current.gameConfig) {
      bg.applyGameConfig?.(configRef.current.gameConfig);
    }
    pendingBgResetRef.current = false;
    resetEpisodeTracking(env);

    return () => {
      bg.destroy();
      if (bgRunnerRef.current === bg) {
        bgRunnerRef.current = null;
      }
      pendingBgResetRef.current = false;
    };
  }, [backgroundEnabled, gameDef?.id, modelDef?.id, resetEpisodeTracking]);

  // Fast batched background RL loop driven by deterministic virtual time
  useEffect(() => {
    const env = envRef.current;
    const bg = bgRunnerRef.current;
    if (!backgroundEnabled || !isBackgroundPlaying || !env || !bg) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let lockedSteps = 0;
    const tickMs = env.tickMs ?? 50;

    if (pendingBgResetRef.current) {
      pendingBgResetRef.current = false;
      setTries((t) => t + 1);
      resetEpisodeTracking(env);
      bg.reset();
    }

    const finishEpisode = (
      agent: RLAgentInstance,
      isLevelComplete: boolean,
      isDead: boolean,
      isGameOver: boolean,
      maxStepsReached: boolean
    ): boolean => {
      episodeCtxRef.current.levelCompleted = isLevelComplete;
      episodeCtxRef.current.maxStepsReached = maxStepsReached && !isDead && !isGameOver && !isLevelComplete;
      const finalScore = appendEpisodeScore(bg.getScore(), isGameOver);
      const terminalReward = env.calcTerminalReward
        ? env.calcTerminalReward(episodeCtxRef.current, configRef.current)
        : env.calcTerminalPenalty(configRef.current);

      promoteExecutedPrediction();
      agent.endEpisode(terminalReward, { won: isLevelComplete, score: finalScore });

      if (!repeatRef.current) {
        pendingBgResetRef.current = true;
        onBackgroundStopRef.current?.();
        return false;
      }

      setTries((t) => t + 1);
      resetEpisodeTracking(env);
      bg.reset();
      lockedSteps = 0;
      return true;
    };

    const runBatch = () => {
      if (cancelled) return;
      const agent = agentRef.current;
      if (!agent) {
        timerId = setTimeout(runBatch, 16);
        return;
      }

      const batchStart = performance.now();
      let batchSteps = 0;

      while (!cancelled && batchSteps < 40 && performance.now() - batchStart < 12) {
        const isDead = bg.isDead();
        const isGameOver = bg.isGameOver();
        const isLevelComplete = bg.isLevelComplete ? bg.isLevelComplete() : false;
        const steps = Number(episodeCtxRef.current.steps ?? 0);
        const maxStepsReached = Boolean(env.maxEpisodeSteps && steps >= env.maxEpisodeSteps);

        if (isDead || isGameOver || isLevelComplete || maxStepsReached) {
          const shouldContinue = finishEpisode(agent, isLevelComplete, isDead, isGameOver, maxStepsReached);
          if (!shouldContinue) return;
          batchSteps++;
          continue;
        }

        if (!bg.isPlaying()) {
          lockedSteps++;
          if (lockedSteps > 200) {
            resetEpisodeTracking(env);
            bg.reset();
            lockedSteps = 0;
          } else {
            bg.step(tickMs);
          }
          batchSteps++;
          continue;
        }

        lockedSteps = 0;
        const currState = bg.extractState();

        // Node-based macro-stepping path (e.g., Pac-Man corridor-to-node stepping)
        if (bg.stepAction) {
          const currObs = extractObservation(currState, bg.getContext());
          const validNow = (bg.getValidActions ?? env.getValidActions)(currState, configRef.current.actions);
          const action = agent.selectAction(currObs, validNow);
          pendingPredictionRef.current = {
            executedAction: String(action),
            predictedAction: String(agent.getLastPredictedAction?.() ?? action),
            stateKey: env.serializeState?.(currState),
            recorderSnapshot: readRecorderSnapshot(bg.getContext()),
          };

          const res = bg.stepAction(action, episodeCtxRef.current, configRef.current);
          episodeCtxRef.current.steps = steps + res.substeps;
          const scoreNow = bg.getScore();
          episodeCtxRef.current.lastTrackedScore = scoreNow;
          agent.setScore?.(scoreNow);

          const nextObs = extractObservation(res.nextState, bg.getContext());
          const nextValid = (bg.getValidActions ?? env.getValidActions)(res.nextState, configRef.current.actions);

          agent.recordStep({
            state: currObs,
            action,
            reward: res.reward,
            nextState: nextObs,
            nextValidActions: nextValid,
            done: res.done,
          });
          promoteExecutedPrediction();

          if (res.done) {
            const shouldContinue = finishEpisode(
              agent,
              Boolean(res.won),
              Boolean(res.died),
              bg.isGameOver(),
              false
            );
            if (!shouldContinue) return;
          } else if (pausePerPredictionRef.current) {
            onPauseForPredictionRef.current?.();
            return;
          }

          batchSteps++;
          continue;
        }

        episodeCtxRef.current.steps = steps + 1;
        const scoreNow = bg.getScore();
        episodeCtxRef.current.lastTrackedScore = scoreNow;
        agent.setScore?.(scoreNow);

        if (
          env.shouldStep &&
          !env.shouldStep(prevStateRef.current, prevActionRef.current, currState, episodeCtxRef.current)
        ) {
          bg.step(tickMs);
          batchSteps++;
          continue;
        }

        const currObs = extractObservation(currState, bg.getContext());
        const validNow = (bg.getValidActions ?? env.getValidActions)(currState, configRef.current.actions);

        if (prevStateRef.current !== null && prevObsRef.current !== null && prevActionRef.current !== null) {
          const rewardFn = bg.calcStepReward ?? env.calcStepReward;
          const reward = rewardFn(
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
          promoteExecutedPrediction();

          if (pausePerPredictionRef.current) {
            prevStateRef.current = currState;
            prevObsRef.current = currObs;
            prevActionRef.current = null;
            onPauseForPredictionRef.current?.();
            return;
          }
        }

        const action = agent.selectAction(currObs, validNow);
        pendingPredictionRef.current = {
          executedAction: String(action),
          predictedAction: String(agent.getLastPredictedAction?.() ?? action),
          stateKey: env.serializeState?.(currState),
          recorderSnapshot: readRecorderSnapshot(bg.getContext()),
        };
        bg.dispatchAction(action);
        prevStateRef.current = currState;
        prevObsRef.current = currObs;
        prevActionRef.current = action;

        bg.step(tickMs);
        batchSteps++;
      }

      if (!cancelled) {
        timerId = setTimeout(runBatch, 0);
      }
    };

    timerId = setTimeout(runBatch, 0);

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [backgroundEnabled, isBackgroundPlaying, gameDef?.id, modelDef?.id, extractObservation, resetEpisodeTracking]);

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
