import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Plus, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import type { RewardTriggerMode } from "../../reinforcement/rewardTypes";
import { validateRewardRules } from "../../reinforcement/rewardValidation";
import { InfoTooltip } from "../components/OptionRow";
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

  const variableText =
    variables.length > 0 ? variables.map((v) => v.name).join(", ") : "none";

  return (
    <div className="px-6 py-5 space-y-6">
      {/* Allowed game variables (plain non-editable text matching Features tab) */}
      <p className="text-[15px] leading-relaxed text-foreground/85 select-text">
        <span className="text-muted-foreground">game variables: </span>
        <span className="font-mono text-sm text-foreground">{variableText}</span>
      </p>

      <div className="space-y-3">
        {rewards.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No reward rules configured yet.
          </p>
        ) : (
          rewards.map((rule) => {
            const expanded = expandedId === rule.id;
            const err = validation.entryErrors[rule.id];
            const itemDisabled = readOnly || Boolean(rule.locked);

            return (
              <div key={rule.id} className="space-y-1.5">
                <div
                  className={`flex items-center justify-between gap-3 min-w-0 ${
                    !rule.enabled ? "opacity-55" : ""
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {itemDisabled ? (
                      <span
                        className="size-5 shrink-0 inline-flex items-center justify-center text-muted-foreground"
                        title="Locked rule"
                      >
                        <Lock className="size-3.5" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDelete(rule.id)}
                        title="Remove reward"
                        aria-label={`Remove ${rewardSummary(rule)}`}
                        className="size-5 shrink-0 inline-flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                      >
                        <X className="size-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((cur) => (cur === rule.id ? null : rule.id))
                      }
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {expanded ? (
                        <ChevronDown className="size-4 text-muted-foreground shrink-0" />
                      ) : (
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                      )}
                      <span
                        className={`font-mono text-[15px] truncate ${
                          err
                            ? "text-destructive"
                            : rule.enabled
                              ? "text-foreground"
                              : "text-muted-foreground line-through"
                        }`}
                      >
                        {rewardSummary(rule)}
                      </span>
                    </button>

                    <InfoTooltip text={rule.desc} />
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <input
                      type="text"
                      disabled={itemDisabled}
                      value={rule.points}
                      aria-label="Points"
                      spellCheck={false}
                      onChange={(e) =>
                        handleUpdate(rule.id, { points: e.target.value })
                      }
                      className={`w-16 bg-transparent border-0 outline-none focus:outline-none p-0 text-right font-mono text-sm tabular-nums ${
                        err ? "text-destructive" : "text-foreground"
                      }`}
                    />

                    <Switch
                      size="sm"
                      checked={rule.enabled}
                      disabled={itemDisabled}
                      aria-label={`Toggle ${rewardSummary(rule)}`}
                      onCheckedChange={(enabled) =>
                        handleUpdate(rule.id, { enabled })
                      }
                      className="cursor-pointer disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                {expanded && (
                  <div className="pl-8 pt-1 space-y-2 border-l border-border/50 ml-2.5">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="text-muted-foreground">trigger:</span>
                      <div className="inline-flex items-center gap-1">
                        {TRIGGER_MODES.map((m) => (
                          <button
                            key={m}
                            type="button"
                            disabled={itemDisabled}
                            onClick={() => handleUpdate(rule.id, { mode: m })}
                            className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer disabled:cursor-not-allowed ${
                              rule.mode === m
                                ? "bg-accent text-foreground font-medium"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(rule.mode === "event" || rule.mode === "both") && (
                      <div className="flex items-center gap-2 font-mono text-sm">
                        <span className="text-muted-foreground shrink-0">
                          event =
                        </span>
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={rule.event}
                          placeholder="obstacle_cleared"
                          spellCheck={false}
                          onChange={(e) =>
                            handleUpdate(rule.id, { event: e.target.value })
                          }
                          className="flex-1 min-w-0 bg-transparent border-0 outline-none focus:outline-none p-0 text-foreground placeholder:text-muted-foreground/50"
                        />
                      </div>
                    )}

                    {(rule.mode === "when" || rule.mode === "both") && (
                      <div className="flex items-center gap-2 font-mono text-sm">
                        <span className="text-muted-foreground shrink-0">
                          when =
                        </span>
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={rule.when}
                          placeholder="speed > 10 && !crashed"
                          spellCheck={false}
                          onChange={(e) =>
                            handleUpdate(rule.id, { when: e.target.value })
                          }
                          className="flex-1 min-w-0 bg-transparent border-0 outline-none focus:outline-none p-0 text-foreground placeholder:text-muted-foreground/50"
                        />
                      </div>
                    )}
                  </div>
                )}

                {err && (
                  <p className="pl-8 text-xs font-mono text-destructive">{err}</p>
                )}
              </div>
            );
          })
        )}

        {!readOnly && (
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-2 pt-1 text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Add reward</span>
          </button>
        )}
      </div>
    </div>
  );
}
