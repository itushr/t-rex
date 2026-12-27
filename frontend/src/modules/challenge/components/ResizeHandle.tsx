import type { PointerEvent as ReactPointerEvent } from "react";
import { cn } from "cn";

interface ResizeHandleProps {
  orientation: "horizontal" | "vertical";
  isDragging?: boolean;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onDoubleClick?: () => void;
  ariaLabel: string;
  className?: string;
}

export function ResizeHandle({
  orientation,
  isDragging = false,
  onPointerDown,
  onDoubleClick,
  ariaLabel,
  className,
}: ResizeHandleProps) {
  const isHorizontal = orientation === "horizontal";

  return (
    <div
      role="separator"
      aria-orientation={isHorizontal ? "vertical" : "horizontal"}
      aria-label={ariaLabel}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      title="Drag to resize (double-click to reset)"
      className={cn(
        "group relative shrink-0 select-none touch-none flex items-center justify-center",
        isHorizontal
          ? "w-2.5 h-full cursor-col-resize"
          : "h-2.5 w-full cursor-row-resize",
        className
      )}
    >
      <div
        className={cn(
          "rounded-full transition-all duration-150",
          isHorizontal
            ? "w-0.5 h-8 group-hover:w-1 group-hover:h-16"
            : "h-0.5 w-8 group-hover:h-1 group-hover:w-16",
          isDragging
            ? isHorizontal
              ? "w-1 h-24 bg-primary"
              : "h-1 w-24 bg-primary"
            : "bg-border group-hover:bg-ring"
        )}
      />
    </div>
  );
}
