import * as tf from "@tensorflow/tfjs";
import { DEFAULT_DQN_FEATURE_DIM, encodeStateVector, formatStateKey } from "./stateEncoder";
import { ReplayBuffer } from "./replayBuffer";

let backendConfigured = false;
function ensureCpuBackend(): void {
  if (backendConfigured) return;
  backendConfigured = true;
  try {
    if (tf.getBackend() !== "cpu") {
      void tf.setBackend("cpu").then(() => tf.ready());
    }
  } catch {
    // Fallback to active TF.js backend
  }
}

export interface DQNAgentOptions<S = any, A extends string = string> {
  actions: A[];
  alpha?: number;
  gamma?: number;
  hiddenUnits?: number;
  batchSize?: number;
  replayCapacity?: number;
  targetSyncSteps?: number;
  epsilon?: number;
  epsilonMin?: number;
  epsilonDecay?: number;
  stateSize?: number;
  serializeState?: (state: S) => string;
  toFeatureVector?: (state: S, featureOrder?: string[]) => number[];
  featureOrder?: string[];
  normalization?: Record<string, any>;
}

export interface DQNTableEntry<A extends string = string> {
  stateKey: string;
  values: Record<A, number>;
  bestAction: A;
  bestValue: number;
  visits: number;
}

export interface DQNTelemetry {
  framework: string;
  backend: string;
  episodes: number;
  wins: number;
  winRate: number;
  episodeReward: number;
  lastEpisodeReward: number;
  score: number;
  avgQValue: number;
  trainSteps: number;
  totalSteps: number;
  replaySize: number;
  replayCapacity: number;
  lastLoss: number | null;
  epsilon: number;
  learningRate: number;
  gamma: number;
  batchSize: number;
  hiddenUnits: number;
  targetSyncSteps: number;
  inputDim: number;
  paramCount: number;
  layerShape: number[];
}

interface TrackedState {
  stateKey: string;
  stateVec: number[];
  visits: number;
}

const DEFAULT_DQN_LR = 0.002;

export class DQNAgent<S = any, A extends string = string> {
  public actions: A[];
  public learningRate: number;
  public gamma: number;
  public hiddenUnits: number;
  public batchSize: number;
  public targetSyncSteps: number;
  public epsilon: number;
  public epsilonMin: number;
  public epsilonDecay: number;
  public inputDim: number;

  private serializeStateFn?: (state: S) => string;
  private toFeatureVectorFn?: (state: S, featureOrder?: string[]) => number[];
  private featureOrder?: string[];
  private normalization?: Record<string, any>;
  private replay: ReplayBuffer;
  private onlineNet!: tf.Sequential;
  private targetNet!: tf.Sequential;
  private optimizer!: tf.AdamOptimizer;

  private trackedStates = new Map<string, TrackedState>();
  private lastStateVec: number[] | null = null;
  private lastActionIdx: number | null = null;
  public lastPredictedAction: A | null = null;
  private stepCount = 0;
  private trainSteps = 0;
  private episodes = 0;
  private wins = 0;
  private episodeReward = 0;
  private lastEpisodeReward = 0;
  private currentScore = 0;
  private qValueSum = 0;
  private qValueCount = 0;
  private lastLoss: number | null = null;

  constructor(opts: DQNAgentOptions<S, A>) {
    ensureCpuBackend();
    this.actions = [...opts.actions];
    // Game defaults use tabular Q-learning alpha (~0.15); map large alphas safely to a neural LR
    this.learningRate = opts.alpha !== undefined && opts.alpha <= 0.05 ? Math.max(0.0001, opts.alpha) : DEFAULT_DQN_LR;
    this.gamma = opts.gamma ?? 0.95;
    this.hiddenUnits = opts.hiddenUnits ?? 64;
    this.batchSize = opts.batchSize ?? 32;
    this.targetSyncSteps = opts.targetSyncSteps ?? 40;
    this.epsilon = opts.epsilon ?? 0.35;
    this.epsilonMin = opts.epsilonMin ?? 0.05;
    this.epsilonDecay = opts.epsilonDecay ?? 0.93;
    this.inputDim = opts.stateSize ?? DEFAULT_DQN_FEATURE_DIM;
    this.serializeStateFn = opts.serializeState;
    this.toFeatureVectorFn = opts.toFeatureVector;
    this.featureOrder = opts.featureOrder ? [...opts.featureOrder] : undefined;
    this.normalization = opts.normalization ? { ...opts.normalization } : undefined;
    this.replay = new ReplayBuffer(opts.replayCapacity ?? 5000);

    this.buildNetworks();
  }

