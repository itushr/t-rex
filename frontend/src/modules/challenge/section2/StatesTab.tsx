import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { validateStateEntries } from "../../reinforcement/stateValidation";
import { VariablesDrawer } from "../components/VariablesDrawer";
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
              <span>Add state</span>
            </button>
          ) : undefined
        }
      />

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
        {states.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No states configured yet.
          </div>
        ) : (
          states.map((entry) => {
            const expanded = expandedId === entry.id;
            const err = validation.entryErrors[entry.id];
            const itemDisabled = readOnly || Boolean(entry.locked);

            return (
              <div key={entry.id} className="px-6 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Switch
                      size="default"
                      checked={entry.enabled}
                      disabled={itemDisabled}
                      aria-label={`Toggle ${entry.key}`}
                      onCheckedChange={(enabled) => handleUpdate(entry.id, { enabled })}
                      className="cursor-pointer disabled:cursor-not-allowed"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((cur) => (cur === entry.id ? null : entry.id))
                      }
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {expanded ? (
                        <ChevronDown className="size-4 text-muted-foreground shrink-0" />
                      ) : (
                        <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                      )}
                      <span
                        className={`font-mono text-sm truncate ${
                          err
                            ? "text-destructive font-medium"
                            : entry.enabled
                              ? "text-foreground font-medium"
                              : "text-muted-foreground line-through"
                        }`}
                      >
                        {entry.key || "(unnamed)"}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-mono bg-muted text-muted-foreground shrink-0">
                        {entry.mode}
                      </span>
                      {entry.locked && (
                        <Lock
                          className="size-3.5 text-muted-foreground shrink-0"
                          aria-label="Locked"
                        />
                      )}
                    </button>
                  </div>

                  {!itemDisabled && (
                    <button
                      type="button"
                      onClick={() => handleDelete(entry.id)}
                      title="Delete state"
                      aria-label={`Delete ${entry.key}`}
                      className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>

                {expanded && (
                  <div className="mt-3.5 pl-14 space-y-3">
                    {entry.desc && (
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {entry.desc}
                      </p>
                    )}

                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        disabled={itemDisabled}
                        value={entry.key}
                        placeholder="state_key"
                        onChange={(e) => handleUpdate(entry.id, { key: e.target.value })}
                        className="flex-1 min-w-0 h-9 rounded-lg bg-background border border-input px-3 font-mono text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 disabled:opacity-60"
                      />

                      <div className="inline-flex h-9 items-center rounded-lg bg-muted p-1 shrink-0 text-xs font-mono">
                        {(["expr", "discrete"] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            disabled={itemDisabled}
                            onClick={() => handleUpdate(entry.id, { mode })}
                            className={`h-full px-3 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed ${
                              entry.mode === mode
                                ? "bg-card text-foreground font-medium"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>

                    {entry.mode === "expr" ? (
                      <input
                        type="text"
                        disabled={itemDisabled}
                        value={entry.expr}
                        placeholder="expression (e.g. floor(speed))"
                        onChange={(e) => handleUpdate(entry.id, { expr: e.target.value })}
                        className="w-full h-9 rounded-lg bg-background border border-input px-3 font-mono text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 disabled:opacity-60"
                      />
                    ) : (
                      <div className="space-y-2.5">
                        {entry.cases.map((c, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              disabled={itemDisabled}
                              value={c.when}
                              placeholder="when condition"
                              onChange={(e) => {
                                const nextCases = entry.cases.map((item, i) =>
                                  i === idx ? { ...item, when: e.target.value } : item
                                );
                                handleUpdate(entry.id, { cases: nextCases });
                              }}
                              className="flex-1 min-w-0 h-9 rounded-lg bg-background border border-input px-3 font-mono text-[13px] text-foreground outline-none focus:border-ring disabled:opacity-60"
                            />
                            <span className="text-sm text-muted-foreground font-mono">
                              →
                            </span>
                            <input
                              type="text"
                              disabled={itemDisabled}
                              value={c.value}
                              placeholder="value"
                              onChange={(e) => {
                                const nextCases = entry.cases.map((item, i) =>
                                  i === idx ? { ...item, value: e.target.value } : item
                                );
                                handleUpdate(entry.id, { cases: nextCases });
                              }}
                              className="w-28 h-9 rounded-lg bg-background border border-input px-3 font-mono text-[13px] text-foreground outline-none focus:border-ring disabled:opacity-60"
                            />
                            {!itemDisabled && entry.cases.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextCases = entry.cases.filter((_, i) => i !== idx);
                                  handleUpdate(entry.id, { cases: nextCases });
                                }}
                                aria-label="Remove case"
                                className="p-1.5 text-muted-foreground hover:text-destructive cursor-pointer"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            )}
                          </div>
                        ))}

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs font-mono text-muted-foreground">
                              default
                            </span>
                            <input
                              type="text"
                              disabled={itemDisabled}
                              value={entry.defaultValue}
                              onChange={(e) =>
                                handleUpdate(entry.id, { defaultValue: e.target.value })
                              }
                              className="w-32 h-8 rounded-lg bg-background border border-input px-2.5 font-mono text-[13px] text-foreground outline-none focus:border-ring disabled:opacity-60"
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
                              className="inline-flex items-center gap-1 text-[13px] font-medium text-foreground/85 hover:text-foreground cursor-pointer"
                            >
                              <Plus className="size-3.5" />
                              <span>Add case</span>
                            </button>
                          )}
                        </div>
                      </div>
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

      {validation.globalError && Object.keys(validation.entryErrors).length === 0 && (
        <div className="shrink-0 px-6 py-2.5 border-t border-destructive/30 bg-destructive/10 text-sm text-destructive">
          {validation.globalError}
        </div>
      )}
    </div>
  );
}
