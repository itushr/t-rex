export * from "./dqnAgent";
export * from "./replayBuffer";
export * from "./stateEncoder";

import { DQNAgent } from "./dqnAgent";
import type { RLAgentInitOptions, RLAgentInstance, RLConfig, RLTransition } from "@/types/rl";

export function createDQNAgent<S = any, A extends string = string>(
  opts: RLAgentInitOptions<S, A>
): RLAgentInstance<S, A> {
  const agent = new DQNAgent<S, A>({
    actions: opts.actions,
    alpha: opts.alpha,
    gamma: opts.gamma,
    stateSize: opts.stateSize,
    serializeState: opts.serializeState,
    toFeatureVector: opts.toFeatureVector,
    featureOrder: opts.featureOrder,
    normalization: opts.normalization,
  });

  return {
    updateConfig: (cfg: RLConfig<A>) => {
      const lr =
        typeof cfg.dqnLr === "number"
          ? cfg.dqnLr
          : cfg.alpha <= 0.05
            ? cfg.alpha
            : undefined;
      agent.reconfigure({
        actions: cfg.actions,
        learningRate: lr,
        gamma: cfg.gamma,
        hiddenUnits: typeof cfg.hiddenUnits === "number" ? cfg.hiddenUnits : undefined,
        batchSize: typeof cfg.batchSize === "number" ? cfg.batchSize : undefined,
        targetSyncSteps: typeof cfg.targetSyncSteps === "number" ? cfg.targetSyncSteps : undefined,
        epsilonDecay: typeof cfg.epsilonDecay === "number" ? cfg.epsilonDecay : undefined,
        replayCapacity: typeof cfg.replayCapacity === "number" ? cfg.replayCapacity : undefined,
        featureOrder: Array.isArray(cfg.selectedFeatures) && cfg.selectedFeatures.length > 0 ? cfg.selectedFeatures : undefined,
      });
    },
    selectAction: (state: S, validActions: A[]) => agent.selectAction(state, validActions),
    getLastPredictedAction: () => agent.lastPredictedAction,
    recordStep: (t: RLTransition<S, A>) => {
      agent.recordStep(t.state, t.action, t.reward, t.nextState, t.nextValidActions, t.done);
    },
    endEpisode: (terminalPenalty: number, meta?: { won?: boolean; score?: number }) => {
      agent.onEpisodeEnd(terminalPenalty, meta);
    },
    setScore: (score: number) => {
      agent.setScore(score);
    },
    getInspectData: () => ({
      entries: agent.getTableEntries(),
      epsilon: agent.epsilon,
      telemetry: agent.getTelemetry(),
    }),
    serializePolicy: () => agent.serializePolicy(),
    reset: () => {
      agent.reset();
    },
  };
}