  private createNetwork(): tf.Sequential {
    const numActions = Math.max(1, this.actions.length);
    const secondHidden = Math.max(16, Math.round(this.hiddenUnits / 2));
    const model = tf.sequential();
    model.add(
      tf.layers.dense({
        inputShape: [this.inputDim],
        units: this.hiddenUnits,
        activation: "relu",
        kernelInitializer: "heNormal",
      })
    );
    model.add(
      tf.layers.dense({
        units: secondHidden,
        activation: "relu",
        kernelInitializer: "heNormal",
      })
    );
    model.add(
      tf.layers.dense({
        units: numActions,
        activation: "linear",
        kernelInitializer: "glorotUniform",
      })
    );
    return model;
  }

  private buildNetworks(): void {
    this.disposeNetworks();
    this.onlineNet = this.createNetwork();
    this.targetNet = this.createNetwork();
    this.syncTargetWeights();
    this.optimizer = tf.train.adam(this.learningRate);
  }

  private disposeNetworks(): void {
    if (this.onlineNet) {
      this.onlineNet.dispose();
    }
    if (this.targetNet) {
      this.targetNet.dispose();
    }
    if (this.optimizer) {
      this.optimizer.dispose();
    }
  }

  private syncTargetWeights(): void {
    const weights = this.onlineNet.getWeights();
    const cloned = weights.map((w) => w.clone());
    this.targetNet.setWeights(cloned);
    tf.dispose(cloned);
  }

  private encode(state: S): { stateKey: string; stateVec: number[] } {
    const stateKey = formatStateKey(state, this.serializeStateFn);
    const vecFn = this.toFeatureVectorFn
      ? (s: S) => this.toFeatureVectorFn!(s, this.featureOrder)
      : undefined;
    const stateVec = encodeStateVector(state, vecFn, this.inputDim);
    const existing = this.trackedStates.get(stateKey);
    if (existing) {
      existing.visits += 1;
      existing.stateVec = stateVec;
    } else {
      if (this.trackedStates.size >= 80) {
        // Evict least-visited entry to keep inspection bounded and responsive
        let victimKey: string | null = null;
        let minVisits = Infinity;
        for (const [k, v] of this.trackedStates.entries()) {
          if (v.visits < minVisits) {
            minVisits = v.visits;
            victimKey = k;
          }
        }
        if (victimKey) this.trackedStates.delete(victimKey);
      }
      this.trackedStates.set(stateKey, { stateKey, stateVec, visits: 1 });
    }
    return { stateKey, stateVec };
  }

  private predictVector(stateVec: number[]): number[] {
    return tf.tidy(() => {
      const input = tf.tensor2d([stateVec], [1, this.inputDim]);
      const out = this.onlineNet.predict(input) as tf.Tensor;
      return Array.from(out.dataSync());
    });
  }

  public predictQMap(state: S): Record<A, number> {
    const { stateVec } = this.encode(state);
    const qArr = this.predictVector(stateVec);
    const map = {} as Record<A, number>;
    this.actions.forEach((act, idx) => {
      const raw = qArr[idx] ?? 0;
      map[act] = Number.isFinite(raw) ? raw : 0;
    });
    return map;
  }

