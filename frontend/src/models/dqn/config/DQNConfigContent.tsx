import { Lock } from "lucide-react";
import type { RLConfigContentProps } from "@/types/rl";

export function DQNConfigContent({
  draft,
  onChangeDraft,
  config,
  activeTab = "parameters",
}: RLConfigContentProps) {
  const features = config.featureDefs ?? [];
  const states = config.stateDefs ?? [];
  const actions =
    config.availableActions ??
    draft.actions.map((a) => ({ key: a, label: String(a).toUpperCase() }));

  const lr = typeof draft.dqnLr === "number" ? draft.dqnLr : 0.002;
  const batchSize = typeof draft.batchSize === "number" ? draft.batchSize : 32;
  const hiddenUnits = typeof draft.hiddenUnits === "number" ? draft.hiddenUnits : 64;
  const targetSyncSteps = typeof draft.targetSyncSteps === "number" ? draft.targetSyncSteps : 40;
  const epsilonDecay = typeof draft.epsilonDecay === "number" ? draft.epsilonDecay : 0.93;

  const allFeatureIds = features.map((f) => f.id);
  const selectedFeatures =
    Array.isArray(draft.selectedFeatures) && draft.selectedFeatures.length > 0
      ? draft.selectedFeatures
      : allFeatureIds;

  const toggleFeature = (id: string) => {
    const isSelected = selectedFeatures.includes(id);
    if (isSelected && selectedFeatures.length <= 1) return;
    const nextSet = new Set(selectedFeatures);
    if (isSelected) nextSet.delete(id);
    else nextSet.add(id);
    onChangeDraft({
      ...draft,
      selectedFeatures: allFeatureIds.filter((fid) => nextSet.has(fid)),
    });
  };

  const selectAllFeatures = () => {
    onChangeDraft({ ...draft, selectedFeatures: allFeatureIds });
  };

  const toggleAction = (act: any) => {
    if (draft.actions.includes(act) && draft.actions.length <= 1) return;
    const next = draft.actions.includes(act)
      ? draft.actions.filter((a) => a !== act)
      : [...draft.actions, act];
    onChangeDraft({ ...draft, actions: next });
  };

  const toggleReward = (k: string) => {
    onChangeDraft({
      ...draft,
      enabledRewards: { ...draft.enabledRewards, [k]: !draft.enabledRewards[k] },
    });
  };

  const updateReward = (k: string, val: number) => {
    onChangeDraft({ ...draft, rewards: { ...draft.rewards, [k]: val } });
  };

  return (
    <div className="p-5 max-h-64 overflow-y-auto space-y-2.5 text-xs">
      {activeTab === "parameters" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-white">Adam Learning Rate (lr)</span>
              <span className="text-[10px] text-neutral-400">TensorFlow.js optimizer step size</span>
            </div>
            <input
              type="number"
              step="0.0005"
              min="0.0001"
              max="0.05"
              value={lr}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  dqnLr: Math.min(0.05, Math.max(0.0001, parseFloat(e.target.value) || 0.002)),
                })
              }
              className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white"
            />
          </div>

          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-white">Discount Factor (γ)</span>
              <span className="text-[10px] text-neutral-400">Future reward discount</span>
            </div>
            <input
              type="number"
              step="0.01"
              min="0"
              max="0.99"
              value={draft.gamma}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  gamma: Math.min(0.99, Math.max(0, parseFloat(e.target.value) || 0)),
                })
              }
              className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white"
            />
          </div>

          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-white">Replay Batch Size</span>
              <span className="text-[10px] text-neutral-400">Samples per Double-DQN update</span>
            </div>
            <input
              type="number"
              step="8"
              min="8"
              max="128"
              value={batchSize}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  batchSize: Math.min(128, Math.max(8, parseInt(e.target.value, 10) || 32)),
                })
              }
              className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white"
            />
          </div>

          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-white">Hidden Units (Dense 1)</span>
              <span className="text-[10px] text-neutral-400">Rebuilding resets weights</span>
            </div>
            <input
              type="number"
              step="16"
              min="16"
              max="256"
              value={hiddenUnits}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  hiddenUnits: Math.min(256, Math.max(16, parseInt(e.target.value, 10) || 64)),
                })
              }
              className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white"
            />
          </div>

          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-white">Target Sync Interval</span>
              <span className="text-[10px] text-neutral-400">Steps between target net copies</span>
            </div>
            <input
              type="number"
              step="5"
              min="5"
              max="500"
              value={targetSyncSteps}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  targetSyncSteps: Math.min(500, Math.max(5, parseInt(e.target.value, 10) || 40)),
                })
              }
              className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white"
            />
          </div>

          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-white">Epsilon Decay (ε)</span>
              <span className="text-[10px] text-neutral-400">Per-episode exploration decay</span>
            </div>
            <input
              type="number"
              step="0.01"
              min="0.5"
              max="0.999"
              value={epsilonDecay}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  epsilonDecay: Math.min(0.999, Math.max(0.5, parseFloat(e.target.value) || 0.93)),
                })
              }
              className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white"
            />
          </div>
        </div>
      )}

      {activeTab === "rewards" &&
        Object.keys(draft.rewards).map((k) => (
          <div
            key={k}
            className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 hover:bg-neutral-800/50"
          >
            <label className="flex items-center gap-3 cursor-pointer flex-1">
              <input
                type="checkbox"
                checked={Boolean(draft.enabledRewards[k])}
                onChange={() => toggleReward(k)}
                className="rounded accent-white size-3.5"
              />
              <span className="font-mono capitalize">{String(k).replace(/_/g, " ")}</span>
            </label>
            <input
              type="number"
              step="any"
              value={draft.rewards[k]}
              onChange={(e) => updateReward(k, parseFloat(e.target.value) || 0)}
              className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white"
            />
          </div>
        ))}

      {activeTab === "actions" &&
        actions.map((a) => (
          <label
            key={a.key}
            className="flex items-center gap-3 p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50"
          >
            <input
              type="checkbox"
              checked={draft.actions.includes(a.key)}
              onChange={() => toggleAction(a.key)}
              className="rounded accent-white size-3.5"
            />
            <span className="font-mono">{a.label}</span>
          </label>
        ))}

      {(activeTab === "inputs" || activeTab === "states") &&
        (features.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-mono text-neutral-400">
              <span>
                {selectedFeatures.length} / {features.length} inputs active
              </span>
              {selectedFeatures.length < features.length && (
                <button
                  type="button"
                  onClick={selectAllFeatures}
                  className="text-white hover:underline cursor-pointer"
                >
                  Select all
                </button>
              )}
            </div>
            {features.map((f) => {
              const checked = selectedFeatures.includes(f.id);
              return (
                <label
                  key={f.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFeature(f.id)}
                      className="rounded accent-white size-3.5 shrink-0"
                    />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="font-mono font-semibold text-white truncate">{f.id}</span>
                      <span className="text-[10px] text-neutral-400">{f.desc}</span>
                    </div>
                  </div>
                  {f.category && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700 shrink-0">
                      {f.category}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        ) : (
          states.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-900/40 border border-neutral-800/80"
            >
              <div className="flex flex-col gap-0.5">
                <span className="font-mono font-semibold text-white">{s.label}</span>
                <span className="text-[10px] text-neutral-400">{s.desc}</span>
              </div>
              <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700">
                <Lock className="size-2.5 text-neutral-400" /> Encoded Vector
              </span>
            </div>
          ))
        ))}
    </div>
  );
}

export default DQNConfigContent;
