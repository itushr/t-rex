import { useMemo, type CSSProperties } from "react";
import { Button } from "../../components/ui/button";
import { Thinking, type ThinkingRow } from "../../components/ui/thinking";
import type { TrainPhase, TrainStepState } from "./useImmitationTrain";

interface TrainModalProps {
  isOpen: boolean;
  steps: TrainStepState[];
  phase: TrainPhase;
  aborting: boolean;
  summaryNote: string | null;
  elapsedMs: number;
  algoName: string;
  onAbort: () => void;
  onClose: () => void;
  onTry?: () => void;
  onTest?: () => void;
}

const STEP_IDS: Record<number, string> = {
  1: "extract",
  2: "dataset",
  3: "init",
  4: "train",
  5: "eval",
  6: "save",
};

function doneTitleForStep(step: TrainStepState, algoName: string): string {
  switch (step.step) {
    case 1:
      return "Extracted gameplay features";
    case 2:
      return "Built training dataset";
    case 3:
      return "Initialized model environment";
    case 4:
      return step.title.startsWith("Training ")
        ? `Trained ${step.title.slice("Training ".length)}`
        : `Trained ${algoName}`;
    case 5:
      return "Evaluated trained model";
    case 6:
      return "Saved trained model";
    default:
      return step.title;
  }
}

function buildThinkingModel(
  steps: TrainStepState[],
  phase: TrainPhase,
  elapsedMs: number,
  algoName: string
): { rows: ThinkingRow[]; t: number; total: number } {
  const rows: ThinkingRow[] = [];
  let pendingMergeFrom: string | null = null;

  for (const step of steps) {
    if (step.status === "pending") continue;

    const id = STEP_IDS[step.step] ?? `step-${step.step}`;
    const isSaveStep = step.step === 6;

    const node: ThinkingRow["node"] =
      step.step === 1
        ? "search"
        : pendingMergeFrom
          ? "merge"
          : "dot";

    const saveChips =
      isSaveStep && step.status === "done" && step.lines.length > 0
        ? step.lines.map((line) => ({ label: line, icon: "file" as const }))
        : undefined;

    rows.push({
      id,
      lane: 0,
      node,
      into: pendingMergeFrom ?? undefined,
      active: step.title,
      done: doneTitleForStep(step, algoName),
      ms: 1,
      chips: saveChips,
    });
    pendingMergeFrom = null;

    if (!isSaveStep && step.lines.length > 0) {
      step.lines.forEach((line, i) => {
        const branchId = `${id}-b${i}`;
        rows.push({
          id: branchId,
          lane: 1,
          node: i === 0 ? "fork" : "dot",
          from: i === 0 ? id : undefined,
          active: line,
          done: line,
          ms: 1,
        });
        pendingMergeFrom = branchId;
      });
    }

    if ((step.status === "error" || step.status === "aborted") && step.error) {
      rows.push({
        id: `${id}-dead`,
        lane: 1,
        node: "fork",
        from: id,
        dead: true,
        active: step.error,
        done: step.error,
        ms: 1,
      });
      pendingMergeFrom = null;
    }
  }

  if (rows.length === 0) {
    rows.push({
      id: "extract",
      lane: 0,
      node: "search",
      active: "Extracting gameplay features",
      done: "Extracted gameplay features",
      ms: 10_000,
    });
  }

  const count = rows.length;
  const safeElapsed = Math.max(elapsedMs, count + 10);

  if (phase === "running") {
    const lastIdx = count - 1;
    rows[lastIdx] = {
      ...rows[lastIdx],
      ms: Math.max(safeElapsed + 60_000, 60_000),
    };
    return {
      rows,
      t: safeElapsed,
      total: lastIdx + rows[lastIdx].ms,
    };
  }

  if (phase === "completed") {
    return {
      rows,
      t: Math.max(safeElapsed, count + 1000),
      total: count,
    };
  }

  // Error or aborted: settle every row (including dead-end branch) without showing finish checkmark.
  return {
    rows,
    t: safeElapsed,
    total: safeElapsed + 60_000,
  };
}

const THINKING_THEME_STYLE = {
  "--halo": "var(--background)",
  "--bg-primary": "var(--card)",
  "--border": "var(--border)",
  "--text-primary": "var(--foreground)",
  "--text-secondary": "var(--muted-foreground)",
  "--blue-500": "var(--foreground)",
  "--blue-600": "var(--foreground)",
} as CSSProperties;

export function TrainModal({
  isOpen,
  steps,
  phase,
  aborting,
  summaryNote,
  elapsedMs,
  algoName,
  onAbort,
  onClose,
  onTry,
  onTest,
}: TrainModalProps) {
  const model = useMemo(
    () => buildThinkingModel(steps, phase, elapsedMs, algoName),
    [steps, phase, elapsedMs, algoName]
  );

  if (!isOpen) return null;

  const isRunning = phase === "running";
  const isCompleted = phase === "completed";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-background/80 backdrop-blur-xl text-foreground select-none animate-in fade-in-0 duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Model training progress"
    >
      <div className="w-full max-w-[560px] flex flex-col gap-7">
        <Thinking
          rows={model.rows}
          t={model.t}
          total={model.total}
          startDelayMs={0}
          liveHead
          doneVerb="Trained"
          doneLabel="Finished training"
          doneNote={summaryNote ?? ""}
          style={THINKING_THEME_STYLE}
        />

        <div className="flex items-center gap-2.5 pl-10">
          <Button
            type="button"
            variant="default"
            size="lg"
            disabled={!isCompleted}
            onClick={onTry}
            className="cursor-pointer"
          >
            Try
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={!isCompleted}
            onClick={onTest}
            className="cursor-pointer"
          >
            Test
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={aborting}
            onClick={isRunning ? onAbort : onClose}
            className="cursor-pointer"
          >
            {isRunning ? (aborting ? "Aborting..." : "Abort") : "Abort"}
          </Button>
        </div>
      </div>
    </div>
  );
}