  public selectAction(state: S, validActions: A[] = this.actions): A {
    const candidates = validActions.length > 0 ? validActions : this.actions;
    const { stateVec } = this.encode(state);

    const qArr = this.predictVector(stateVec);
    const finiteQ = qArr.filter((v) => Number.isFinite(v));
    if (finiteQ.length > 0) {
      const meanQ = finiteQ.reduce((s, v) => s + v, 0) / finiteQ.length;
      this.qValueSum += meanQ;
      this.qValueCount += 1;
    }

    let bestVal = -Infinity;
    let bestList: A[] = [];
    for (const act of candidates) {
      const idx = this.actions.indexOf(act);
      const val = idx >= 0 && Number.isFinite(qArr[idx]) ? qArr[idx] : 0;
      if (val > bestVal) {
        bestVal = val;
        bestList = [act];
      } else if (val === bestVal) {
        bestList.push(act);
      }
    }
    const greedyAction = bestList.length > 0
      ? bestList[Math.floor(Math.random() * bestList.length)]
      : candidates[0];
    this.lastPredictedAction = greedyAction;

    let chosen = greedyAction;
    if (Math.random() < this.epsilon) {
      chosen = candidates[Math.floor(Math.random() * candidates.length)];
    }

    this.lastStateVec = stateVec;
    this.lastActionIdx = Math.max(0, this.actions.indexOf(chosen));
    return chosen;
  }

  public setScore(score: number): void {
    if (Number.isFinite(score)) {
      this.currentScore = score;
    }
  }

  public recordStep(
    state: S,
    action: A,
    reward: number,
    nextState: S,
    nextValidActions: A[],
    done = false
  ): void {
    const actionIdx = this.actions.indexOf(action);
    if (actionIdx < 0) return;

    const { stateVec } = this.encode(state);
    const { stateVec: nextStateVec } = this.encode(nextState);
    const validSet = new Set(nextValidActions.length > 0 ? nextValidActions : this.actions);
    const nextValidMask = this.actions.map((a) => validSet.has(a));

    const safeReward = Number.isFinite(reward) ? reward : 0;
    const clippedReward = Math.max(-250, Math.min(250, safeReward));
    this.episodeReward += safeReward;

    this.replay.add({
      stateVec,
      actionIdx,
      reward: clippedReward,
      nextStateVec,
      nextValidMask,
      done,
    });

    if (done) {
      this.lastStateVec = null;
      this.lastActionIdx = null;
    }

    this.stepCount += 1;

    // Train periodically once enough samples exist in replay memory
    if (this.replay.size >= Math.min(this.batchSize, 16) && this.stepCount % 2 === 0) {
      this.trainBatch();
    }
  }

  public trainBatch(): void {
    const batch = this.replay.sample(this.batchSize);
    const batchLen = batch.length;
    if (batchLen === 0) return;

    const numActions = Math.max(1, this.actions.length);
    const statesTensor = tf.tensor2d(
      batch.map((b) => b.stateVec),
      [batchLen, this.inputDim]
    );
    const nextStatesTensor = tf.tensor2d(
      batch.map((b) => b.nextStateVec),
      [batchLen, this.inputDim]
    );
    const rewardsTensor = tf.tensor1d(batch.map((b) => b.reward));
    const notDoneMask = tf.tensor1d(batch.map((b) => (b.done ? 0 : 1)));
    const actionIndices = tf.tensor1d(
      batch.map((b) => Math.min(numActions - 1, Math.max(0, b.actionIdx))),
      "int32"
    );
    const actionOneHot = tf.oneHot(actionIndices, numActions);

    const targets = tf.tidy(() => {
      const nextOnlineQ = this.onlineNet.predict(nextStatesTensor) as tf.Tensor2D;
      const nextTargetQ = this.targetNet.predict(nextStatesTensor) as tf.Tensor2D;
      const validMask = tf.tensor2d(
        batch.map((b) => b.nextValidMask.map((ok) => (ok ? 0 : -1e6))),
        [batchLen, numActions]
      );
      const bestNextActions = nextOnlineQ.add(validMask).argMax(1);
      const nextOneHot = tf.oneHot(bestNextActions, numActions);
      const selectedNextQ = nextTargetQ.mul(nextOneHot).sum(1);
      return rewardsTensor.add(selectedNextQ.mul(this.gamma).mul(notDoneMask));
    });

    const lossTensor = this.optimizer.minimize(() => {
      const qPreds = this.onlineNet.predict(statesTensor) as tf.Tensor2D;
      const predForAction = qPreds.mul(actionOneHot).sum(1);
      const absErr = predForAction.sub(targets).abs();
      const quad = absErr.minimum(1.0);
      const lin = absErr.sub(quad);
      return quad.square().mul(0.5).add(lin).mean() as tf.Scalar;
    }, true);

    if (lossTensor) {
      const lossVal = lossTensor.dataSync()[0];
      if (Number.isFinite(lossVal)) {
        this.lastLoss = Number(lossVal.toFixed(5));
      }
      lossTensor.dispose();
    }

    tf.dispose([
      statesTensor,
      nextStatesTensor,
      rewardsTensor,
      notDoneMask,
      actionIndices,
      actionOneHot,
      targets,
    ]);

    this.trainSteps += 1;
    if (this.trainSteps % this.targetSyncSteps === 0) {
      this.syncTargetWeights();
    }
  }

