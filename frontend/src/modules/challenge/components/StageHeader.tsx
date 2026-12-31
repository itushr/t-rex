import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import { cn } from "cn";

interface StageHeaderButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  iconOnly?: boolean;
}

export function StageHeaderButton({
  active = false,
  iconOnly = true,
  className,
  children,
  ...props
}: StageHeaderButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "h-8 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
        iconOnly ? "size-8" : "px-2.5 gap-1.5 text-xs font-medium",
        active
          ? "bg-foreground/15 text-foreground"
          : "text-foreground/65 hover:text-foreground hover:bg-foreground/10",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function StageHeaderDivider() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-px bg-accent-foreground/20 mx-0.5 shrink-0"
    />
  );
}

interface StageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  leadingActions?: ReactNode;
  isPlaying: boolean;
  isGameOver: boolean;
  playDisabled?: boolean;
  playTitle?: string;
  onTogglePlayPause: () => void;
  trailingActions?: ReactNode;
  onClose: () => void;
  closeAriaLabel?: string;
  className?: string;
}

/**
 * Shared header for Section 4 (Recorder), Section 5 (RL Training), and Section 6 (Autoplay).
 * Matches PaneTabs height (p-px + h-11) and bg-accent / text-foreground surface tokens.
 */
export function StageHeader({
  title,
  subtitle,
  leadingActions,
  isPlaying,
  isGameOver,
  playDisabled = false,
  playTitle,
  onTogglePlayPause,
  trailingActions,
  onClose,
  closeAriaLabel = "Close section",
  className,
}: StageHeaderProps) {
  const defaultPlayTitle = isGameOver
    ? "Restart"
    : isPlaying
      ? "Pause"
      : "Play";

  return (
    <div
      className={cn(
        "shrink-0 bg-accent text-foreground border-border p-px overflow-x-auto",
        className
      )}
    >
      <div className="h-11 px-4 flex items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium text-foreground truncate">
            {title}
          </span>
          {subtitle && (
            <span className="text-xs font-mono text-foreground/60 tabular-nums truncate">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {leadingActions}

          <StageHeaderButton
            disabled={playDisabled}
            onClick={onTogglePlayPause}
            aria-label={defaultPlayTitle}
            title={playTitle ?? defaultPlayTitle}
          >
            {isGameOver ? (
              <RotateCcw className="size-4" />
            ) : isPlaying ? (
              <Pause className="size-4" />
            ) : (
              <Play className="size-4 fill-current" />
            )}
          </StageHeaderButton>

          {trailingActions}

          <StageHeaderDivider />

          <StageHeaderButton
            onClick={onClose}
            aria-label={closeAriaLabel}
            title="Close"
          >
            <X className="size-4" />
          </StageHeaderButton>
        </div>
      </div>
    </div>
  );
}
