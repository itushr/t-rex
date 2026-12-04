import { useEffect, useState, useMemo } from "react";
import { CheckCircle2, CircleAlert, Download, Loader2, Save } from "lucide-react";
import { GameSample, TrainResult } from "../types/train";
import { TrimGameplayStep } from "../components/train/TrimGameplayStep";
import { ModelSelectStep } from "../components/train/ModelSelectStep";
import { FeatureSelectStep } from "../components/train/FeatureSelectStep";
import { TrainResultCard } from "../components/train/TrainResultCard";
import {
  createPrivateDataset,
  getPrivateGameplay,
  savePrivateGameplay,
  trainPrivateModel,
} from "../services/privateApi";
import { useDashboardStore } from "../stores/dashboardStore";
import {
  getGameAdapter,
  getGameFeatures,
  getGameTrainModels,
  getDefaultModel,
  getDefaultFeatures,
} from "../games";
import { DEFAULT_GAME_ID, normalizeGameId } from "../constants/games";
import Header from "../components/Header";

type StepStatus = "pending" | "active" | "done" | "error";

interface TrainStepStatus {
  key: "gameplay" | "dataset" | "model" | "onnx";
  label: string;
  status: StepStatus;
}

const INITIAL_TRAIN_STEPS: TrainStepStatus[] = [
  { key: "gameplay", label: "Save gameplay", status: "pending" },
  { key: "dataset", label: "Create & save dataset", status: "pending" },
  { key: "model", label: "Train & save model", status: "pending" },
  { key: "onnx", label: "Convert to ONNX", status: "pending" },
];

function defaultTrim(len: number): [number, number] {
  if (len <= 20) return [0, len];
  const trim = Math.min(25, Math.max(2, Math.floor(len * 0.08)));
  return [trim, len - trim];
}