  public onEpisodeEnd(terminalPenalty: number, meta?: { won?: boolean; score?: number }): void {
    const safeTerminal = Number.isFinite(terminalPenalty) ? terminalPenalty : 0;
    const clippedTerminal = Math.max(-250, Math.min(250, safeTerminal));
    if (this.lastStateVec !== null && this.lastActionIdx !== null) {
      this.replay.add({
        stateVec: this.lastStateVec,
        actionIdx: this.lastActionIdx,
        reward: clippedTerminal,
        nextStateVec: this.lastStateVec,
        nextValidMask: this.actions.map(() => false),
        done: true,
      });
    }
    this.replay.applyTerminalShaping(clippedTerminal, this.gamma);
    this.lastStateVec = null;
    this.lastActionIdx = null;
    this.episodes += 1;
    if (meta?.won) this.wins += 1;
    if (typeof meta?.score === "number" && Number.isFinite(meta.score)) {
      this.currentScore = meta.score;
    }
    this.lastEpisodeReward = Number((this.episodeReward + safeTerminal).toFixed(3));
    this.episodeReward = 0;

    // Extra gradient passes at episode end to consolidate terminal feedback
    if (this.replay.size >= Math.min(this.batchSize, 12)) {
      this.trainBatch();
      this.trainBatch();
    }

    this.epsilon = Math.max(this.epsilonMin, Number((this.epsilon * this.epsilonDecay).toFixed(4)));
  }

  public reconfigure(opts: {
    actions?: A[];
    learningRate?: number;
    gamma?: number;
    hiddenUnits?: number;
    batchSize?: number;
    targetSyncSteps?: number;
    epsilonDecay?: number;
    replayCapacity?: number;
    featureOrder?: string[];
  }): void {
    const actionsChanged =
      opts.actions &&
      (opts.actions.length !== this.actions.length ||
        opts.actions.some((a, i) => a !== this.actions[i]));
    const featuresChanged =
      Array.isArray(opts.featureOrder) &&
      opts.featureOrder.length > 0 &&
      (!this.featureOrder ||
        opts.featureOrder.length !== this.featureOrder.length ||
        opts.featureOrder.some((f, i) => f !== this.featureOrder![i]));
    const hiddenChanged = opts.hiddenUnits !== undefined && opts.hiddenUnits !== this.hiddenUnits;
    const lrChanged = opts.learningRate !== undefined && opts.learningRate !== this.learningRate;

    if (opts.actions && opts.actions.length > 0) this.actions = [...opts.actions];
    if (opts.gamma !== undefined) this.gamma = opts.gamma;
    if (opts.batchSize !== undefined) this.batchSize = Math.max(8, opts.batchSize);
    if (opts.targetSyncSteps !== undefined) this.targetSyncSteps = Math.max(5, opts.targetSyncSteps);
    if (opts.epsilonDecay !== undefined) this.epsilonDecay = Math.min(0.999, Math.max(0.5, opts.epsilonDecay));
    if (opts.replayCapacity !== undefined) this.replay.resize(opts.replayCapacity);

    if (featuresChanged && opts.featureOrder) {
      this.featureOrder = [...opts.featureOrder];
      if (this.normalization?.mode === "ordered_numeric") {
        this.inputDim = Math.max(1, opts.featureOrder.length);
        this.normalization = { ...this.normalization, featureOrder: [...opts.featureOrder] };
      }
    }

    if (actionsChanged || hiddenChanged || featuresChanged) {
      if (opts.hiddenUnits !== undefined) this.hiddenUnits = Math.max(16, opts.hiddenUnits);
      if (opts.learningRate !== undefined) this.learningRate = Math.max(0.0001, opts.learningRate);
      this.replay.clear();
      this.trackedStates.clear();
      this.lastStateVec = null;
      this.lastActionIdx = null;
      this.buildNetworks();
      return;
    }

    if (lrChanged && opts.learningRate !== undefined) {
      this.learningRate = Math.max(0.0001, opts.learningRate);
      this.optimizer.dispose();
      this.optimizer = tf.train.adam(this.learningRate);
    }
  }

