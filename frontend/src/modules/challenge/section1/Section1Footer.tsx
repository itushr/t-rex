import { useState } from "react";
import {
  Check,
  HelpCircle,
  Share2,
  Star,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { cn } from "cn";
import { SkeletonBlock } from "../components/SkeletonBlock";
import type { ChallengeData } from "../types";

interface Section1FooterProps {
  challenge: ChallengeData | null;
  loading: boolean;
}

function formatCompactCount(count?: number | null): string | null {
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) {
    return null;
  }
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(Math.round(count));
}

export function Section1Footer({ challenge, loading }: Section1FooterProps) {
  const [vote, setVote] = useState<"like" | "dislike" | null>(null);
  const [starred, setStarred] = useState(false);
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <div className="shrink-0 h-11 px-4 border-t border-border/70 bg-card flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-7 w-28 rounded-lg" />
          <SkeletonBlock className="h-4 w-28 rounded" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="size-7 rounded-md" />
          <SkeletonBlock className="size-7 rounded-md" />
          <SkeletonBlock className="size-7 rounded-md" />
        </div>
      </div>
    );
  }

  const hasAcceptance =
    typeof challenge?.acceptance_ratio === "number" &&
    Number.isFinite(challenge.acceptance_ratio);
  const clampedAcceptance = hasAcceptance
    ? Math.max(0, Math.min(100, challenge!.acceptance_ratio!))
    : null;

  const baseLikes =
    typeof challenge?.like_count === "number" && Number.isFinite(challenge.like_count)
      ? challenge.like_count
      : null;
  const baseDislikes =
    typeof challenge?.dislike_count === "number" &&
    Number.isFinite(challenge.dislike_count)
      ? challenge.dislike_count
      : null;

  const displayedLikes =
    baseLikes !== null
      ? formatCompactCount(baseLikes + (vote === "like" ? 1 : 0))
      : null;
  const displayedDislikes =
    baseDislikes !== null
      ? formatCompactCount(baseDislikes + (vote === "dislike" ? 1 : 0))
      : null;

  const handleShare = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <footer className="shrink-0 h-11 px-4 border-t border-border/70 bg-card flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
      <div className="flex items-center gap-3 min-w-0">
        {/* Joined Like / Dislike pill like LeetCode */}
        <div className="inline-flex items-center h-7 rounded-lg bg-muted/70 overflow-hidden divide-x divide-border">
          <button
            type="button"
            onClick={() => setVote((cur) => (cur === "like" ? null : "like"))}
            aria-pressed={vote === "like"}
            title="Like"
            className={cn(
              "h-full px-2.5 inline-flex items-center gap-1.5 transition-colors cursor-pointer",
              vote === "like"
                ? "bg-accent text-foreground font-medium"
                : "hover:bg-accent/70 hover:text-foreground"
            )}
          >
            <ThumbsUp className="size-3.5" />
            {displayedLikes !== null && (
              <span className="tabular-nums">{displayedLikes}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setVote((cur) => (cur === "dislike" ? null : "dislike"))}
            aria-pressed={vote === "dislike"}
            title="Dislike"
            className={cn(
              "h-full px-2.5 inline-flex items-center gap-1.5 transition-colors cursor-pointer",
              vote === "dislike"
                ? "bg-accent text-foreground font-medium"
                : "hover:bg-accent/70 hover:text-foreground"
            )}
          >
            <ThumbsDown className="size-3.5" />
            {displayedDislikes !== null && (
              <span className="tabular-nums">{displayedDislikes}</span>
            )}
          </button>
        </div>

        {clampedAcceptance !== null && (
          <span className="text-[13px] text-muted-foreground truncate tabular-nums">
            Acceptance{" "}
            <span className="font-medium text-foreground">
              {clampedAcceptance.toFixed(1)}%
            </span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setStarred((s) => !s)}
          aria-pressed={starred}
          title={starred ? "Remove star" : "Star"}
          className={cn(
            "size-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer",
            starred
              ? "text-foreground bg-accent"
              : "hover:bg-muted hover:text-foreground"
          )}
        >
          <Star className={cn("size-4", starred && "fill-current")} />
        </button>

        <button
          type="button"
          onClick={handleShare}
          title={copied ? "Link copied" : "Share"}
          className="size-7 rounded-md inline-flex items-center justify-center hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
        >
          {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
        </button>

        <button
          type="button"
          title="Feedback"
          className="size-7 rounded-md inline-flex items-center justify-center hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
        >
          <HelpCircle className="size-4" />
        </button>
      </div>
    </footer>
  );
}
