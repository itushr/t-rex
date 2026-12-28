import { Plus, Trash2 } from "lucide-react";
import { cn } from "cn";
import type {
  ChallengeFileItem,
  ChallengeTestDataset,
  SelectedDatasetRef,
} from "../types";

interface DatasetsTabProps {
  testDatasets?: ChallengeTestDataset[] | null;
  userDatasets: ChallengeFileItem[];
  selectedDataset: SelectedDatasetRef | null;
  onSelectDataset: (next: SelectedDatasetRef) => void;
  onAddDataset: () => void;
  onDeleteDataset?: (fileId: string) => void;
}

export function DatasetsTab({
  testDatasets,
  userDatasets,
  selectedDataset,
  onSelectDataset,
  onAddDataset,
  onDeleteDataset,
}: DatasetsTabProps) {
  const builtIn = Array.isArray(testDatasets) ? testDatasets : [];

  const activeUserFile =
    selectedDataset?.source === "user"
      ? userDatasets.find((f) => f.id === selectedDataset.id) ?? null
      : null;

  const activeTestDataset =
    selectedDataset?.source === "test"
      ? builtIn[selectedDataset.index] ?? null
      : null;

  const activeRows =
    typeof activeUserFile?.config?.rows === "number"
      ? activeUserFile.config.rows
      : null;
  const activeCols =
    typeof activeUserFile?.config?.columns === "number"
      ? activeUserFile.config.columns
      : null;
  const activeActions = Array.isArray(activeUserFile?.config?.actions)
    ? (activeUserFile.config.actions as string[])
    : [];

  return (
    <div className="px-6 py-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {userDatasets.map((ds) => {
          const isSelected =
            selectedDataset?.source === "user" && selectedDataset.id === ds.id;
          return (
            <button
              key={ds.id}
              type="button"
              onClick={() =>
                onSelectDataset({
                  source: "user",
                  id: ds.id,
                  title: ds.display_name,
                })
              }
              className={cn(
                "px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                isSelected
                  ? "bg-foreground text-background"
                  : "bg-muted/70 text-foreground hover:bg-muted"
              )}
            >
              {ds.display_name}
            </button>
          );
        })}

        {builtIn.map((ds, idx) => {
          const label = ds.title?.trim() || `Dataset ${idx + 1}`;
          const isSelected =
            selectedDataset?.source === "test" && selectedDataset.index === idx;
          return (
            <button
              key={`test-${label}-${idx}`}
              type="button"
              onClick={() =>
                onSelectDataset({ source: "test", index: idx, title: label })
              }
              className={cn(
                "px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                isSelected
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              )}
            >
              {label}
            </button>
          );
        })}

        {/* "+" button to open Section 4 gameplay recorder */}
        <button
          type="button"
          onClick={onAddDataset}
          aria-label="Record new dataset"
          title="Record gameplay dataset"
          className="size-8 rounded-lg inline-flex items-center justify-center bg-muted/70 hover:bg-accent text-foreground transition-colors cursor-pointer"
        >
          <Plus className="size-4" />
        </button>
      </div>

      {activeUserFile ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-medium text-muted-foreground">
                Recorded Dataset
              </div>
              <div className="text-sm font-medium text-foreground truncate">
                {activeUserFile.display_name}
              </div>
            </div>
            {onDeleteDataset && (
              <button
                type="button"
                onClick={() => onDeleteDataset(activeUserFile.id)}
                title="Delete dataset"
                aria-label={`Delete ${activeUserFile.display_name}`}
                className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                Samples
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm text-foreground tabular-nums">
                {activeRows ?? "—"}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                Columns
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm text-foreground tabular-nums">
                {activeCols ?? "—"}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                Actions
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm text-foreground truncate">
                {activeActions.length > 0 ? activeActions.join(", ") : "—"}
              </div>
            </div>
          </div>
        </div>
      ) : activeTestDataset ? (
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">
            Challenge Dataset
          </div>
          <div className="rounded-lg bg-muted/60 px-3.5 py-2.5 text-sm text-foreground">
            {activeTestDataset.title?.trim() || "Test Dataset"}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Click <span className="font-mono font-medium text-foreground">+</span> to record a gameplay dataset.
        </p>
      )}
    </div>
  );
}