  public getTelemetry(): DQNTelemetry {
    const secondHidden = Math.max(16, Math.round(this.hiddenUnits / 2));
    return {
      framework: "TensorFlow.js",
      backend: tf.getBackend() || "cpu",
      episodes: this.episodes,
      wins: this.wins,
      winRate: this.episodes > 0 ? Number((this.wins / this.episodes).toFixed(4)) : 0,
      episodeReward: Number(this.episodeReward.toFixed(3)),
      lastEpisodeReward: this.lastEpisodeReward,
      score: this.currentScore,
      avgQValue: this.qValueCount > 0 ? Number((this.qValueSum / this.qValueCount).toFixed(4)) : 0,
      trainSteps: this.trainSteps,
      totalSteps: this.stepCount,
      replaySize: this.replay.size,
      replayCapacity: this.replay.capacity,
      lastLoss: this.lastLoss,
      epsilon: this.epsilon,
      learningRate: this.learningRate,
      gamma: this.gamma,
      batchSize: this.batchSize,
      hiddenUnits: this.hiddenUnits,
      targetSyncSteps: this.targetSyncSteps,
      inputDim: this.inputDim,
      paramCount: this.onlineNet.countParams(),
      layerShape: [this.inputDim, this.hiddenUnits, secondHidden, this.actions.length],
    };
  }

  public getTableEntries(): DQNTableEntry<A>[] {
    const items = Array.from(this.trackedStates.values());
    if (items.length === 0) return [];

    const qMatrix = tf.tidy(() => {
      const batchTensor = tf.tensor2d(
        items.map((item) => item.stateVec),
        [items.length, this.inputDim]
      );
      const preds = this.onlineNet.predict(batchTensor) as tf.Tensor2D;
      return preds.arraySync() as number[][];
    });

    const entries: DQNTableEntry<A>[] = items.map((item, rowIdx) => {
      const row = qMatrix[rowIdx] || [];
      const values = {} as Record<A, number>;
      let bestAction = this.actions[0];
      let bestValue = -Infinity;

      this.actions.forEach((act, actIdx) => {
        const val = Number.isFinite(row[actIdx]) ? row[actIdx] : 0;
        values[act] = val;
        if (val > bestValue) {
          bestValue = val;
          bestAction = act;
        }
      });

      return {
        stateKey: item.stateKey,
        values,
        bestAction,
        bestValue,
        visits: item.visits,
      };
    });

    return entries.sort((a, b) => b.visits - a.visits || Math.abs(b.bestValue) - Math.abs(a.bestValue));
  }

  public serializePolicy(): Record<string, any> {
    const weights = this.onlineNet.getWeights().map((w) => ({
      shape: [...w.shape],
      data: Array.from(w.dataSync()).map((v) => Number(v.toFixed(6))),
    }));

    return {
      modelType: "dqn",
      telemetry: this.getTelemetry(),
      inputDim: this.inputDim,
      layerShape: [this.inputDim, this.hiddenUnits, Math.max(16, Math.round(this.hiddenUnits / 2)), this.actions.length],
      featureOrder: this.featureOrder,
      normalization: this.normalization,
      weights,
    };
  }

  public reset(): void {
    this.replay.clear();
    this.trackedStates.clear();
    this.lastStateVec = null;
    this.lastActionIdx = null;
    this.stepCount = 0;
    this.trainSteps = 0;
    this.episodes = 0;
    this.wins = 0;
    this.episodeReward = 0;
    this.lastEpisodeReward = 0;
    this.currentScore = 0;
    this.qValueSum = 0;
    this.qValueCount = 0;
    this.lastLoss = null;
    this.epsilon = 0.35;
    this.buildNetworks();
  }
}
