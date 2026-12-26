import type { DerivedValue } from "../../components/modules/derivedTypes";
import type { ModalOption } from "../../types/modalOptions";
import type { GameStateSnapshot } from "./visualizerTypes";

export type FeatureSourceMode = "variables" | "observations";

function formatVal(v: DerivedValue | null | undefined): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return Number.isFinite(v) ? (Number.isInteger(v) ? String(v) : String(Number(v.toFixed(3)))) : "—";
  return String(v);
}

function kvRow(id: string, label: string, value: string, valueClass = "text-white"): ModalOption {
  return {
    id,
    type: "custom",
    content: {
      node: (
        <div className="flex items-center justify-between gap-3 py-2 text-xs">
          <span className="font-mono text-neutral-400 truncate">{label}</span>
          <span className={`font-mono tabular-nums truncate ${valueClass}`}>{value}</span>
        </div>
      ),
    },
  };
}

function mapToRows(prefix: string, record: Record<string, DerivedValue>): ModalOption[] {
  return Object.entries(record).map(([key, val]) =>
    kvRow(`${prefix}-${key}`, key, formatVal(val), val === true ? "text-emerald-400" : val === false ? "text-neutral-500" : "text-neutral-100")
  );
}

interface BuildGameStateOptionsArgs {
  snapshot: GameStateSnapshot | null;
  pausePerPrediction: boolean;
  onTogglePausePerPrediction: (enabled: boolean) => void;
  sourceMode: FeatureSourceMode;
  onChangeSourceMode: (mode: FeatureSourceMode) => void;
}

export function buildGameStateOptions({
  snapshot, pausePerPrediction, onTogglePausePerPrediction, sourceMode, onChangeSourceMode,
}: BuildGameStateOptionsArgs): ModalOption[] {
  const pred = snapshot?.prediction;
  const stateEntries = snapshot ? mapToRows("st", snapshot.state) : [];
  const hasVariables = Boolean(snapshot && Object.keys(snapshot.variables).length > 0);
  const dataSource =
    sourceMode === "variables" && hasVariables
      ? snapshot!.variables
      : (snapshot?.observations ?? {});
  const dataEntries = mapToRows("src", dataSource);

  const options: ModalOption[] = [
    {
      id: "pause-per-prediction",
      type: "toggle",
      content: {
        title: "Pause per prediction",
        subtitle: "Pause after each RL decision step to inspect live state",
        default: false,
        value: pausePerPrediction,
        onChange: onTogglePausePerPrediction,
      },
    },
    {
      id: "prediction-group",
      type: "group",
      content: {
        name: "Prediction",
        content: [
          kvRow("pred-state", "state", pred?.stateKey || snapshot?.stateKey || "—", "text-neutral-200"),
          kvRow("pred-greedy", "predicted", pred?.predictedAction ?? "—", pred ? "text-sky-400 uppercase" : "text-neutral-500"),
          kvRow("pred-exec", "executed", pred?.executedAction ?? "—", pred ? "text-emerald-400 uppercase" : "text-neutral-500"),
          kvRow("pred-reward", "reward", snapshot ? formatVal(snapshot.totalReward) : "—", "text-neutral-200"),
        ],
      },
    },
  ];

  if (stateEntries.length > 0) {
    options.push({ id: "state-group", type: "group", content: { name: "State", content: stateEntries } });
  }
  if (dataEntries.length > 0) {
    options.push({
      id: "inputs-group",
      type: "group",
      content: {
        name: sourceMode === "variables" && hasVariables ? "Variables" : "Observations",
        actions: hasVariables
          ? [
              { label: "Variables", onClick: () => onChangeSourceMode("variables"), variant: sourceMode === "variables" ? "primary" : "secondary" },
              { label: "Raw", onClick: () => onChangeSourceMode("observations"), variant: sourceMode === "observations" ? "primary" : "secondary" },
            ]
          : undefined,
        content: dataEntries,
      },
    });
  }
  return options;
}
