import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { RewardTriggerMode } from "../../reinforcement/rewardTypes";
import { validateRewardRules } from "../../reinforcement/rewardValidation";
import { VariablesDrawer } from "../components/VariablesDrawer";
import type { AllowedVariableInfo, ChallengeRewardDraft } from "../types";

const TRIGGER_MODES: readonly RewardTriggerMode[] = ["event", "when", "both"];

interface RewardsTabProps {
  rewards: ChallengeRewardDraft[];
  variables: AllowedVariableInfo[];
  knownVars: ReadonlySet<string>;
  readOnly: boolean;
  onChange: (next: ChallengeRewardDraft[]) => void;
}

function rewardSummary(rule: ChallengeRewardDraft): string {
  if (rule.title) return rule.title;
  if (rule.mode === "event") return rule.event.trim() || "(no event)";
  if (rule.mode === "when") return rule.when.trim() || "(no condition)";
  return [rule.event.trim() || "?", rule.when.trim() || "?"].join(" & ");
}

export function RewardsTab({
  rewards,
  variables,
  knownVars,
  readOnly,
  onChange,
}: RewardsTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const validation = useMemo(
    () => validateRewardRules(rewards, knownVars),
    [rewards, knownVars]
  );

  const handleAdd = () => {
    if (readOnly) return;
    const id = `reward-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: ChallengeRewardDraft = {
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

  const handleUpdate = (id: string, patch: Partial<ChallengeRewardDraft>) => {
    if (readOnly) return;
    onChange(
      rewards.map((r) => (r.id === id && !r.locked ? { ...r, ...patch } : r))
    );
  };

  const handleDelete = (id: string) => {
    if (readOnly) return;
    const target = rewards.find((r) => r.id === id);
    if (target?.locked) return;
    onChange(rewards.filter((r) => r.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  return (
    <div className="flex flex-col h-full">
      <VariablesDrawer
        variables={variables}
        rightAction={
          !readOnly ? (
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-foreground/85 hover:text-foreground cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>Add reward</span>
            </button>
          ) : undefined
        }
      />

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
        {rewards.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No reward rules configured yet.
          </div>
        ) : (
          rewards.map((rule) => {
            const expanded = expandedId === rule.id;
            const err = validation.entryErrors[rule.id];
            const itemDisabled = readOnly || Boolean(rule.locked);

            return (
              <div key={rule.id} className="px-6 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Switch
                      size="default"
                      checked={rule.enabled}
                      disabled={itemDisabled}
                      aria-label={`Toggle ${rewardSummary(rule)}`}
                      onCheckedChange={(enabled) => handleUpdate(rule.id, { enabled })}
                      className="cursor-pointer disabled:cursor-not-allowed"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((cur) => (cur === rule.id ? null : rule.id))
                      }
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {expanded ? (
                        <ChevronDown className="size-4 text-muted-foreground shrink-0" />
                      ) : (
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                      )}
                      <span
                        className={`text-[15px] truncate ${
                          err
                            ? "text-destructive font-medium"
                            : rule.enabled
                              ? "text-foreground font-medium"
                              : "text-muted-foreground line-through"
                        }`}
                      >
                        {rewardSummary(rule)}
                      </span>
                      {rule.locked && (
                        <Lock
                          className="size-3.5 text-muted-foreground shrink-0"
                          aria-label="Locked"
                        />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      disabled={itemDisabled}
                      value={rule.points}
                      aria-label="Points"
                      onChange={(e) => handleUpdate(rule.id, { points: e.target.value })}
                      className={`w-20 h-8 rounded-lg bg-background border px-2 text-center font-mono text-sm tabular-nums outline-none disabled:opacity-60 ${
                        err
                          ? "border-destructive text-destructive"
                          : "border-input text-foreground focus:border-ring"
                      }`}
                    />
                    {!itemDisabled && (
                      <button
                        type="button"
                        onClick={() => handleDelete(rule.id)}
                        title="Delete reward"
                        aria-label="Delete reward"
                        className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="mt-3.5 pl-14 space-y-3">
                    {rule.desc && (
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {rule.desc}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-muted-foreground">
                        Trigger
                      </span>
                      <div className="inline-flex h-8 items-center rounded-lg bg-muted p-0.5 text-xs font-mono">
                        {TRIGGER_MODES.map((m) => (
                          <button
                            key={m}
                            type="button"
                            disabled={itemDisabled}
                            onClick={() => handleUpdate(rule.id, { mode: m })}
                            className={`h-full px-2.5 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed ${
                              rule.mode === m
                                ? "bg-card text-foreground font-medium"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(rule.mode === "event" || rule.mode === "both") && (
                      <input
                        type="text"
                        disabled={itemDisabled}
                        value={rule.event}
                        placeholder="event name (e.g. obstacle_cleared)"
                        onChange={(e) => handleUpdate(rule.id, { event: e.target.value })}
                        className="w-full h-9 rounded-lg bg-background border border-input px-3 font-mono text-sm text-foreground outline-none focus:border-ring disabled:opacity-60"
                      />
                    )}

                    {(rule.mode === "when" || rule.mode === "both") && (
                      <input
                        type="text"
                        disabled={itemDisabled}
                        value={rule.when}
                        placeholder="condition (e.g. speed > 10 && !crashed)"
                        onChange={(e) => handleUpdate(rule.id, { when: e.target.value })}
                        className="w-full h-9 rounded-lg bg-background border border-input px-3 font-mono text-sm text-foreground outline-none focus:border-ring disabled:opacity-60"
                      />
                    )}
                  </div>
                )}

                {err && (
                  <p className="mt-2 pl-14 text-[13px] font-mono text-destructive">
                    {err}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
