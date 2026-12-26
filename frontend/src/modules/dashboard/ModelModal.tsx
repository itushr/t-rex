import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Clock4, FlaskConical, Gamepad2, Loader2, Lock, Play, Trophy, X } from "lucide-react";
import {
  testDashboardModel,
  type DashboardListItem,
  type ModelTestResult,
} from "../../components/modules/fileApi";
import { Button } from "../../components/ui/button";
import { formatTimeAgo, getCardSubtitle, getGameCardMeta } from "./metadata";

const PIXEL_FONT_STYLE = { fontFamily: "'Press Start 2P', monospace" } as const;

interface ModelModalProps {
  item: DashboardListItem;
  onClose: () => void;
}

function getInfoMeta(config: Record<string, unknown>) {
  const tries =
    typeof config?.tries === "number" && Number.isFinite(config.tries) ? config.tries : null;
  const actions = Array.isArray(config?.actions)
    ? config.actions.map(String).filter(Boolean)
    : [];
  const rawStates = config?.states;
  const statesCount = Array.isArray(rawStates)
    ? rawStates.length
    : rawStates && typeof rawStates === "object"
      ? Object.keys(rawStates as Record<string, unknown>).length
      : null;

  const metrics =
    config?.metrics && typeof config.metrics === "object" && !Array.isArray(config.metrics)
      ? (config.metrics as Record<string, unknown>)
      : null;
  const accuracy =
    typeof metrics?.accuracy === "number" && Number.isFinite(metrics.accuracy)
      ? metrics.accuracy
      : null;
  const samples =
    typeof metrics?.samples === "number" && Number.isFinite(metrics.samples)
      ? metrics.samples
      : null;
  const featuresCount = Array.isArray(config?.features) ? config.features.length : null;

  return { tries, actions, statesCount, accuracy, samples, featuresCount };
}

export function ModelModal({ item, onClose }: ModelModalProps) {
  const navigate = useNavigate();
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<ModelTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const game = getGameCardMeta(item.game);
  const subtitle = getCardSubtitle(item);
  const title = item.display_name || item.id;
  const ago = formatTimeAgo(item.timestamp);
  const { tries, actions, statesCount, accuracy, samples, featuresCount } = useMemo(
    () => getInfoMeta(item.config),
    [item.config]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      abortRef.current?.abort();
    };
  }, [onClose]);

  const handleTryModel = useCallback(() => {
    abortRef.current?.abort();
    navigate(`/lab/autoplay/${encodeURIComponent(item.id)}`);
  }, [item.id, navigate]);

  const handleTestModel = useCallback(async () => {
    if (testing) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setTesting(true);
    setError(null);
    setResult(null);

    try {
      const res = await testDashboardModel(item.id, item.game, controller.signal);
      if (!controller.signal.aborted) {
        setResult(res);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : "Failed to simulate model");
    } finally {
      if (!controller.signal.aborted) {
        setTesting(false);
      }
    }
  }, [item.game, item.id, testing]);

  const primaryScore = result && result.scores.length > 0 ? result.scores[0] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/75 backdrop-blur-md animate-in fade-in-0 duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-modal-title"
    >
      <div
        className="w-full max-w-md border-2 border-border rounded-xl p-1 shadow-xl bg-background/60 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-card text-card-foreground rounded-xl p-5 flex flex-col gap-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-12 w-12 rounded-lg bg-muted/60 border border-border flex items-center justify-center shrink-0">
                {game.thumbnail ? (
                  <img
                    src={game.thumbnail}
                    alt={game.name}
                    className="h-8 w-8 object-contain"
                  />
                ) : (
                  <Gamepad2 className="h-7 w-7 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="model-modal-title"
                  className="text-sm font-semibold truncate text-foreground"
                >
                  {title}
                </h2>
                <p
                  style={PIXEL_FONT_STYLE}
                  className="text-[10px] text-muted-foreground mt-1 truncate"
                >
                  {game.name} · {subtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Model info */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Visibility</div>
              <div className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                <Lock className="size-3 text-muted-foreground" />
                Private
              </div>
            </div>
            <div className="rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
              <div className="text-[11px] text-muted-foreground">Created</div>
              <div className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                <Clock4 className="size-3 text-muted-foreground" />
                {ago || "—"}
              </div>
            </div>
            {tries !== null && (
              <div className="rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">Training Episodes</div>
                <div className="mt-0.5 font-medium text-foreground">{tries}</div>
              </div>
            )}
            {statesCount !== null && (
              <div className="rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">State Features</div>
                <div className="mt-0.5 font-medium text-foreground">{statesCount}</div>
              </div>
            )}
            {accuracy !== null && (
              <div className="rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">Train Accuracy</div>
                <div className="mt-0.5 font-medium text-foreground">
                  {(accuracy * 100).toFixed(1)}%
                </div>
              </div>
            )}
            {samples !== null && (
              <div className="rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">Training Samples</div>
                <div className="mt-0.5 font-medium text-foreground">{samples}</div>
              </div>
            )}
            {statesCount === null && featuresCount !== null && featuresCount > 0 && (
              <div className="rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">Features</div>
                <div className="mt-0.5 font-medium text-foreground">{featuresCount}</div>
              </div>
            )}
            {actions.length > 0 && (
              <div className="col-span-2 rounded-lg bg-muted/40 border border-border/70 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">Actions</div>
                <div className="mt-0.5 font-medium text-foreground truncate">
                  {actions.join(", ")}
                </div>
              </div>
            )}
          </div>

          {/* Simulation output */}
          {(testing || result || error) && (
            <div className="rounded-lg border border-border bg-muted/40 px-4 py-3">
              {testing && (
                <div className="flex items-center justify-center gap-2.5 py-1 text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin text-foreground" />
                  <span>Running server simulation...</span>
                </div>
              )}

              {!testing && error && (
                <div className="text-xs text-destructive text-center py-0.5">{error}</div>
              )}

              {!testing && result && (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Trophy className="size-4 text-foreground shrink-0" />
                    <div>
                      <div className="font-medium text-foreground">Test Score</div>
                      <div className="text-[11px] text-muted-foreground">
                        {result.limiting === "time" ? "Stopped at 1m limit" : "Completed episode"}
                      </div>
                    </div>
                  </div>
                  <div
                    style={PIXEL_FONT_STYLE}
                    className="text-base sm:text-lg text-foreground"
                  >
                    {primaryScore !== null ? primaryScore : "—"}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              size="lg"
              onClick={handleTryModel}
              className="w-full cursor-pointer"
            >
              <Play />
              Try Model
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={testing}
              onClick={handleTestModel}
              className="w-full cursor-pointer"
            >
              {testing ? <Loader2 className="animate-spin" /> : <FlaskConical />}
              {testing ? "Testing..." : "Test Model"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