function escapeCsvCell(val: unknown): string {
  const s = val === undefined || val === null ? "" : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function buildDatasetCsv(samples: GameSample[], selectedFeatures: string[]): string {
  const cols = [...selectedFeatures, "action"];
  const lines = [cols.join(",")];
  for (const row of samples) {
    lines.push(cols.map((col) => escapeCsvCell(row[col])).join(","));
  }
  return lines.join("\n");
}

export function Train({ gameId = DEFAULT_GAME_ID }: { gameId?: string }) {
  const queryParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const resolvedGameId = normalizeGameId(queryParams?.get("game") || gameId);
  const queryGameplayId = queryParams?.get("gameplay") || null;

  const gameAdapter = useMemo(() => getGameAdapter(resolvedGameId), [resolvedGameId]);
  const gameFeatures = useMemo(() => getGameFeatures(resolvedGameId), [resolvedGameId]);
  const gameModels = useMemo(() => getGameTrainModels(resolvedGameId), [resolvedGameId]);

  const [samples, setSamples] = useState<GameSample[]>([]);
  const [trimRange, setTrimRange] = useState<[number, number]>([0, 0]);
  const [modelType, setModelType] = useState<string>(() => getDefaultModel(resolvedGameId));
  const [features, setFeatures] = useState<string[]>(() => getDefaultFeatures(resolvedGameId));

  const [savedGameplayId, setSavedGameplayId] = useState<string | null>(queryGameplayId);
  const [savingGameplay, setSavingGameplay] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [trainSteps, setTrainSteps] = useState<TrainStepStatus[] | null>(null);
  const [result, setResult] = useState<TrainResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setModelType(getDefaultModel(resolvedGameId));
    setFeatures(getDefaultFeatures(resolvedGameId));
  }, [resolvedGameId]);

  useEffect(() => {
    if (queryGameplayId) {
      setSavedGameplayId(queryGameplayId);
      getPrivateGameplay(queryGameplayId)
        .then((d) => {
          if (d?.samples) {
            setSamples(d.samples);
            setTrimRange(defaultTrim(d.samples.length));
          }
        })
        .catch(() => {});
      return;
    }
    const raw =
      sessionStorage.getItem(`${resolvedGameId}_local_samples`) ||
      sessionStorage.getItem(`${gameId}_local_samples`);
    const parsed: GameSample[] = raw ? JSON.parse(raw) : [];
    if (parsed.length) {
      setSamples(parsed);
      setTrimRange(defaultTrim(parsed.length));
    }
  }, [resolvedGameId, gameId, queryGameplayId]);

  const nav = (url: string) => {
    window.history.pushState(null, "", url);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const setStepStatus = (
    key: TrainStepStatus["key"],
    status: StepStatus
  ) => {
    setTrainSteps((prev) =>
      (prev || INITIAL_TRAIN_STEPS).map((step) =>
        step.key === key ? { ...step, status } : step
      )
    );
  };

  const handleSaveGameplay = async () => {
    if (!samples.length || savingGameplay || loading) return;
    setSavingGameplay(true);
    setError(null);
    setSaveNotice(null);
    try {
      const saved = await savePrivateGameplay(samples, undefined, resolvedGameId);
      const id = saved.id || saved.name;
      setSavedGameplayId(id);
      setSaveNotice(`Saved gameplay "${saved.display_name || id}"`);
      useDashboardStore.getState().invalidate();
    } catch (err: any) {
      setError(err?.message || "Failed to save gameplay");
    } finally {
      setSavingGameplay(false);
    }
  };

  const handleDownloadDataset = () => {
    if (!samples.length || !features.length) return;
    const sliced = samples.slice(trimRange[0], trimRange[1]);
    const csv = buildDatasetCsv(sliced, features);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${resolvedGameId}_dataset.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleTrain = async () => {
    if (!samples.length || loading) return;
    setLoading(true);
    setError(null);
    setSaveNotice(null);
    setResult(null);
    setTrainSteps(INITIAL_TRAIN_STEPS.map((s) => ({ ...s, status: "pending" })));

    let activeStep: TrainStepStatus["key"] = "gameplay";
    let onnxTimer: ReturnType<typeof setTimeout> | null = null;

    try {
      // Step 1: Save full-feature gameplay (API call 1)
      let gpId = savedGameplayId;
      if (!gpId) {
        setStepStatus("gameplay", "active");
        const gpRes = await savePrivateGameplay(samples, undefined, resolvedGameId);
        gpId = gpRes.id || gpRes.name;
        setSavedGameplayId(gpId);
      }
      setStepStatus("gameplay", "done");

      // Step 2: Create & save sliced selected-feature dataset (API call 2)
      activeStep = "dataset";
      setStepStatus("dataset", "active");
      const slicedSamples = samples.slice(trimRange[0], trimRange[1]);
      const dsRes = await createPrivateDataset({
        gameplay_id: gpId || undefined,
        game_id: resolvedGameId,
        samples: slicedSamples,
        selected_features: features,
        start_idx: trimRange[0],
        end_idx: trimRange[1],
      });
      setStepStatus("dataset", "done");

      // Steps 3 & 4: Train & save sklearn model + convert to ONNX (API call 3)
      activeStep = "model";
      setStepStatus("model", "active");
      onnxTimer = setTimeout(() => {
        activeStep = "onnx";
        setStepStatus("model", "done");
        setStepStatus("onnx", "active");
      }, 450);

      const data = await trainPrivateModel({
        gameplay_id: dsRes.gameplay_id || gpId,
        dataset_key: dsRes.dataset_key,
        model_type: modelType,
        selected_features: features,
        game_id: resolvedGameId,
      });

      if (onnxTimer) {
        clearTimeout(onnxTimer);
        onnxTimer = null;
      }
      setStepStatus("model", "done");
      setStepStatus("onnx", "done");
      setResult(data);
      useDashboardStore.getState().invalidate();
    } catch (err: any) {
      if (onnxTimer) clearTimeout(onnxTimer);
      setStepStatus(activeStep, "error");
      setError(err?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  if (!samples.length) {
    return (
      <div className="dark min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-sm w-full border border-border rounded-xl bg-card p-6 text-center space-y-4">
          <h2 className="text-lg font-medium">No Gameplay Data</h2>
          <p className="text-xs text-muted-foreground">
            Record a session on /try-web or choose a saved run from your dashboard.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => nav(`/try-web/immitation/${resolvedGameId}`)}
              className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium cursor-pointer"
            >
              /try-web
            </button>
            <button
              onClick={() => nav("/dashboard")}
              className="flex-1 py-2 rounded-lg border border-border bg-secondary text-secondary-foreground text-xs font-medium cursor-pointer"
            >
              Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeCount = trimRange[1] - trimRange[0];

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-8 md:py-12 flex flex-col items-center">
      <Header />
      <div className="max-w-4xl w-full flex flex-col gap-2 mt-20">
        <TrimGameplayStep
          samples={samples}
          trimRange={trimRange}
          validActions={gameAdapter?.validActions}
          onChange={setTrimRange}
        />
        <div className="flex gap-2">
          <ModelSelectStep modelType={modelType} models={gameModels} onChange={setModelType} />
          <FeatureSelectStep selected={features} features={gameFeatures} onChange={setFeatures} />
        </div>
        {error && (
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-mono">
            {error}
          </div>
        )}
        {saveNotice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-mono flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{saveNotice}</span>
          </div>
        )}
        {result && <TrainResultCard result={result} gameId={resolvedGameId} onNavigate={nav} />}

        {trainSteps && (
          <div
            data-testid="train-live-status"
            className="w-full rounded-xl border border-border bg-card px-4 py-3"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              {trainSteps.map((step, idx) => (
                <div
                  key={step.key}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border ${
                    step.status === "done"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : step.status === "active"
                        ? "border-primary/50 bg-primary/10 text-foreground"
                        : step.status === "error"
                          ? "border-destructive/50 bg-destructive/10 text-destructive"
                          : "border-border bg-muted/30 text-muted-foreground"
                  }`}
                >
                  {step.status === "done" ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />
                  ) : step.status === "active" ? (
                    <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                  ) : step.status === "error" ? (
                    <CircleAlert className="size-3.5 shrink-0 text-destructive" />
                  ) : (
                    <span className="size-3.5 shrink-0 inline-flex items-center justify-center rounded-full border border-current text-[10px]">
                      {idx + 1}
                    </span>
                  )}
                  <span className="truncate">{step.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap sm:flex-nowrap gap-2">
          <button
            type="button"
            onClick={handleDownloadDataset}
            disabled={activeCount < 1 || features.length === 0}
            className="py-3 px-4 rounded-xl border border-border bg-secondary text-secondary-foreground font-medium text-xs sm:text-sm hover:bg-muted disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="size-4" />
            <span>Download Dataset</span>
          </button>

          <button
            type="button"
            onClick={handleSaveGameplay}
            disabled={savingGameplay || loading || samples.length < 1}
            className="py-3 px-4 rounded-xl border border-border bg-secondary text-secondary-foreground font-medium text-xs sm:text-sm hover:bg-muted disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {savingGameplay ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            <span>{savingGameplay ? "Saving..." : "Save Gameplay"}</span>
          </button>

          <button
            type="button"
            onClick={handleTrain}
            disabled={loading || activeCount < 10 || features.length === 0}
            className="flex-1 py-3 px-6 rounded-xl bg-primary text-primary-foreground font-medium text-xs sm:text-sm hover:opacity-90 disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            {loading && <Loader2 className="size-4 animate-spin" />}
            <span>
              {loading
                ? "Training Pipeline Running..."
                : `Train ${modelType.replace(/_/g, " ")} (${activeCount} frames)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default Train;
