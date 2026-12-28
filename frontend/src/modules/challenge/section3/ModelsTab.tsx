import { Check, Lock } from "lucide-react";
import { cn } from "cn";
import {
  getAllowedModelChoices,
  isModelOption,
  isModelSelectionLocked,
} from "../challengeState";
import type { ChallengeData } from "../types";

interface ModelsTabProps {
  challenge: ChallengeData | null;
  selectedModel?: string;
  onSelectModel?: (modelId: string) => void;
}

export function ModelsTab({
  challenge,
  selectedModel,
  onSelectModel,
}: ModelsTabProps) {
  const parametersTab = challenge?.solution_template?.find(
    (t) => t.type === "parameters"
  );
  const modelOption = parametersTab?.options?.find(isModelOption);
  const allowedModels = getAllowedModelChoices(challenge, modelOption);
  const locked = isModelSelectionLocked(challenge);

  if (allowedModels.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No allowed models configured for this challenge
        </p>
      </div>
    );
  }

  return (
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
              "w-full text-left px-6 py-3.5 flex items-center justify-between gap-4 transition-colors",
              canSelect ? "cursor-pointer hover:bg-muted/40" : "cursor-default",
              isSelected && "bg-muted/50"
            )}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[15px] font-medium text-foreground truncate">
                  {model.label}
                </span>
                {model.config?.type && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground capitalize shrink-0">
                    {model.config.type}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground truncate">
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
  );
}
