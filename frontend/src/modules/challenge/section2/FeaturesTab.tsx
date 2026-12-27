import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Plus, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { validateFeatureEntries } from "../../immitation/featureTypes";
import { VariablesDrawer } from "../components/VariablesDrawer";
import type { AllowedVariableInfo, ChallengeFeatureDraft } from "../types";

interface FeaturesTabProps {
  features: ChallengeFeatureDraft[];
  variables: AllowedVariableInfo[];
  knownVars: ReadonlySet<string>;
  readOnly: boolean;
  onChange: (next: ChallengeFeatureDraft[]) => void;
}

export function FeaturesTab({
  features,
  variables,
  knownVars,
  readOnly,
  onChange,
}: FeaturesTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const validation = useMemo(
    () => validateFeatureEntries(features, knownVars),
    [features, knownVars]
  );

  const handleAdd = () => {
    if (readOnly) return;
    const id = `feat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: ChallengeFeatureDraft = {
      id,
      key: `feature_${features.length + 1}`,
      expr: variables[0]?.name ?? "",
      enabled: true,
    };
    onChange([...features, next]);
    setExpandedId(id);
  };

  const handleUpdate = (id: string, patch: Partial<ChallengeFeatureDraft>) => {
    if (readOnly) return;
    onChange(
      features.map((f) => (f.id === id && !f.locked ? { ...f, ...patch } : f))
    );
  };

  const handleDelete = (id: string) => {
    if (readOnly) return;
    const target = features.find((f) => f.id === id);
    if (target?.locked) return;
    onChange(features.filter((f) => f.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const handleInsertVariable = (varName: string) => {
    if (readOnly || !expandedId) return;
    const target = features.find((f) => f.id === expandedId);
    if (!target || target.locked) return;
    const nextExpr = target.expr ? `${target.expr} ${varName}` : varName;
    handleUpdate(expandedId, { expr: nextExpr });
  };

  return (
    <div className="flex flex-col h-full">
      <VariablesDrawer
        variables={variables}
        onInsertVariable={expandedId && !readOnly ? handleInsertVariable : undefined}
        rightAction={
          !readOnly ? (
            <button
              type="button"
              onClick={handleAdd}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-foreground/85 hover:text-foreground cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>Add feature</span>
            </button>
          ) : undefined
        }
      />

      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
        {features.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No features configured yet.
          </div>
        ) : (
          features.map((entry) => {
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
                      title="Remove feature"
                      aria-label={`Remove ${entry.key}`}
                      className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>

                {!expanded && entry.expr && (
                  <p className="mt-1.5 pl-14 font-mono text-[13px] text-muted-foreground truncate">
                    {entry.expr}
                  </p>
                )}

                {expanded && (
                  <div className="mt-3.5 pl-14 space-y-3">
                    {entry.desc && (
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {entry.desc}
                      </p>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          Name
                        </label>
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={entry.key}
                          onChange={(e) => handleUpdate(entry.id, { key: e.target.value })}
                          placeholder="feature_name"
                          className="w-full h-9 rounded-lg bg-background border border-input px-3 font-mono text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">
                          Expression
                        </label>
                        <input
                          type="text"
                          disabled={itemDisabled}
                          value={entry.expr}
                          onChange={(e) => handleUpdate(entry.id, { expr: e.target.value })}
                          placeholder="e.g. obstacle1_dist / speed"
                          className={`w-full h-9 rounded-lg bg-background border px-3 font-mono text-sm text-foreground outline-none focus:ring-2 disabled:opacity-60 disabled:cursor-not-allowed ${
                            err
                              ? "border-destructive focus:border-destructive focus:ring-destructive/25"
                              : "border-input focus:border-ring focus:ring-ring/25"
                          }`}
                        />
                      </div>
                    </div>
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
