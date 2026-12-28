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
        "shrink-0 flex items-center justify-between gap-2 px-5 py-7 border-border bg-card overflow-x-auto",
        className
      )}
    >
      <div
        role="tablist"
        className="inline-flex items-center gap-1 rounded-lg [corner-shape:squircle] bg-foreground border border-border p-px min-w-0"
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
                  "inline-flex items-center gap-1.5 h-9 px-5 rounded-lg [corner-shape:squircle] whitespace-nowrap transition-colors cursor-pointer select-none",
                  isActive
                    ? "bg-card text-foreground"
                    : "text-background/80 border border-transparent hover:text-background"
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
