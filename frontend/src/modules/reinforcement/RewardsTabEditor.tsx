import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { RewardItemEditor } from "./RewardItemEditor";
import type { RewardRuleDraft } from "./rewardTypes";
import { validateRewardRules } from "./rewardValidation";

interface RewardsTabEditorProps {
  rewards: RewardRuleDraft[];
  knownVars?: ReadonlySet<string>;
  onChange: (next: RewardRuleDraft[]) => void;
}

export function RewardsTabEditor({ rewards, knownVars, onChange }: RewardsTabEditorProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showVars, setShowVars] = useState(false);

  const validation = useMemo(() => validateRewardRules(rewards, knownVars), [rewards, knownVars]);
  const varList = useMemo(() => (knownVars ? Array.from(knownVars).sort() : []), [knownVars]);

  const handleAdd = () => {
    const id = `reward-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: RewardRuleDraft = {
      id,
      enabled: true,
      mode: "when",
      event: "",
      when: "",
      points: "1",
    };
    onChange([...rewards, next]);
    setExpandedId(id);
  };

  const handleUpdate = (id: string, updated: RewardRuleDraft) =>
    onChange(rewards.map((r) => (r.id === id ? updated : r)));

  const handleDelete = (id: string) => {
    onChange(rewards.filter((r) => r.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  return (
    <div className="px-5 py-3 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-accent/50 text-xs">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800">
        <button
          type="button"
          onClick={() => setShowVars((v) => !v)}
          className="text-[11px] font-mono text-neutral-400 hover:text-white cursor-pointer"
        >
          {showVars ? "Hide variables" : `Variables (${varList.length})`}
        </button>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 text-[11px] font-mono text-white hover:underline cursor-pointer"
        >
          <Plus className="size-3.5" /> Add reward
        </button>
      </div>

      {showVars && varList.length > 0 && (
        <div className="py-2 border-b border-neutral-800 flex flex-wrap gap-1">
          {varList.map((v) => (
            <span key={v} className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 font-mono text-[10px] text-neutral-300">
              {v}
            </span>
          ))}
        </div>
      )}

      {rewards.length === 0 ? (
        <p className="py-4 text-center text-neutral-500 font-mono text-[11px]">
          No reward rules configured. Click “Add reward” to create one.
        </p>
      ) : (
        <div className="divide-y divide-neutral-800">
          {rewards.map((rule) => (
            <RewardItemEditor
              key={rule.id}
              rule={rule}
              expanded={expandedId === rule.id}
              error={validation.entryErrors[rule.id]}
              onToggleExpand={() => setExpandedId((cur) => (cur === rule.id ? null : rule.id))}
              onChange={(updated) => handleUpdate(rule.id, updated)}
              onDelete={() => handleDelete(rule.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
