import { DifficultyBadge } from "../components/StatusBadge";
import { SkeletonBlock } from "../components/SkeletonBlock";
import { formatValueLabel, resolveChallengeLimits } from "../challengeState";
import type { ChallengeData } from "../types";
import { MarkdownContent } from "./MarkdownContent";

interface ProblemTabProps {
  challenge: ChallengeData | null;
  loading: boolean;
}

export function ProblemTab({ challenge, loading }: ProblemTabProps) {
  if (loading) {
    return (
      <div className="px-6 py-5 space-y-6">
        <div className="space-y-3">
          <SkeletonBlock className="h-8 w-2/3" />
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-6 w-14 rounded-full" />
            <SkeletonBlock className="h-6 w-24 rounded-full" />
            <SkeletonBlock className="h-6 w-40 rounded-full" />
          </div>
        </div>

        <div className="space-y-2.5">
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-11/12" />
          <SkeletonBlock className="h-4 w-4/5" />
        </div>

        <div className="space-y-2.5 pt-2">
          <SkeletonBlock className="h-5 w-28" />
          <SkeletonBlock className="h-4 w-5/6" />
          <SkeletonBlock className="h-4 w-3/4" />
        </div>

        <div className="space-y-2.5 pt-2">
          <SkeletonBlock className="h-5 w-32" />
          <SkeletonBlock className="h-4 w-1/2" />
          <SkeletonBlock className="h-4 w-3/5" />
        </div>
      </div>
    );
  }

  if (!challenge) {
    return (
      <div className="px-6 py-10 text-center text-sm text-muted-foreground">
        Challenge could not be loaded.
      </div>
    );
  }

  const titlePrefix =
    typeof challenge.frontendId === "number" ? `${challenge.frontendId}. ` : "";
  const displayTitle = challenge.title?.trim() || "Untitled Challenge";
  const allowedModels = Array.isArray(challenge.models)
    ? challenge.models.filter(Boolean)
    : [];
  const limits = resolveChallengeLimits(challenge);

  return (
    <article className="px-6 py-5 animate-in fade-in duration-300">
      <header className="space-y-3 pb-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground leading-snug">
          {titlePrefix}
          {displayTitle}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <DifficultyBadge difficulty={challenge.difficulty} />

          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground capitalize">
            {challenge.type}
          </span>

          {allowedModels.length > 0 && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground">
              {allowedModels.map(formatValueLabel).join(", ")}
            </span>
          )}

          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono bg-muted text-muted-foreground">
            {limits.playCount} runs · {limits.gameplayTimeLimitSec}s play · {limits.trainingTimeLimitSec}s train
          </span>
        </div>
      </header>

      <div className="mt-2">
        <MarkdownContent markdown={challenge.problem} />
      </div>
    </article>
  );
}
