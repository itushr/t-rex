import { Check, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import type { TrainPhase, TrainStepState } from "./useImmitationTrain";

interface TrainModalProps {
  isOpen: boolean;
  steps: TrainStepState[];
  phase: TrainPhase;
  aborting: boolean;
  summaryNote: string | null;
  onAbort: () => void;
  onClose: () => void;
  onTry?: () => void;
  onTest?: () => void;
}

export function TrainModal({
  isOpen,
  steps,
  phase,
  aborting,
  summaryNote,
  onAbort,
  onClose,
  onTry,
  onTest,
}: TrainModalProps) {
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
      <div className="w-full max-w-md flex flex-col gap-9 animate-in zoom-in-95 duration-150">
        {/* Vertical rail thinking timeline directly on the blurred backdrop (no enclosing box) */}
        <ol className="flex flex-col">
          {steps.map((step, idx) => {
            const isLast = idx === steps.length - 1 && phase === "running";
            const hasDetails = step.lines.length > 0 || Boolean(step.error);

            return (
              <li key={step.step} className="relative flex gap-4 pb-5 last:pb-0">
                {/* Continuous thin rail */}
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[7.5px] top-4 bottom-0 w-px transition-colors ${
                      step.status === "done" ? "bg-foreground/30" : "bg-foreground/12"
                    }`}
                  />
                )}

                {/* Minimalistic monochrome step marker (no blue) */}
                <span className="relative z-10 mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                  {step.status === "done" ? (
                    <span className="flex size-4 items-center justify-center rounded-full bg-background border border-foreground/35 text-foreground">
                      <Check className="size-2.5" strokeWidth={2.4} />
                    </span>
                  ) : step.status === "running" ? (
                    <span className="flex size-3.5 items-center justify-center rounded-full border border-foreground/70 bg-background">
                      <span className="size-1.5 rounded-full bg-foreground animate-pulse" />
                    </span>
                  ) : step.status === "error" ? (
                    <span className="flex size-4 items-center justify-center rounded-full bg-background border border-destructive/50 text-destructive">
                      <X className="size-2.5" strokeWidth={2.4} />
                    </span>
                  ) : step.status === "aborted" ? (
                    <span className="flex size-4 items-center justify-center rounded-full bg-background border border-foreground/20 text-muted-foreground">
                      <X className="size-2.5" strokeWidth={2.2} />
                    </span>
                  ) : (
                    <span className="size-1.5 rounded-full bg-foreground/25" />
                  )}
                </span>

                {/* Step content */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2.5">
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        step.status === "pending"
                          ? "text-muted-foreground/50"
                          : step.status === "error"
                            ? "text-destructive/80"
                            : "text-muted-foreground"
                      }`}
                    >
                      {step.code}
                    </span>
                    <span
                      className={`text-sm leading-snug transition-colors ${
                        step.status === "done" || step.status === "running"
                          ? "text-foreground font-medium"
                          : step.status === "error"
                            ? "text-destructive font-medium"
                            : "text-muted-foreground/75"
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>

                  {hasDetails && (
                    <div className="mt-1.5 ml-6 flex flex-col gap-0.5 pl-3 border-l border-foreground/15">
                      {step.lines.map((line, i) => (
                        <p
                          key={i}
                          className="text-xs font-mono text-muted-foreground leading-relaxed truncate"
                          title={line}
                        >
                          {line}
                        </p>
                      ))}
                      {step.error && (
                        <p className="text-xs font-mono text-destructive leading-relaxed">
                          {step.error}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}

          {phase !== "running" && (
            <li className="relative flex items-center gap-4 pt-1">
              <span className="relative z-10 flex h-4 w-4 shrink-0 items-center justify-center">
                {isCompleted ? (
                  <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-background">
                    <Check className="size-2.5" strokeWidth={2.8} />
                  </span>
                ) : (
                  <span className="flex size-4 items-center justify-center rounded-full bg-foreground/15 text-foreground">
                    <X className="size-2.5" strokeWidth={2.4} />
                  </span>
                )}
              </span>
              <div className="flex items-baseline gap-2.5 min-w-0">
                <span className="text-sm font-medium text-foreground">
                  {isCompleted
                    ? "Finished training"
                    : phase === "aborted"
                      ? "Training aborted"
                      : "Training stopped"}
                </span>
                {summaryNote && (
                  <span className="text-xs text-muted-foreground font-mono truncate">
                    {summaryNote}
                  </span>
                )}
              </div>
            </li>
          )}
        </ol>

        {/* Three action buttons directly below */}
        <div className="flex items-center gap-2.5 pl-8">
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
            className="cursor-pointer text-muted-foreground hover:text-foreground"
          >
            {isRunning ? (aborting ? "Aborting..." : "Abort") : "Abort"}
          </Button>
        </div>
      </div>
    </div>
  );
}
