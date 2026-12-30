import { useEffect, useMemo, useState } from "react";
import { Thinking, type ThinkingRow } from "@/components/ui/thinking";
import type { ChallengeSubmissionRecord } from "../types";

interface SubmissionsTabProps {
  submissions: ChallengeSubmissionRecord[];
}

function SubmissionThinkingCard({
  submission,
  defaultExpanded,
}: {
  submission: ChallengeSubmissionRecord;
  defaultExpanded: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (submission.status !== "running") return;
    const id = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [submission.status]);

  const { rows, t, total } = useMemo(() => {
    const items = submission.steps;
    if (items.length === 0) {
      const placeholder: ThinkingRow[] = [
        {
          id: "init",
          lane: 0,
          node: "dot",
          active: "Starting submission evaluation",
          done: "Started evaluation",
          ms: 600_000,
        },
      ];
      const elapsed = Math.max(0, now - submission.startedAt);
      return { rows: placeholder, t: elapsed, total: 600_000 };
    }

    const mapped: ThinkingRow[] = items.map((s) => ({
      id: s.id,
      lane: 0,
      node: "dot",
      dead: s.status === "error",
      active: s.active,
      done: s.done,
      ms: s.status === "active" && submission.status === "running" ? 600_000 : 120,
      chips: s.chips.length > 0 ? s.chips : undefined,
    }));

    const doneSum = mapped.reduce(
      (acc, r, idx) =>
        items[idx].status !== "active" ? acc + r.ms : acc,
      0
    );
    const totalSchedule = mapped.reduce((acc, r) => acc + r.ms, 0);

    if (submission.status === "running") {
      const liveElapsed = Math.max(doneSum + 10, now - submission.startedAt);
      return {
        rows: mapped,
        t: liveElapsed,
        total: totalSchedule + 600_000,
      };
    }

    const finalT = Math.max(totalSchedule, submission.elapsedMs || totalSchedule);
    return {
      rows: mapped,
      t: finalT,
      total: totalSchedule,
    };
  }, [submission, now]);

  const doneLabel =
    submission.status === "error"
      ? "Evaluation failed"
      : `Evaluated ${submission.scores.length}/${submission.playCount} runs`;

  const doneNote =
    submission.status === "done" && submission.scores.length > 0
      ? `Avg ${Math.round(submission.avgScore ?? 0)} · Best ${submission.bestScore ?? 0}`
      : submission.error;

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
              submission.status === "done"
                ? "bg-muted text-foreground"
                : submission.status === "error"
                  ? "bg-destructive/15 text-destructive"
                  : "bg-secondary text-secondary-foreground"
            }`}
          >
            {submission.status === "running"
              ? "Evaluating"
              : submission.status === "done"
                ? "Completed"
                : "Failed"}
          </span>
          {submission.modelName && (
            <span className="text-xs font-mono text-muted-foreground truncate">
              {submission.modelName}
            </span>
          )}
        </div>

        <span className="text-xs font-mono text-muted-foreground">
          {submission.playCount} runs · {submission.gameplayTimeLimitSec}s limit/run
        </span>
      </div>

      <Thinking
        rows={rows}
        t={t}
        total={total}
        startDelayMs={0}
        liveHead={submission.status === "running"}
        doneVerb={submission.status === "error" ? "Failed after" : "Evaluated"}
        doneLabel={doneLabel}
        doneNote={doneNote}
        defaultExpanded={defaultExpanded}
        className="w-full max-w-full"
      />

      {submission.scores.length > 0 && (
        <div className="pt-3 border-t border-border/70 flex flex-wrap items-center gap-2">
          {submission.scores.map((score, idx) => (
            <span
              key={idx}
              className="px-2.5 py-1 rounded-md bg-muted/70 border border-border/60 font-mono text-xs text-foreground tabular-nums"
            >
              Run {idx + 1}: <span className="font-semibold">{score}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function SubmissionsTab({ submissions }: SubmissionsTabProps) {
  if (submissions.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No submissions yet. Click Submit to evaluate your solution across multiple runs.
        </p>
      </div>
    );
  }

  return (
    <div className="p-5 space-y-4">
      {submissions.map((sub, idx) => (
        <SubmissionThinkingCard
          key={sub.jobId}
          submission={sub}
          defaultExpanded={idx === 0}
        />
      ))}
    </div>
  );
}
