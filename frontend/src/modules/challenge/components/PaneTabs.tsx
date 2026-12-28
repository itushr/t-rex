import { Fragment, type ReactNode } from "react";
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
        "shrink-0 flex items-center justify-between gap-2 border-border overflow-x-auto bg-foreground",
        className
      )}
    >
      <div
        role="tablist"
        className="inline-flex items-center gap-1 rounded-lg [corner-shape:squircle] p-px min-w-0"
      >
        {loading
          ? Array.from({ length: skeletonCount }).map((_, idx) => (
            <Fragment key={idx}>
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className="h-4 w-px bg-background/20 shrink-0"
                />
              )}
              <div className="h-11 px-5 inline-flex items-center">
                <SkeletonBlock
                  className={cn(
                    "h-4 rounded bg-background/20",
                    idx === 0 ? "w-18" : "w-16"
                  )}
                />
              </div>
            </Fragment>
          ))
          : tabs.map((tab, idx) => {
            const isActive = tab.id === activeTab;
            return (
              <Fragment key={tab.id}>
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-px bg-background/20 shrink-0"
                  />
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onChange(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 h-11 px-5 rounded-lg [corner-shape:squircle] whitespace-nowrap transition-colors cursor-pointer select-none",
                    isActive
                      ? "text-background"
                      : "text-background/70 hover:text-background"
                  )}
                >
                  <span>{tab.label}</span>
                  {tab.suffix}
                </button>
              </Fragment>
            );
          })}
      </div>

      {rightSlot && (
        <div className="shrink-0 flex items-center gap-2 pr-1">{rightSlot}</div>
      )}
    </div>
  );
}
