import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Plus, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { validateStateEntries } from "../../reinforcement/stateValidation";
import { InfoTooltip } from "../components/OptionRow";
import type { AllowedVariableInfo, ChallengeStateDraft } from "../types";

interface StatesTabProps {
  states: ChallengeStateDraft[];
  variables: AllowedVariableInfo[];
  knownVars: ReadonlySet<string>;
  readOnly: boolean;
  onChange: (next: ChallengeStateDraft[]) => void;
}

export function StatesTab({
  states,
  variables,
  knownVars,
  readOnly,
  onChange,
}: StatesTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const validation = useMemo(
    () => validateStateEntries(states, knownVars),
    [states, knownVars]
  );

  const handleAdd = () => {
    if (readOnly) return;
    const id = `state-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: ChallengeStateDraft = {
      id,
      key: `state_${states.length + 1}`,
      enabled: true,
      mode: "expr",
      expr: variables[0]?.name ?? "",
      cases: [{ when: "", value: "" }],
      defaultValue: "default",
    };
    onChange([...states, next]);
    setExpandedId(id);
  };

  const handleUpdate = (id: string, patch: Partial<ChallengeStateDraft>) => {
    if (readOnly) return;
    onChange(
      states.map((s) => (s.id === id && !s.locked ? { ...s, ...patch } : s))
    );
  };

  const handleDelete = (id: string) => {
    if (readOnly) return;
    const target = states.find((s) => s.id === id);
    if (target?.locked) return;
    onChange(states.filter((s) => s.id !== id));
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
        {states.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No states configured yet.
          </p>
        ) : (
          states.map((entry) => {
            const itemDisabled = readOnly || Boolean(entry.locked);
            const expanded = expandedId === entry.id;
            const err = validation.entryErrors[entry.id];

            return (
              <div key={entry.id} className="space-y-1.5">
                <div
                  className={`flex items-center justify-between gap-3 min-w-0 ${
                    !entry.enabled ? "opacity-55" : ""
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {itemDisabled ? (
                      <span
                        className="size-5 shrink-0 inline-flex items-center justify-center text-muted-foreground"
                        title="Locked state"
                      >
                        <Lock className="size-3.5" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDelete(entry.id)}
                        title="Remove state"
                        aria-label={`Remove ${entry.key || "state"}`}
                        className="size-5 shrink-0 inline-flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                      >
                        <X className="size-4" />
                      </button>
                    )}

                    {entry.mode === "discrete" && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId((cur) =>
                            cur === entry.id ? null : entry.id
                          )
                        }
                        aria-label={expanded ? "Collapse cases" : "Expand cases"}
                        className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                      >
                        {expanded ? (
                          <ChevronDown className="size-4" />
                        ) : (
                          <ChevronRight className="size-4" />
                        )}
                      </button>
                    )}

                    {entry.mode === "expr" ? (
                      <div className="flex items-center gap-1.5 min-w-0 flex-1 font-mono text-[15px]">
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={entry.key}
                          placeholder="state_key"
                          spellCheck={false}
                          onChange={(e) =>
                            handleUpdate(entry.id, { key: e.target.value })
                          }
                          className={`w-36 sm:w-44 shrink-0 bg-transparent border-0 outline-none focus:outline-none p-0 ${
                            err ? "text-destructive" : "text-foreground"
                          } placeholder:text-muted-foreground/50`}
                        />
                        <span className="text-muted-foreground shrink-0">=</span>
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={entry.expr}
                          placeholder="floor(speed)"
                          spellCheck={false}
                          onChange={(e) =>
                            handleUpdate(entry.id, { expr: e.target.value })
                          }
                          className={`flex-1 min-w-0 bg-transparent border-0 outline-none focus:outline-none p-0 ${
                            err ? "text-destructive" : "text-foreground"
                          } placeholder:text-muted-foreground/50`}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={entry.key}
                          placeholder="state_key"
                          spellCheck={false}
                          onChange={(e) =>
                            handleUpdate(entry.id, { key: e.target.value })
                          }
                          className={`min-w-0 flex-1 bg-transparent border-0 outline-none focus:outline-none p-0 font-mono text-[15px] ${
                            err ? "text-destructive" : "text-foreground"
                          } placeholder:text-muted-foreground/50`}
                        />
                        <span className="text-xs font-mono text-muted-foreground shrink-0">
                          ({entry.cases.length} cases)
                        </span>
                      </div>
                    )}

                    <InfoTooltip text={entry.desc} />
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="inline-flex items-center gap-1 text-xs font-mono">
                      {(["expr", "discrete"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={itemDisabled}
                          onClick={() => {
                            handleUpdate(entry.id, { mode });
                            if (mode === "discrete") setExpandedId(entry.id);
                          }}
                          className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer disabled:cursor-not-allowed ${
                            entry.mode === mode
                              ? "text-foreground bg-accent font-medium"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>

                    <Switch
                      size="sm"
                      checked={entry.enabled}
                      disabled={itemDisabled}
                      aria-label={`Toggle ${entry.key}`}
                      onCheckedChange={(enabled) =>
                        handleUpdate(entry.id, { enabled })
                      }
                      className="cursor-pointer disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                {entry.mode === "discrete" && expanded && (
                  <div className="pl-8 pt-1 space-y-2 border-l border-border/50 ml-2.5">
                    {entry.cases.map((c, idx) => (
                      <div key={idx} className="flex items-center gap-2 min-w-0">
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={c.when}
                          placeholder="when (e.g. speed > 8)"
                          spellCheck={false}
                          onChange={(e) => {
                            const nextCases = entry.cases.map((item, i) =>
                              i === idx ? { ...item, when: e.target.value } : item
                            );
                            handleUpdate(entry.id, { cases: nextCases });
                          }}
                          className="flex-1 min-w-0 bg-transparent border-0 outline-none focus:outline-none p-0 font-mono text-sm text-foreground placeholder:text-muted-foreground/50"
                        />
                        <span className="text-xs text-muted-foreground font-mono shrink-0">
                          →
                        </span>
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={c.value}
                          placeholder="value"
                          spellCheck={false}
                          onChange={(e) => {
                            const nextCases = entry.cases.map((item, i) =>
                              i === idx ? { ...item, value: e.target.value } : item
                            );
                            handleUpdate(entry.id, { cases: nextCases });
                          }}
                          className="w-24 bg-transparent border-0 outline-none focus:outline-none p-0 font-mono text-sm text-foreground placeholder:text-muted-foreground/50"
                        />
                        {!itemDisabled && entry.cases.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextCases = entry.cases.filter(
                                (_, i) => i !== idx
                              );
                              handleUpdate(entry.id, { cases: nextCases });
                            }}
                            aria-label="Remove case"
                            className="p-0.5 text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                    ))}

                    <div className="flex items-center justify-between gap-3 pt-0.5 text-xs font-mono">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-muted-foreground">default =</span>
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={entry.defaultValue}
                          spellCheck={false}
                          onChange={(e) =>
                            handleUpdate(entry.id, {
                              defaultValue: e.target.value,
                            })
                          }
                          className="w-28 bg-transparent border-0 outline-none focus:outline-none p-0 text-foreground"
                        />
                      </div>

                      {!itemDisabled && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(entry.id, {
                              cases: [...entry.cases, { when: "", value: "" }],
                            })
                          }
                          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                          <Plus className="size-3.5" />
                          <span>Add case</span>
                        </button>
                      )}
                    </div>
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
            <span>Add state</span>
          </button>
        )}
      </div>

      {validation.globalError &&
        Object.keys(validation.entryErrors).length === 0 && (
          <p className="text-xs font-mono text-destructive">
            {validation.globalError}
          </p>
        )}
    </div>
  );
}
