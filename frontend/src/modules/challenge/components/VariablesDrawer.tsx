import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { AllowedVariableInfo } from "../types";

interface VariablesDrawerProps {
  variables: AllowedVariableInfo[];
  onInsertVariable?: (name: string) => void;
  rightAction?: React.ReactNode;
}

export function VariablesDrawer({
  variables,
  onInsertVariable,
  rightAction,
}: VariablesDrawerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="shrink-0 border-b border-border/70 bg-card">
      <div className="h-10 px-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {open ? (
            <ChevronDown className="size-4" />
          ) : (
            <ChevronRight className="size-4" />
          )}
          <span>Variables ({variables.length})</span>
        </button>

        {rightAction && <div className="flex items-center gap-2">{rightAction}</div>}
      </div>

      {open && (
        <div className="px-5 pb-3.5 pt-1 border-t border-border/50 bg-muted/25">
          {variables.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No observation variables are allowed for this challenge.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {variables.map((v) => {
                const interactive = typeof onInsertVariable === "function";
                return (
                  <button
                    key={v.name}
                    type="button"
                    disabled={!interactive}
                    onClick={() => onInsertVariable?.(v.name)}
                    title={v.desc ?? v.name}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-card border border-border font-mono text-xs text-foreground hover:bg-accent disabled:hover:bg-card transition-colors disabled:cursor-default cursor-pointer"
                  >
                    <span>{v.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
