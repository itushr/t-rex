import { Lock } from "lucide-react";
import type { RLConfigContentProps } from "@/types/rl";

export type QConfigContentProps = RLConfigContentProps;

export function QConfigContent({ draft, onChangeDraft, config, activeTab = "parameters" }: QConfigContentProps) {
  const states = config.stateDefs ?? [];
  const actions = config.availableActions ?? draft.actions.map((a) => ({ key: a, label: String(a).toUpperCase() }));

  const toggleAction = (act: any) => {
    if (draft.actions.includes(act) && draft.actions.length <= 1) return;
    const next = draft.actions.includes(act) ? draft.actions.filter((a) => a !== act) : [...draft.actions, act];
    onChangeDraft({ ...draft, actions: next });
  };

  const toggleReward = (k: string) => {
    onChangeDraft({ ...draft, enabledRewards: { ...draft.enabledRewards, [k]: !draft.enabledRewards[k] } });
  };

  const updateReward = (k: string, val: number) => {
    onChangeDraft({ ...draft, rewards: { ...draft.rewards, [k]: val } });
  };

  return (
    <div className="p-5 max-h-64 overflow-y-auto space-y-2.5 text-xs">
      {activeTab === "parameters" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5"><span className="font-mono text-white">Learning Rate (α)</span><span className="text-[10px] text-neutral-400">Step size for Q updates</span></div>
            <input type="number" step="0.01" min="0.01" max="1" value={draft.alpha} onChange={(e) => onChangeDraft({ ...draft, alpha: Math.max(0.01, parseFloat(e.target.value) || 0.01) })} className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white" />
          </div>
          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <div className="flex flex-col gap-0.5"><span className="font-mono text-white">Discount Factor (γ)</span><span className="text-[10px] text-neutral-400">Future reward discount</span></div>
            <input type="number" step="0.01" min="0" max="0.99" value={draft.gamma} onChange={(e) => onChangeDraft({ ...draft, gamma: Math.min(0.99, Math.max(0, parseFloat(e.target.value) || 0)) })} className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white" />
          </div>
          <label className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50">
            <div className="flex flex-col gap-0.5 pr-3">
              <span className="font-mono text-white">Epsilon Exploration (ε)</span>
              <span className="text-[10px] text-neutral-400">Disable to run greedy policy (ε = 0) without saving</span>
            </div>
            <input
              type="checkbox"
              checked={draft.epsilonEnabled !== false}
              onChange={() => onChangeDraft({ ...draft, epsilonEnabled: draft.epsilonEnabled === false })}
              className="rounded accent-white size-3.5 shrink-0"
            />
          </label>
        </div>
      )}
      {activeTab === "rewards" && Object.keys(draft.rewards).map((k) => (
        <div key={k} className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 hover:bg-neutral-800/50">
          <label className="flex items-center gap-3 cursor-pointer flex-1">
            <input type="checkbox" checked={Boolean(draft.enabledRewards[k])} onChange={() => toggleReward(k)} className="rounded accent-white size-3.5" />
            <span className="font-mono capitalize">{String(k).replace(/_/g, " ")}</span>
          </label>
          <input type="number" step="any" value={draft.rewards[k]} onChange={(e) => updateReward(k, parseFloat(e.target.value) || 0)} className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white" />
        </div>
      ))}
      {activeTab === "actions" && actions.map((a) => (
        <label key={a.key} className="flex items-center gap-3 p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50">
          <input type="checkbox" checked={draft.actions.includes(a.key)} onChange={() => toggleAction(a.key)} className="rounded accent-white size-3.5" />
          <span className="font-mono">{a.label}</span>
        </label>
      ))}
      {activeTab === "states" && states.map((s) => (
        <div key={s.key} className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-900/40 border border-neutral-800/80">
          <div className="flex flex-col gap-0.5"><span className="font-mono font-semibold text-white">{s.label}</span><span className="text-[10px] text-neutral-400">{s.desc}</span></div>
          <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700"><Lock className="size-2.5 text-neutral-400" /> Non-editable</span>
        </div>
      ))}
    </div>
  );
}

export default QConfigContent;
