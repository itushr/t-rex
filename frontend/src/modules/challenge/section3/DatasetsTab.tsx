import { useState } from "react";
import { cn } from "cn";

const SAMPLE_DATASETS = [
  {
    id: "ds_1",
    label: "Dataset 1",
    name: "Starter Gameplay",
    frames: 1420,
    duration: "24s",
    score: 380,
  },
  {
    id: "ds_2",
    label: "Dataset 2",
    name: "High-Speed Run",
    frames: 2680,
    duration: "45s",
    score: 790,
  },
];

export function DatasetsTab() {
  const [selectedId, setSelectedId] = useState(SAMPLE_DATASETS[0].id);
  const active =
    SAMPLE_DATASETS.find((d) => d.id === selectedId) ?? SAMPLE_DATASETS[0];

  return (
    <div className="px-6 py-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {SAMPLE_DATASETS.map((ds) => {
          const isSelected = ds.id === active.id;
          return (
            <button
              key={ds.id}
              type="button"
              onClick={() => setSelectedId(ds.id)}
              className={cn(
                "px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                isSelected
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >
              {ds.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">Recording</div>
          <div className="rounded-lg bg-muted/60 px-3.5 py-2.5 text-sm text-foreground">
            {active.name}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">Frames</div>
            <div className="rounded-lg bg-muted/60 px-3.5 py-2 font-mono text-sm text-foreground tabular-nums">
              {active.frames}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">Duration</div>
            <div className="rounded-lg bg-muted/60 px-3.5 py-2 font-mono text-sm text-foreground tabular-nums">
              {active.duration}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">Score</div>
            <div className="rounded-lg bg-muted/60 px-3.5 py-2 font-mono text-sm text-foreground tabular-nums">
              {active.score}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
