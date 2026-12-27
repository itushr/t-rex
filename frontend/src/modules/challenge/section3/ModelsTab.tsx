import { getAllowedModelChoices } from "../challengeState";
import type { ChallengeData } from "../types";

interface ModelsTabProps {
  challenge: ChallengeData | null;
  selectedModel?: string;
}

export function ModelsTab({ challenge, selectedModel }: ModelsTabProps) {
  const parametersTab = challenge?.solution_template?.find(
    (t) => t.type === "parameters"
  );
  const modelOption = parametersTab?.options?.find(
    (o) => o.key === "model" || o.title.trim().toLowerCase() === "model"
  );
  const allowedModels = getAllowedModelChoices(challenge, modelOption);

  if (allowedModels.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">No models available</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/60">
      {allowedModels.map((model) => {
        const isSelected = selectedModel === model.value;
        return (
          <div
            key={model.value}
            className="px-6 py-3.5 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="text-[15px] font-medium text-foreground truncate">
                {model.label}
              </div>
              <div className="text-[13px] font-mono text-muted-foreground truncate">
                {model.value}
              </div>
            </div>

            {isSelected && (
              <span className="shrink-0 px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-foreground">
                Active
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
