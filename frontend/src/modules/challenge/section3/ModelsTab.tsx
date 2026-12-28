import { Check, Loader2, Lock, Play, Trash2 } from "lucide-react";
import { cn } from "cn";
import {
  formatValueLabel,
  getAllowedModelChoices,
  isModelOption,
  isModelSelectionLocked,
} from "../challengeState";
import type { ChallengeData, ChallengeFileItem } from "../types";

interface ModelsTabProps {
  challenge: ChallengeData | null;
  selectedModel?: string;
  userModels: ChallengeFileItem[];
  loadingModelId: string | null;
  onSelectModel?: (modelId: string) => void;
  onRunTrainedModel?: (file: ChallengeFileItem) => void;
  onDeleteModel?: (fileId: string) => void;
}

function getAccuracyText(cfg: Record<string, unknown>): string | null {
  const metrics = cfg.metrics as Record<string, unknown> | undefined;
  const raw = metrics?.accuracy;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  return `${(raw * 100).toFixed(1)}%`;
}

export function ModelsTab({
  challenge,
  selectedModel,
  userModels,
  loadingModelId,
  onSelectModel,
  onRunTrainedModel,
  onDeleteModel,
}: ModelsTabProps) {
  const parametersTab = challenge?.solution_template?.find(
    (t) => t.type === "parameters"
  );
  const modelOption = parametersTab?.options?.find(isModelOption);
  const allowedModels = getAllowedModelChoices(challenge, modelOption);
  const locked = isModelSelectionLocked(challenge);

  if (userModels.length === 0 && allowedModels.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No models available for this challenge
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/60">
      {userModels.length > 0 && (
        <div>
          <div className="px-6 py-2 bg-muted/35 text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Trained Models ({userModels.length})
          </div>
          <div className="divide-y divide-border/60">
            {userModels.map((item) => {
              const acc = getAccuracyText(item.config);
              const algoRaw =
                typeof item.config?.model === "string"
                  ? item.config.model
                  : typeof item.config?.modelType === "string"
                    ? item.config.modelType
                    : "";
              const isBusy = loadingModelId === item.id;

              return (
                <div
                  key={item.id}
                  className="px-6 py-3 flex items-center justify-between gap-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-foreground truncate">
                        {item.display_name}
                      </span>
                      {acc && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-muted text-foreground shrink-0">
                          {acc}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-muted-foreground truncate">
                      {algoRaw ? formatValueLabel(algoRaw) : "Model"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onRunTrainedModel && (
                      <button
                        type="button"
                        disabled={Boolean(loadingModelId)}
                        onClick={() => onRunTrainedModel(item)}
                        title="Load and autoplay model"
                        className="h-8 px-3 rounded-lg bg-secondary hover:bg-accent text-foreground text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Play className="size-3.5 fill-current" />
                        )}
                        <span>Play</span>
                      </button>
                    )}

                    {onDeleteModel && (
                      <button
                        type="button"
                        onClick={() => onDeleteModel(item.id)}
                        title="Delete model"
                        aria-label={`Delete ${item.display_name}`}
                        className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {allowedModels.length > 0 && (
        <div>
          <div className="px-6 py-2 bg-muted/35 text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Allowed Algorithms
          </div>
          <div className="divide-y divide-border/60">
            {allowedModels.map((model) => {
              const isSelected = selectedModel === model.value;
              const canSelect = !locked && typeof onSelectModel === "function";
              const paramCount = model.config?.params
                ? Object.keys(model.config.params).length
                : 0;

              return (
                <button
                  key={model.value}
                  type="button"
                  disabled={!canSelect}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (canSelect) onSelectModel(model.value);
                  }}
                  className={cn(
                    "w-full text-left px-6 py-3 flex items-center justify-between gap-4 transition-colors",
                    canSelect
                      ? "cursor-pointer hover:bg-muted/40"
                      : "cursor-default",
                    isSelected && "bg-muted/50"
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-foreground truncate">
                        {model.label}
                      </span>
                      {model.config?.type && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground capitalize shrink-0">
                          {model.config.type}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground truncate">
                      <span className="truncate">{model.value}</span>
                      {paramCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{paramCount} params</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {locked && (
                      <Lock
                        className="size-3.5 text-muted-foreground"
                        aria-label="Model selection locked"
                      />
                    )}
                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-foreground text-background">
                        <Check className="size-3" />
                        Selected
                      </span>
                    ) : canSelect ? (
                      <span className="text-xs font-medium text-muted-foreground">
                        Select
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
