import { useEffect, useState, useMemo } from "react";
import { Loader2 } from "lucide-react";
import { GameSample, TrainResult } from "../types/train";
import { TrimGameplayStep } from "../components/train/TrimGameplayStep";
import { ModelSelectStep } from "../components/train/ModelSelectStep";
import { FeatureSelectStep } from "../components/train/FeatureSelectStep";
import { TrainResultCard } from "../components/train/TrainResultCard";
import { getPrivateGameplay, savePrivateTrainedModel } from "../services/privateApi";
import { getGameFeatures, getGameTrainModels, getDefaultModel, getDefaultFeatures } from "../games";
import { trainBrowserModel } from "../models/trainer";
import { useDashboardStore } from "../stores/dashboardStore";
import Header from "../components/Header";

function defaultTrim(len: number): [number, number] {
  return len <= 20 ? [0, len] : [Math.min(25, Math.max(2, Math.floor(len * 0.08))), len - Math.min(25, Math.max(2, Math.floor(len * 0.08)))];
}

export function Train({ gameId = "trex" }: { gameId?: string }) {
  const gameFeatures = useMemo(() => getGameFeatures(gameId), [gameId]);
  const gameModels = useMemo(() => getGameTrainModels(gameId), [gameId]);
  const [samples, setSamples] = useState<GameSample[]>([]);
  const [trimRange, setTrimRange] = useState<[number, number]>([0, 0]);
  const [modelType, setModelType] = useState<string>(() => getDefaultModel(gameId));
  const [features, setFeatures] = useState<string[]>(() => getDefaultFeatures(gameId));
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TrainResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem(`${gameId}_local_samples`) || sessionStorage.getItem("dino_local_samples");
    const parsed: GameSample[] = raw ? JSON.parse(raw) : [];
    if (parsed.length) { setSamples(parsed); setTrimRange(defaultTrim(parsed.length)); return; }
    const q = new URLSearchParams(window.location.search).get("gameplay");
    if (q) getPrivateGameplay(q).then((d) => d?.samples && (setSamples(d.samples), setTrimRange(defaultTrim(d.samples.length)))).catch(() => {});
  }, [gameId]);

  const nav = (url: string) => { window.history.pushState(null, "", url); window.dispatchEvent(new PopStateEvent("popstate")); };

  const handleTrain = async () => {
    if (!samples.length) return;
    setLoading(true); setError(null);
    try {
      const activeSamples = samples.slice(trimRange[0], trimRange[1]);
      const trained = trainBrowserModel(modelType, activeSamples, features, { gameId });
      const saved = await savePrivateTrainedModel({
        model_name: trained.model_name, game_id: gameId, model_type: trained.model_type,
        accuracy: trained.accuracy, samples: trained.samples, features: trained.features,
        actions: trained.actions, tree: (trained as any).tree, trees: (trained as any).trees,
      });
      useDashboardStore.getState().invalidate();
      setResult({ ...trained, model_name: saved.model_name || trained.model_name });
    } catch (err: any) { setError(err?.message || String(err)); }
    finally { setLoading(false); }
  };

  if (!samples.length) {
    return (
      <div className="dark min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-sm w-full border border-border rounded-xl bg-card p-6 text-center space-y-4">
          <h2 className="text-lg font-medium">No Gameplay Data</h2>
          <p className="text-xs text-muted-foreground">Record a session on /try-web or choose a saved run from your dashboard.</p>
          <div className="flex gap-2">
            <button onClick={() => nav(gameId === "trex" ? "/try-web" : `/try-web/${gameId}`)} className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium cursor-pointer">/try-web</button>
            <button onClick={() => nav("/dashboard")} className="flex-1 py-2 rounded-lg border border-border bg-secondary text-secondary-foreground text-xs font-medium cursor-pointer">Dashboard</button>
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
        <TrimGameplayStep samples={samples} trimRange={trimRange} onChange={setTrimRange} />
        <div className="flex gap-2">
          <ModelSelectStep modelType={modelType} models={gameModels} onChange={setModelType} />
          <FeatureSelectStep selected={features} features={gameFeatures} onChange={setFeatures} />
        </div>
        {error && <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-mono">{error}</div>}
        {result && <TrainResultCard result={result} gameId={gameId} onNavigate={nav} />}
        <button
          type="button" onClick={handleTrain} disabled={loading || activeCount < 10 || features.length === 0}
          className="w-full py-3 px-6 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          {loading && <Loader2 className="size-4 animate-spin" />}
          <span>{loading ? "Training in Browser..." : `Train ${modelType.replace("_", " ")} (${activeCount} frames)`}</span>
        </button>
      </div>
    </div>
  );
}
export default Train;
