export * from "./qlearning";
export * from "./nStepBuffer";

import { QLearningAgent } from "./qlearning";
import type { QTableEntry } from "./qlearning";
import { NStepBuffer } from "./nStepBuffer";
import type { RLAgentInitOptions, RLAgentInstance, RLConfig, RLTransition } from "@/types/rl";

export interface QPolicySummary {
  totalStates: number;
  averageMaxQ: number;
  epsilon: number;
  actionCounts: Record<string, number>;
}

export function summarizeQTable(entries: QTableEntry<string>[], epsilon = 0.05): QPolicySummary {
  const actionCounts: Record<string, number> = {};
  let sumMaxQ = 0;

  for (const e of entries) {
    sumMaxQ += e.bestValue;
    actionCounts[e.bestAction] = (actionCounts[e.bestAction] || 0) + 1;
  }

  return {
    totalStates: entries.length,
    averageMaxQ: entries.length > 0 ? Number((sumMaxQ / entries.length).toFixed(4)) : 0,
    epsilon,
    actionCounts,
  };
}

export function createQLearningAgent<S = any, A extends string = string>(
  opts: RLAgentInitOptions<S, A>
): RLAgentInstance<S, A> {
  const agent = new QLearningAgent<S, A>({
    actions: opts.actions,
    alpha: opts.alpha,
    gamma: opts.gamma,
    epsilon: opts.epsilon,
    minEpsilon: opts.minEpsilon,
    epsilonDecay: opts.epsilonDecay,
    epsilonEnabled: opts.epsilonEnabled,
    serializeState: opts.serializeState,
  });
  const buffer = new NStepBuffer<S, A>(opts.nStep ?? 8, opts.gamma);
  const dropDeadFrame = opts.dropDeadFrame ?? true;
  let lastPending: { state: S; action: A } | null = null;
  let lastPredictedAction: A | null = null;

  return {
    updateConfig: (cfg: RLConfig<A>) => {
      agent.actions = cfg.actions;
      agent.alpha = cfg.alpha;
      agent.gamma = cfg.gamma;
      agent.epsilonEnabled = cfg.epsilonEnabled !== false;
      buffer.gamma = cfg.gamma;
    },
    selectAction: (state: S, validActions: A[]) => {
      lastPredictedAction = agent.predict(state, validActions);
      const action = agent.selectAction(state, validActions);
      lastPending = { state, action };
      return action;
    },
    getLastPredictedAction: () => lastPredictedAction,
    recordStep: (t: RLTransition<S, A>) => {
      lastPending = null;
      const popped = buffer.add(t);
      if (popped) {
        const maxNext = t.done ? 0 : agent.getMaxQ(t.nextState, t.nextValidActions);
        agent.updateQ(popped.state, popped.action, buffer.computeReturn(popped, maxNext));
      }
    },
    endEpisode: (terminalPenalty: number) => {
      if (!dropDeadFrame && lastPending) {
        const pending = lastPending;
        lastPending = null;
        const popped = buffer.add({
          state: pending.state,
          action: pending.action,
          reward: terminalPenalty,
          nextState: pending.state,
          nextValidActions: [],
          done: true,
        });
        if (popped) {
          agent.updateQ(popped.state, popped.action, buffer.computeReturn(popped, 0));
        }
      }
      lastPending = null;
      const updates = buffer.flushTerminal(terminalPenalty, dropDeadFrame);
      for (const u of updates) {
        agent.updateQ(u.state, u.action, u.target);
      }
      agent.onEpisodeEnd();
    },
    getInspectData: () => ({
      entries: agent.getTableEntries(),
      epsilon: agent.epsilonEnabled ? agent.epsilon : 0,
    }),
    serializePolicy: () => agent.getRawTable(),
    reset: () => {
      lastPending = null;
      lastPredictedAction = null;
      buffer.clear();
      agent.reset();
    },
  };
}
