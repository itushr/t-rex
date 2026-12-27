import type { ReactNode } from "react";
import { cn } from "cn";
import { SkeletonBlock } from "./SkeletonBlock";

export interface PaneTabItem {
  id: string;
  label: string;
  suffix?: ReactNode;
}

interface PaneTabsProps {
  tabs: PaneTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  loading?: boolean;
  skeletonCount?: number;
  rightSlot?: ReactNode;
  className?: string;
}

export function PaneTabs({
  tabs,
  activeTab,
  onChange,
  loading = false,
  skeletonCount = 4,
  rightSlot,
  className,
}: PaneTabsProps) {
  return (
    <div
      className={cn(
        "shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-card overflow-x-auto",
        className
      )}
    >
      <div
        role="tablist"
        className="inline-flex items-center gap-1 rounded-lg bg-muted/70 border border-border p-1 min-w-0"
      >
        {loading
          ? Array.from({ length: skeletonCount }).map((_, idx) => (
              <SkeletonBlock
                key={idx}
                className={cn(
                  "h-8 rounded-md",
                  idx === 0 ? "w-22 bg-card border border-border/60" : "w-20"
                )}
              />
            ))
          : tabs.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onChange(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-sm font-medium whitespace-nowrap transition-colors cursor-pointer select-none",
                    isActive
                      ? "bg-card text-foreground border border-border shadow-2xs"
                      : "text-muted-foreground border border-transparent hover:text-foreground hover:bg-accent/60"
                  )}
                >
                  <span>{tab.label}</span>
                  {tab.suffix}
                </button>
              );
            })}
      </div>

      {rightSlot && (
        <div className="shrink-0 flex items-center gap-2 pr-1">{rightSlot}</div>
      )}
    </div>
  );
}
