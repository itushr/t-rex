import { useEffect, useState } from "react";
import { fetchModelInfo } from "@/services/api";
import { getPrivateModelInfo } from "@/services/privateApi";
import type { ModelInfo } from "@/types/model";
import type { DQNTelemetry } from "../../model/dqnAgent";

export interface DQNModelVisualizerProps {
  modelName: string;
  isPrivate?: boolean;
}

interface DQNModelInfo extends ModelInfo {
  layer_shape?: number[];
  input_dim?: number;
  param_count?: number;
  tries?: number;
  telemetry?: DQNTelemetry;
}

export function DQNModelVisualizer({ modelName, isPrivate = false }: DQNModelVisualizerProps) {
  const [info, setInfo] = useState<DQNModelInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetcher = isPrivate ? getPrivateModelInfo : fetchModelInfo;
    fetcher(modelName)
      .then((res: any) => {
        setInfo(res);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [modelName, isPrivate]);

  const shape = info?.layer_shape ?? [info?.input_dim || 64, 64, 32, info?.actions?.length || 3];
  const layerNames = ["Recorder Input", "Dense 1 (ReLU)", "Dense 2 (ReLU)", "Q-Values (Linear)"];
  const telemetry = info?.telemetry;

  return (
    <div className="flex flex-col h-full w-full overflow-hidden text-foreground bg-background">
      <header className="border-b border-border px-4 py-2.5 flex items-center justify-between flex-wrap gap-3 bg-background z-20">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-sm">{info?.model_name || modelName}</span>
          <span className="border border-border rounded px-2 py-0.5 text-xs text-muted-foreground uppercase">
            DQN Neural Network (ONNX)
          </span>
          {isPrivate && (
            <span className="bg-primary text-primary-foreground rounded px-2 py-0.5 text-xs font-mono">
              Private
            </span>
          )}
        </div>
        <span className="text-xs font-mono text-muted-foreground">
          {info?.tries !== undefined ? `${info.tries} Episodes` : ""}
        </span>
      </header>
      <div className="flex-1 overflow-auto p-6 max-w-4xl mx-auto w-full space-y-4">
        {loading ? (
          <div className="flex items-center justify-center h-48 text-xs text-muted-foreground">
            Loading DQN ONNX model...
          </div>
        ) : !info ? (
          <div className="border border-dashed border-border rounded p-8 text-center text-xs text-muted-foreground">
            Unable to load DQN model metadata.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
              <div className="p-3 rounded-xl bg-card border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Format</div>
                <div className="font-semibold mt-1">ONNX (Float32)</div>
              </div>
              <div className="p-3 rounded-xl bg-card border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Parameters</div>
                <div className="font-semibold mt-1">
                  {(info.param_count ?? telemetry?.paramCount)?.toLocaleString() ?? "—"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-card border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Train Steps</div>
                <div className="font-semibold mt-1">{telemetry?.trainSteps ?? "—"}</div>
              </div>
              <div className="p-3 rounded-xl bg-card border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Last Huber Loss</div>
                <div className="font-semibold mt-1 text-emerald-400">
                  {telemetry?.lastLoss !== null && telemetry?.lastLoss !== undefined
                    ? telemetry.lastLoss.toFixed(4)
                    : "—"}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-card border border-border space-y-3 font-mono text-xs">
              <div className="text-[11px] uppercase text-muted-foreground">Network Topology</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {shape.map((units, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-background border border-border text-center">
                    <div className="text-[10px] text-muted-foreground">{layerNames[idx] || `Layer ${idx}`}</div>
                    <div className="text-base font-bold mt-1">{units}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-xs">
              <div className="p-4 rounded-xl bg-card border border-border">
                <div className="text-[10px] text-muted-foreground uppercase mb-2">
                  Output Q-Value Actions ({info.actions?.length ?? 0})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(info.actions || []).map((act) => (
                    <span
                      key={act}
                      className="px-2 py-0.5 rounded bg-background border border-border uppercase"
                    >
                      {act}
                    </span>
                  ))}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-card border border-border">
                <div className="text-[10px] text-muted-foreground uppercase mb-2">
                  Recorder Input Features ({info.features?.length ?? 0})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(info.features || []).map((feat) => (
                    <span key={feat} className="px-2 py-0.5 rounded bg-background border border-border">
                      {feat}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default DQNModelVisualizer;
