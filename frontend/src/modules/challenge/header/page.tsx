import { Link } from "react-router";
import { CloudUpload, Loader2, Play, User, Zap } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { SkeletonBlock } from "../components/SkeletonBlock";
import { ThemeToggle } from "../components/ThemeToggle";

interface ChallengeHeaderProps {
  loading?: boolean;
  isTraining?: boolean;
  isTesting?: boolean;
  isSubmitting?: boolean;
  onRun?: () => void;
  onFlashTrain?: () => void;
  onSubmit?: () => void;
}

export function ChallengeHeader({
  loading = false,
  isTraining = false,
  isTesting = false,
  isSubmitting = false,
  onRun,
  onFlashTrain,
  onSubmit,
}: ChallengeHeaderProps) {
  const userId = useAuthStore((s) => s.userId);
  const authenticated = useAuthStore((s) => s.authenticated);

  return (
    <header className="shrink-0 h-15 w-full bg-background px-3 sm:px-8 grid grid-cols-3 items-center gap-2">
      {/* Left: Logo + Challenges */}
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to="/"
          className="flex items-center shrink-0 hover:opacity-80 transition-opacity"
          aria-label="Home"
        >
          <img
            src="/logo.png"
            alt="Logo"
            className="h-7 w-auto object-contain opacity-85"
          />
        </Link>

        <span className="h-4 w-px bg-border shrink-0" aria-hidden="true" />

        <Link
          to="/challenges"
          className="font-medium text-foreground/80 hover:text-foreground transition-colors truncate"
        >
          Challenges
        </Link>
      </div>

      {/* Center: Segmented Run + Flash Train + Submit */}
      <div className="flex items-center justify-center">
        {loading ? (
          <div className="inline-flex items-center gap-0.5 h-10 rounded-lg overflow-hidden">
            <div className="h-full px-3.5 bg-card/90 flex items-center justify-center rounded-l-lg">
              <SkeletonBlock className="size-4 rounded" />
            </div>
            <div className="h-full px-3.5 bg-card/90 flex items-center justify-center">
              <SkeletonBlock className="size-4 rounded" />
            </div>
            <div className="h-full px-4 bg-card/90 flex items-center justify-center rounded-r-lg">
              <SkeletonBlock className="h-4 w-20 rounded" />
            </div>
          </div>
        ) : (
          <div className="inline-flex items-center gap-0.5 h-10">
            <button
              type="button"
              disabled={isTesting || isTraining || isSubmitting}
              onClick={onRun}
              aria-label="Run test"
              title={isTesting ? "Running test..." : "Train & run 1 test gameplay"}
              className="h-full px-3.5 rounded-l-lg [corner-shape:squircle] bg-secondary/90 hover:bg-accent border border-border/60 inline-flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              {isTesting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Play className="size-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              disabled={isTraining || isTesting || isSubmitting}
              onClick={onFlashTrain}
              aria-label="Train and fast autoplay"
              title={
                isTraining
                  ? "Training model..."
                  : "Train & start fast autoplay"
              }
              className="h-full px-3.5 bg-secondary/90 hover:bg-accent border border-border/60 inline-flex items-center justify-center text-foreground/85 hover:text-foreground transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              {isTraining ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Zap className="size-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              disabled={isSubmitting || isTraining || isTesting}
              onClick={onSubmit}
              className="h-full px-4 rounded-r-lg [corner-shape:squircle] bg-secondary/90 hover:bg-accent border border-border/60 inline-flex items-center justify-center gap-2 text-success transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            >
              {isSubmitting ? (
                <Loader2 className="size-4.5 animate-spin" />
              ) : (
                <CloudUpload className="size-4.5 stroke-2" />
              )}
              <span>{isSubmitting ? "Evaluating" : "Submit"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Right: Theme Switcher + Profile Avatar */}
      <div className="flex items-center justify-end gap-2.5">
        <ThemeToggle />

        <Link
          to="/dashboard"
          title={authenticated && userId ? `Account (${userId})` : "Profile"}
          aria-label="Profile"
          className="size-8 rounded-full bg-card border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
        >
          <User className="size-4" />
        </Link>
      </div>
    </header>
  );
}

export default ChallengeHeader;
