import React, { useRef, useEffect } from "react";
import { PlaybackMetaStep } from "../../types/playback";

interface Props {
  modelType: string;
  steps: PlaybackMetaStep[];
  activeStepNo: number;
  onSelectStep: (stepNo: number) => void;
}

export const PlaybackPredictionSidebar: React.FC<Props> = ({
  modelType, steps, activeStepNo, onSelectStep,
}) => {
  const activeRowRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeStepNo]);

  const isRf = modelType === "random_forest";
  const firstStep: Record<string, any> = steps[0] ?? {};

  // Discover probability columns (p_<action>) or fallback summary columns dynamically
  const probKeys = isRf
    ? Object.keys(firstStep).filter((k) => k.startsWith("p_") && typeof firstStep[k] === "number")
    : [];

  const summaryKeys = (!isRf || probKeys.length === 0)
    ? Object.keys(firstStep)
        .filter((k) => k !== "step" && k !== "action" && !k.startsWith("p_") && typeof firstStep[k] !== "object")
        .slice(0, 2)
    : [];

  const formatBadge = (act: string) => {
    if (act === "none") return "bg-none/20 text-muted-foreground border-border";
    if (act === "jump" || act === "up") return "bg-jump/20 text-jump border-jump";
    if (act === "duck" || act === "down") return "bg-duck/20 text-duck border-duck";
    return "bg-primary/15 text-primary border-primary/40";
  };

  return (
    <div className="w-120 min-w-105 max-w-135 bg-bg-panel border-r border-border flex flex-col h-full z-10">
      <div className="p-2.5 border-b border-border flex items-center justify-between text-xs">
        <span className="font-semibold uppercase tracking-wider">Predictions</span>
        <span className="text-[11px] font-mono text-muted-foreground">Step {activeStepNo} / {steps.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-accent">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 bg-background border-b border-border z-5">
            <tr className="text-left text-muted-foreground text-[10px] uppercase font-mono">
              <th className="p-2">#</th>
              {probKeys.length > 0
                ? probKeys.map((k) => (
                    <th key={k} className="p-2 text-center">p({k.slice(2)})</th>
                  ))
                : summaryKeys.map((k) => (
                    <th key={k} className="p-2">{k.replace(/_/g, " ")}</th>
                  ))}
              <th className="p-2 text-center">action</th>
            </tr>
          </thead>
          <tbody>
            {steps.map((s) => {
              const isSelected = s.step === activeStepNo;
              const act = String(s.action ?? "none").toLowerCase();
              const row = s as Record<string, any>;

              return (
                <tr
                  key={s.step}
                  ref={isSelected ? activeRowRef : null}
                  onClick={() => onSelectStep(s.step)}
                  className={`border-b border-border cursor-pointer transition-colors ${
                    isSelected ? "bg-accent border-l-2 border-l-accent" : "hover:bg-card"
                  }`}
                >
                  <td className="p-2 font-mono text-muted-foreground">{s.step}</td>
                  {probKeys.length > 0
                    ? probKeys.map((k) => (
                        <td key={k} className="p-2 text-center font-mono">
                          {Math.round((Number(row[k]) || 0) * 100)}%
                        </td>
                      ))
                    : summaryKeys.map((k) => (
                        <td key={k} className="p-2 truncate max-w-36 font-mono text-xs">
                          {row[k] ?? "-"}
                        </td>
                      ))}
                  <td className="p-2 text-center">
                    <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${formatBadge(act)}`}>
                      {act}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
