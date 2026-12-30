import { Loader2, Play } from "lucide-react";
import type { ChallengeFileItem, ChallengeTestResult } from "../types";

interface TestResultsTabProps {
  result: ChallengeTestResult | null;
  isTesting: boolean;
  error: string | null;
  onPlayResult?: (file: ChallengeFileItem) => void;
}

export function TestResultsTab({
  result,
  isTesting,
  error,
  onPlayResult,
}: TestResultsTabProps) {
  if (isTesting) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center gap-3">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Training model and simulating test gameplay...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          You must run your solution first
        </p>
      </div>
    );
  }

  const acc =
    typeof result.metrics?.accuracy === "number"
      ? `${(result.metrics.accuracy * 100).toFixed(1)}%`
      : null;
  const rlEpisodes =
    typeof result.metrics?.episodes === "number" ? result.metrics.episodes : null;
  const rlTrainBest =
    typeof result.metrics?.best_score === "number"
      ? result.metrics.best_score
      : null;

  return (
    <div className="px-6 py-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold text-foreground tabular-nums">
              Score: {result.score}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-foreground">
              {result.limiting === "time" ? "Time limit" : "Game over"}
            </span>
          </div>
          <p className="text-xs font-mono text-muted-foreground truncate">
            {result.file.display_name}
          </p>
        </div>

        {onPlayResult && (
          <button
            type="button"
            onClick={() => onPlayResult(result.file)}
            className="h-8 px-3 rounded-lg bg-secondary hover:bg-accent border border-border text-xs font-medium text-foreground inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Play className="size-3.5 fill-current" />
            <span>Play in Viewer</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">Time Limit</div>
          <div className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm text-foreground tabular-nums">
            {result.gameplayTimeLimitSec}s
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">Elapsed</div>
          <div className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm text-foreground tabular-nums">
            {result.elapsedMs}ms
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">
            {acc
              ? "Train Accuracy"
              : rlEpisodes !== null
                ? "Train Episodes"
                : "Episodes"}
          </div>
          <div className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm text-foreground tabular-nums">
            {acc ??
              (rlEpisodes !== null
                ? rlTrainBest !== null
                  ? `${rlEpisodes} (best ${rlTrainBest})`
                  : rlEpisodes
                : result.scores.length)}
          </div>
        </div>
      </div>
    </div>
  );
}
