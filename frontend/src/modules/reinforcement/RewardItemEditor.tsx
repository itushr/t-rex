import { ChevronDown, Trash2 } from "lucide-react";
import { Switch } from "../../components/ui/switch";
import type { RewardRuleDraft, RewardTriggerMode } from "./rewardTypes";

interface RewardItemEditorProps {
  rule: RewardRuleDraft;
  expanded: boolean;
  error?: string;
  onToggleExpand: () => void;
  onChange: (next: RewardRuleDraft) => void;
  onDelete: () => void;
}

const INPUT_CLS = "bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded px-2 py-1 font-mono text-[11px] text-white outline-none";
const MODES: readonly RewardTriggerMode[] = ["event", "when", "both"];

function ruleLabel(rule: RewardRuleDraft): string {
  if (rule.mode === "event") return rule.event.trim() || "(no event)";
  if (rule.mode === "when") return rule.when.trim() || "(no condition)";
  return [rule.event.trim() || "?", rule.when.trim() || "?"].join(" & ");
}

export function RewardItemEditor({
  rule, expanded, error, onToggleExpand, onChange, onDelete,
}: RewardItemEditorProps) {
  const hasError = Boolean(error);

  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Switch
            size="sm"
            checked={rule.enabled}
            onCheckedChange={(enabled) => onChange({ ...rule, enabled })}
            className="cursor-pointer data-[state=checked]:bg-white data-[state=unchecked]:bg-neutral-700 [&_[data-slot=switch-thumb]]:bg-neutral-950"
          />
          <button type="button" onClick={onToggleExpand} className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer">
            <span className={`font-mono text-xs truncate ${hasError ? "text-red-400" : rule.enabled ? "text-white" : "text-neutral-500"}`}>
              {ruleLabel(rule)}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <input
            type="text" value={rule.points} aria-label="Points" aria-invalid={hasError}
            onChange={(e) => onChange({ ...rule, points: e.target.value })}
            className={`w-14 bg-neutral-900 border ${hasError ? "border-red-700 text-red-400" : "border-neutral-800 text-white"} focus:border-neutral-600 rounded px-1.5 py-0.5 text-center font-mono text-[11px] tabular-nums outline-none`}
          />
          <button type="button" title="Delete reward" onClick={onDelete} className="p-1 text-neutral-500 hover:text-red-400 cursor-pointer">
            <Trash2 className="size-3.5" />
          </button>
          <button type="button" title={expanded ? "Collapse" : "Edit reward"} onClick={onToggleExpand} className="p-1 text-neutral-400 hover:text-white cursor-pointer">
            <ChevronDown className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {!expanded && hasError && <p className="mt-1 text-[11px] text-red-400 font-mono truncate">{error}</p>}

      {expanded && (
        <div className="mt-2.5 pl-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono text-neutral-400">Trigger</span>
            <div className="flex rounded bg-neutral-900 border border-neutral-800 p-0.5 text-[10px] font-mono">
              {MODES.map((m) => (
                <button
                  key={m} type="button" onClick={() => onChange({ ...rule, mode: m })}
                  className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${rule.mode === m ? "bg-neutral-700 text-white" : "text-neutral-400 hover:text-white"}`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {(rule.mode === "event" || rule.mode === "both") && (
            <input type="text" value={rule.event} placeholder="event name (e.g. obstacle_cleared)" onChange={(e) => onChange({ ...rule, event: e.target.value })} className={`${INPUT_CLS} w-full`} />
          )}
          {(rule.mode === "when" || rule.mode === "both") && (
            <input type="text" value={rule.when} placeholder="condition (e.g. speed > 10 && !crashed)" onChange={(e) => onChange({ ...rule, when: e.target.value })} className={`${INPUT_CLS} w-full`} />
          )}
          <input type="text" value={rule.points} placeholder="points (number or expr, e.g. -10 or speed * 0.1)" onChange={(e) => onChange({ ...rule, points: e.target.value })} className={`${INPUT_CLS} w-full`} />
          {hasError && <p className="text-[11px] text-red-400 font-mono">{error}</p>}
        </div>
      )}
    </div>
  );
}
