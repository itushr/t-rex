import type { DQNTableEntry, DQNTelemetry } from "../model/dqnAgent";

export interface DQNInspectContentProps {
  entries: DQNTableEntry<any>[];
  telemetry?: DQNTelemetry;
  actions?: string[];
  stateHeader?: string;
  activeTab?: string;
}

export function DQNInspectContent({
  entries,
  telemetry,
  actions,
  stateHeader,
  activeTab = "q-values",
}: DQNInspectContentProps) {
  const inferredActs =
    entries.length > 0 && entries[0]?.values ? Object.keys(entries[0].values) : [];
  const acts = actions && actions.length > 0 ? actions : inferredActs;

  if (activeTab === "architecture") {
    const shape = telemetry?.layerShape ?? [64, 64, 32, acts.length || 3];
    const replayPct = telemetry
      ? Math.min(100, Math.round((telemetry.replaySize / Math.max(1, telemetry.replayCapacity)) * 100))
      : 0;

    return (
      <div className="p-5 max-h-80 overflow-y-auto space-y-3 font-mono text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
            <div className="text-[10px] text-neutral-400">Engine</div>
            <div className="text-white font-semibold mt-0.5">{telemetry?.framework ?? "TensorFlow.js"}</div>
            <div className="text-[10px] text-emerald-400">{telemetry?.backend ?? "cpu"} backend</div>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
            <div className="text-[10px] text-neutral-400">Trainable Params</div>
            <div className="text-white font-semibold mt-0.5">
              {telemetry?.paramCount?.toLocaleString() ?? "—"}
            </div>
            <div className="text-[10px] text-neutral-400">Double-DQN + Huber</div>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
            <div className="text-[10px] text-neutral-400">Train Steps</div>
            <div className="text-white font-semibold mt-0.5">{telemetry?.trainSteps ?? 0}</div>
            <div className="text-[10px] text-neutral-400">
              Sync / {telemetry?.targetSyncSteps ?? 40} steps
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
            <div className="text-[10px] text-neutral-400">Huber Loss</div>
            <div className="text-white font-semibold mt-0.5">
              {telemetry?.lastLoss !== null && telemetry?.lastLoss !== undefined
                ? telemetry.lastLoss.toFixed(4)
                : "Warmup"}
            </div>
            <div className="text-[10px] text-neutral-400">
              ε = {(telemetry?.epsilon ?? 0.35).toFixed(3)} · Q̄ = {(telemetry?.avgQValue ?? 0).toFixed(2)}
            </div>
          </div>
        </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
              <div className="text-[10px] text-neutral-400">Ep Reward</div>
              <div className="text-white font-semibold mt-0.5">{(telemetry?.episodeReward ?? 0).toFixed(1)}</div>
              <div className="text-[10px] text-neutral-400">Prev: {(telemetry?.lastEpisodeReward ?? 0).toFixed(1)}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
              <div className="text-[10px] text-neutral-400">Score</div>
              <div className="text-white font-semibold mt-0.5">{telemetry?.score ?? 0}</div>
              <div className="text-[10px] text-neutral-400">Current ep</div>
            </div>
            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
              <div className="text-[10px] text-neutral-400">Win Rate</div>
              <div className="text-emerald-400 font-semibold mt-0.5">{((telemetry?.winRate ?? 0) * 100).toFixed(1)}%</div>
              <div className="text-[10px] text-neutral-400">{telemetry?.wins ?? 0} / {telemetry?.episodes ?? 0}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
              <div className="text-[10px] text-neutral-400">Avg Q-Value</div>
              <div className="text-white font-semibold mt-0.5">{(telemetry?.avgQValue ?? 0).toFixed(3)}</div>
              <div className="text-[10px] text-neutral-400">Online net</div>
            </div>
          </div>

        <div className="p-3 rounded-xl bg-neutral-900/50 border border-neutral-800 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-neutral-300">
            <span>Q-Network MLP Topology</span>
            <span className="text-neutral-400">Adam lr={telemetry?.learningRate ?? 0.002}</span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            {[
              { label: "Recorder Vec", units: shape[0], act: "Continuous" },
              { label: "Dense 1", units: shape[1], act: "ReLU" },
              { label: "Dense 2", units: shape[2], act: "ReLU" },
              { label: "Q-Output", units: shape[3], act: "Linear" },
            ].map((layer, idx) => (
              <div
                key={idx}
                className="flex-1 p-2 rounded-lg bg-neutral-950 border border-neutral-800 text-center"
              >
                <div className="text-[10px] text-neutral-400">{layer.label}</div>
                <div className="text-sm font-bold text-white my-0.5">{layer.units}</div>
                <div className="text-[10px] text-emerald-400">{layer.act}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-neutral-900/50 border border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-neutral-300">Experience Replay Buffer</span>
            <span className="text-neutral-400">
              {telemetry?.replaySize ?? 0} / {telemetry?.replayCapacity ?? 5000} ({replayPct}%)
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-neutral-800 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all"
              style={{ width: `${replayPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-neutral-400 font-mono">
        DQN replay memory is empty. Run the game to record transitions and train the TensorFlow.js network!
      </div>
    );
  }

  return (
    <div className="p-4 max-h-80 overflow-y-auto space-y-3">
      {telemetry && (
        <div className="flex flex-wrap items-center gap-3 px-3 py-2 rounded-xl bg-neutral-900/60 border border-neutral-800 font-mono text-[11px] text-neutral-300">
          <span>
            TF.js <strong className="text-white">{telemetry.backend}</strong>
          </span>
          <span>
            Steps: <strong className="text-white">{telemetry.trainSteps}</strong>
          </span>
          <span>
            Replay: <strong className="text-white">{telemetry.replaySize}</strong>
          </span>
          <span>
            Loss:{" "}
            <strong className="text-emerald-400">
              {telemetry.lastLoss !== null ? telemetry.lastLoss.toFixed(4) : "—"}
            </strong>
          </span>
          <span>
            ε: <strong className="text-white">{telemetry.epsilon.toFixed(3)}</strong>
          </span>
          <span>
            EpR: <strong className="text-white">{telemetry.episodeReward.toFixed(1)}</strong>
          </span>
          <span>
            Q̄: <strong className="text-white">{telemetry.avgQValue.toFixed(2)}</strong>
          </span>
          <span>
            Win: <strong className="text-emerald-400">{(telemetry.winRate * 100).toFixed(0)}%</strong>
          </span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs border-collapse">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-[11px]">
              <th className="py-2 px-3">{stateHeader ?? "State"}</th>
              {acts.map((act) => (
                <th key={act} className="py-2 px-3 text-right capitalize">
                  {act}
                </th>
              ))}
              <th className="py-2 px-3 text-center">Best</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800/60">
            {entries.map((e, idx) => (
              <tr key={idx} className="hover:bg-neutral-900/40">
                <td className="py-2 px-3 font-medium text-white">{e.stateKey}</td>
                {acts.map((act) => {
                  const val = (e.values as any)[act] ?? 0;
                  const isBest = e.bestAction === act;
                  return (
                    <td
                      key={act}
                      className={`py-2 px-3 text-right ${
                        isBest ? "text-emerald-400 font-bold" : "text-neutral-400"
                      }`}
                    >
                      {val.toFixed(2)}
                    </td>
                  );
                })}
                <td className="py-2 px-3 text-center">
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    {e.bestAction}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default DQNInspectContent;
