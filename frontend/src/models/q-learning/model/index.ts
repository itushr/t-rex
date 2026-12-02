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
    serializeState: opts.serializeState,
  });
  const buffer = new NStepBuffer<S, A>(opts.nStep ?? 8, opts.gamma);

  return {
    updateConfig: (cfg: RLConfig<A>) => {
      agent.actions = cfg.actions;
      agent.alpha = cfg.alpha;
      agent.gamma = cfg.gamma;
      buffer.gamma = cfg.gamma;
    },
    selectAction: (state: S, validActions: A[]) => agent.selectAction(state, validActions),
    recordStep: (t: RLTransition<S, A>) => {
      const popped = buffer.add(t);
      if (popped) {
        const maxNext = agent.getMaxQ(t.nextState, t.nextValidActions);
        agent.updateQ(popped.state, popped.action, buffer.computeReturn(popped, maxNext));
      }
    },
    endEpisode: (terminalPenalty: number) => {
      const updates = buffer.flushTerminal(terminalPenalty, true);
      for (const u of updates) {
        agent.updateQ(u.state, u.action, u.target);
      }
      agent.onEpisodeEnd();
    },
    getInspectData: () => ({
      entries: agent.getTableEntries(),
      epsilon: agent.epsilon,
    }),
    serializePolicy: () => agent.getRawTable(),
    reset: () => {
      buffer.clear();
      agent.reset();
    },
  };
}
