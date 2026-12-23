import { useEffect, useState, type RefObject } from "react";
import type { ModelTableVisualizerData, WasmRLAgentInstance } from "./modelTypes";
import { extractModelTable, formatCellValue, type ExtractedTableData } from "./tableExtractor";

interface VisualizerTableProps {
  agentRef: RefObject<WasmRLAgentInstance | null>;
  spec: ModelTableVisualizerData;
  columns?: readonly string[];
  keyHeader?: string;
  isOpen: boolean;
}

const EMPTY_DATA: ExtractedTableData = { columns: [], rows: [], summary: [] };

export function VisualizerTable({
  agentRef,
  spec,
  columns = [],
  keyHeader,
  isOpen,
}: VisualizerTableProps) {
  const [data, setData] = useState<ExtractedTableData>(EMPTY_DATA);
  const colsKey = columns.join("|");

  useEffect(() => {
    if (!isOpen) return;
    const colList = colsKey ? colsKey.split("|") : [];
    const poll = () => {
      try {
        setData(extractModelTable(agentRef.current, spec, colList));
      } catch {
        setData(EMPTY_DATA);
      }
    };
    poll();
    const id = window.setInterval(poll, 250);
    return () => window.clearInterval(id);
  }, [isOpen, agentRef, spec, colsKey]);

  const firstColLabel = keyHeader || spec.keyColumn?.label || "State";

  return (
    <div className="font-mono text-xs">
      {data.summary.length > 0 && (
        <div className="px-5 py-2 border-b border-neutral-800 flex items-center gap-4 text-[11px] text-neutral-400">
          {data.summary.map((item) => (
            <span key={item.label} className="tabular-nums">
              <span className="text-neutral-500">{item.label} </span>
              <span className="text-neutral-200">{item.value}</span>
            </span>
          ))}
        </div>
      )}

      {data.rows.length === 0 ? (
        <div className="px-5 py-8 text-center text-neutral-500 text-[11px]">
          No entries yet. Start training to populate.
        </div>
      ) : (
        <div className="px-5 py-2 max-h-72 overflow-auto scrollbar-thin scrollbar-thumb-accent/50">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-neutral-800 text-[11px] text-neutral-500">
                <th className="py-1.5 pr-3 text-left font-normal">{firstColLabel}</th>
                {data.columns.map((col) => (
                  <th key={col} className="py-1.5 px-2 text-right font-normal uppercase">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/50">
              {data.rows.map((row) => (
                <tr key={row.key} className="hover:bg-neutral-900/50">
                  <td className="py-1.5 pr-3 text-neutral-300 whitespace-nowrap">{row.key}</td>
                  {data.columns.map((col) => {
                    const raw = row.values[col];
                    const isBest = row.highlight === col;
                    const tone = isBest
                      ? "text-emerald-400"
                      : typeof raw === "number" && raw < 0
                        ? "text-neutral-500"
                        : raw === 0
                          ? "text-neutral-400"
                          : "text-neutral-200";
                    return (
                      <td key={col} className={`py-1.5 px-2 text-right tabular-nums whitespace-nowrap ${tone}`}>
                        {formatCellValue(raw)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
