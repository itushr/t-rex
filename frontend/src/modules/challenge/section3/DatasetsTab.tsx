import { useEffect, useState } from "react";
import { cn } from "cn";
import type { ChallengeTestDataset } from "../types";

interface DatasetsTabProps {
  testDatasets?: ChallengeTestDataset[] | null;
}

export function DatasetsTab({ testDatasets }: DatasetsTabProps) {
  const datasets = Array.isArray(testDatasets) ? testDatasets : [];
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    setSelectedIdx(0);
  }, [datasets.length]);

  if (datasets.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No test datasets available for this challenge
        </p>
      </div>
    );
  }

  const safeIdx = selectedIdx < datasets.length ? selectedIdx : 0;
  const active = datasets[safeIdx];
  const displayTitle = active.title?.trim() || `Dataset ${safeIdx + 1}`;

  return (
    <div className="px-6 py-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {datasets.map((ds, idx) => {
          const isSelected = idx === safeIdx;
          const label = ds.title?.trim() || `Dataset ${idx + 1}`;
          return (
            <button
              key={`${label}-${idx}`}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={cn(
                "px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                isSelected
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <div className="text-xs font-medium text-muted-foreground">Dataset</div>
        <div className="rounded-lg bg-muted/60 px-3.5 py-2.5 text-sm text-foreground">
          {displayTitle}
        </div>
      </div>
    </div>
  );
}
