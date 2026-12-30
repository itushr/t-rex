import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import type { DerivedSpecInput, DerivedSpecMap } from "@/components/modules/derivedTypes";
import { resolveGame } from "@/components/modules/gameLoader";
import { loadRLModelInstance, resolveModel } from "@/components/modules/modelLoader";
import { useWasmGame } from "@/components/modules/useWasmGame";
import { extractAllowedVariables } from "../challengeState";
import { PaneCard } from "../components/PaneCard";
import type { ChallengeData, LoadedAutoplayModel } from "../types";
import {
  Section6OnnxDqnRunner,
  type Section6DqnEncoderConfig,
} from "./onnxDqnRunner";
import {
  Section6OnnxImitationRunner,
  type Section6FeatureEncoder,
} from "./onnxImitationRunner";
import { useSection6Loop, type Section6ActiveRunner } from "./useSection6Loop";

interface Section6Props {
  challenge: ChallengeData;
  loadedModel: LoadedAutoplayModel;
  onClose: () => void;
}

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function parseEncoder(cfg: Record<string, unknown>): Section6FeatureEncoder | null {
  const raw = asObj(cfg.encoder);
  if (!Array.isArray(raw.encoded_features) || raw.encoded_features.length === 0) {
    return null;
  }
  const rawCats = asObj(raw.categories);
  const categories: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(rawCats)) {
    if (Array.isArray(v)) categories[k] = v.map(String);
  }
  return {
    raw_features: Array.isArray(raw.raw_features) ? raw.raw_features.map(String) : [],
    numeric_features: Array.isArray(raw.numeric_features)
      ? raw.numeric_features.map(String)
      : [],
    categorical_features: Array.isArray(raw.categorical_features)
      ? raw.categorical_features.map(String)
      : [],
    categories,
    encoded_features: raw.encoded_features.map(String),
  };
}

function parseDqnEncoder(
  cfg: Record<string, unknown>
): Section6DqnEncoderConfig | null {
  const raw = asObj(cfg.stateEncoder ?? cfg.state_encoder);
  const dim = Number(raw.input_dim);
  if (!Number.isFinite(dim) || dim <= 0) return null;

  const toNumMap = (v: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const [k, n] of Object.entries(asObj(v))) {
      if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
    }
    return out;
  };

  return {
    input_dim: dim,
    numeric_slots: toNumMap(raw.numeric_slots),
    token_slots: toNumMap(raw.token_slots),
    next_free: Number(raw.next_free) || 0,
  };
}

export function Section6({
  challenge,
  loadedModel,
  onClose,
}: Section6Props) {
  const gameConfig = useMemo(
    () => resolveGame(loadedModel.file.game || challenge.game || "t-rex"),
    [loadedModel.file.game, challenge.game]
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const externalSteppingRef = useRef(true);
  const runnerRef = useRef<Section6ActiveRunner | null>(null);
  const autoStartedRef = useRef(false);

  const game = useWasmGame(gameConfig, canvasRef, externalSteppingRef);

  const [runnerReady, setRunnerReady] = useState(false);
  const [runnerError, setRunnerError] = useState<string | null>(null);
  const [fastMode, setFastMode] = useState(loadedModel.autoStartFast);
  const [soundEnabled, setSoundEnabled] = useState(!loadedModel.autoStartFast);

  useEffect(() => {
    setFastMode(loadedModel.autoStartFast);
    setSoundEnabled(!loadedModel.autoStartFast);
    autoStartedRef.current = false;
  }, [loadedModel.file.id, loadedModel.autoStartFast]);

  const modelCfg = useMemo(
    () => asObj(loadedModel.file.config),
    [loadedModel.file.config]
  );

  const savedActions = useMemo(() => {
    if (Array.isArray(modelCfg.actions) && modelCfg.actions.length > 0) {
      return modelCfg.actions.map(String);
    }
    return [...(gameConfig?.actions ?? ["stand", "jump", "duck"])];
  }, [modelCfg.actions, gameConfig]);

  const savedClasses = useMemo(() => {
    if (Array.isArray(modelCfg.classes) && modelCfg.classes.length > 0) {
      return modelCfg.classes.map(String);
    }
    return savedActions;
  }, [modelCfg.classes, savedActions]);

  const savedFeatureNames = useMemo(
    () => (Array.isArray(modelCfg.features) ? modelCfg.features.map(String) : []),
    [modelCfg.features]
  );

  const savedEncoder = useMemo(() => parseEncoder(modelCfg), [modelCfg]);
  const savedDqnEncoder = useMemo(() => parseDqnEncoder(modelCfg), [modelCfg]);

  const savedStates = useMemo(
    () => (modelCfg.states !== undefined && modelCfg.states !== null ? (modelCfg.states as DerivedSpecInput) : undefined),
    [modelCfg.states]
  );

  const modelFlavor = useMemo(() => {
    const raw = String(
      modelCfg.modelType ?? modelCfg.model ?? ""
    )
      .trim()
      .toLowerCase();
    if (raw === "q_learning" || raw === "q-learning" || raw === "qlearning") {
      return "q_learning" as const;
    }
    if (raw === "dqn" || raw === "deep_q_network" || raw === "deep-q-network") {
      return "dqn" as const;
    }
    return "imitation" as const;
  }, [modelCfg.modelType, modelCfg.model]);

  const savedFeatureSpecs = useMemo(() => {
    const raw = modelCfg.featureSpecs ?? modelCfg.feature_specs;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return raw as DerivedSpecMap;
    }
    return undefined;
  }, [modelCfg]);

  const savedGameSettings = useMemo(() => {
    const raw = asObj(modelCfg.gameSettings ?? modelCfg.gameConfig);
    const merged: Record<string, boolean | number | string> = {
      ...(gameConfig?.settings ?? {}),
    };
    for (const [k, v] of Object.entries(raw)) {
      if (k === "rendering") continue;
      if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") {
        merged[k === "night_mode" ? "nightMode" : k] = v;
      }
    }
    return merged;
  }, [modelCfg, gameConfig]);

  const { knownVars } = useMemo(
    () => extractAllowedVariables(challenge.variables),
    [challenge.variables]
  );

  // Mount imitation ONNX, DQN ONNX, or Q-Learning WASM policy runner
  useEffect(() => {
    let cancelled = false;
    setRunnerReady(false);
    setRunnerError(null);

    async function initRunner() {
      try {
        if (modelFlavor === "q_learning") {
          if (!loadedModel.artifactJson) {
            throw new Error("Q-Learning policy JSON is missing");
          }
          const qConfig = resolveModel("q-learning", "reinforcement");
          if (!qConfig) {
            throw new Error("Q-Learning WASM runtime is not configured");
          }
          const agent = await loadRLModelInstance(qConfig, {
            ...asObj(modelCfg.params),
            actions: savedActions,
          });
          if (!agent) {
            throw new Error("Failed to initialize Q-Learning WASM agent");
          }
          if (cancelled) {
            agent.destroy();
            return;
          }
          const loadErr = agent.loadPolicy(loadedModel.artifactJson);
          if (typeof loadErr === "string" && loadErr.length > 0) {
            agent.destroy();
            throw new Error(loadErr);
          }
          runnerRef.current = { kind: "q_learning", agent };
          setRunnerReady(true);
          return;
        }

        if (!loadedModel.artifactBytes) {
          throw new Error("Model ONNX artifact bytes are missing");
        }

        if (modelFlavor === "dqn") {
          if (!savedDqnEncoder) {
            throw new Error("DQN stateEncoder metadata is missing");
          }
          const runner = await Section6OnnxDqnRunner.create(
            loadedModel.artifactBytes,
            savedClasses,
            savedDqnEncoder
          );
          if (cancelled) {
            void runner.dispose();
            return;
          }
          runnerRef.current = { kind: "dqn", runner };
          setRunnerReady(true);
          return;
        }

        const runner = await Section6OnnxImitationRunner.create(
          loadedModel.artifactBytes,
          savedClasses,
          savedEncoder,
          savedFeatureNames
        );
        if (cancelled) {
          void runner.dispose();
          return;
        }
        runnerRef.current = { kind: "imitation", runner };
        setRunnerReady(true);
      } catch (err) {
        if (!cancelled) {
          setRunnerError(
            err instanceof Error ? err.message : "Failed to initialize model runtime"
          );
        }
      }
    }

    void initRunner();
    return () => {
      cancelled = true;
      const cur = runnerRef.current;
      runnerRef.current = null;
      if (!cur) return;
      if (cur.kind === "q_learning") cur.agent.destroy();
      else void cur.runner.dispose();
    };
  }, [
    modelFlavor,
    modelCfg.params,
    loadedModel.artifactBytes,
    loadedModel.artifactJson,
    savedActions,
    savedClasses,
    savedEncoder,
    savedDqnEncoder,
    savedFeatureNames,
  ]);

  // Configure game observations, features/states, and settings
  useEffect(() => {
    const inst = game.gameRef.current;
    if (!game.ready || !inst) return;

    const allowedList =
      knownVars.size > 0
        ? Array.from(knownVars)
        : gameConfig?.allowedObservations;
    if (allowedList) inst.setAllowedObservations(allowedList);
    if (savedFeatureSpecs && Object.keys(savedFeatureSpecs).length > 0) {
      inst.setFeatures(savedFeatureSpecs);
    }
    if (savedStates) {
      inst.setState(savedStates);
    }
    for (const [k, v] of Object.entries(savedGameSettings)) {
      if (k === "rendering" || k === "sound") continue;
      inst.settings[k] = v;
    }
    inst.settings.rendering = true;
    inst.settings.sound = soundEnabled && !fastMode;
  }, [
    game.ready,
    game.gameRef,
    knownVars,
    gameConfig,
    savedFeatureSpecs,
    savedStates,
    savedGameSettings,
    soundEnabled,
    fastMode,
  ]);

  const isReady = game.ready && runnerReady;
  const speed = Number(savedGameSettings.speed ?? 1) || 1;
  const tickMs = Number(asObj(modelCfg.rl).tickMs) || gameConfig?.rl?.tickMs || 50;

  // Auto-start gameplay once both game and ONNX runner are ready
  useEffect(() => {
    const inst = game.gameRef.current;
    if (!isReady || !inst || autoStartedRef.current) return;
    autoStartedRef.current = true;
    const st = inst.lifecycle.status();
    if (st === "waiting") inst.lifecycle.start();
    else if (st === "paused") inst.lifecycle.resume();
    else if (st === "game_over") inst.lifecycle.restart();
  }, [isReady, game.gameRef]);

  const { score } = useSection6Loop({
    gameRef: game.gameRef,
    runnerRef,
    actions: savedActions,
    speed,
    fastMode,
    tickMs,
    ready: isReady,
  });

  const handleTogglePlayPause = useCallback(() => {
    const inst = game.gameRef.current;
    if (!inst || !isReady) return;
    const st = inst.lifecycle.status();
    if (st === "playing") inst.lifecycle.pause();
    else if (st === "paused") inst.lifecycle.resume();
    else if (st === "game_over") inst.lifecycle.restart();
    else inst.lifecycle.start();
  }, [game.gameRef, isReady]);

  const isPlaying = game.status === "playing";
  const isGameOver = game.status === "game_over";

  return (
    <PaneCard className="h-full">
      {/* Section 6 Header: exact same bg & height as PaneTabs, options starting from the right */}
      <div className="shrink-0 h-11 flex items-center justify-between gap-3 px-4 bg-foreground text-background">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium truncate">
            Autoplay · {loadedModel.file.display_name}
          </span>
          <span className="text-xs font-mono text-background/75 tabular-nums shrink-0">
            score {score} · {fastMode ? "fast" : `${speed}x`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!isReady}
            onClick={handleTogglePlayPause}
            aria-label={isGameOver ? "Restart" : isPlaying ? "Pause" : "Play"}
            title={isGameOver ? "Restart gameplay" : isPlaying ? "Pause" : "Play"}
            className="size-8 rounded-md inline-flex items-center justify-center text-background/85 hover:text-background hover:bg-background/10 transition-colors cursor-pointer disabled:opacity-40"
          >
            {isGameOver ? (
              <RotateCcw className="size-4" />
            ) : isPlaying ? (
              <Pause className="size-4" />
            ) : (
              <Play className="size-4 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setFastMode((v) => !v)}
            aria-pressed={fastMode}
            title={fastMode ? "Disable fast (flash) mode" : "Enable fast (flash) mode"}
            className={`size-8 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
              fastMode
                ? "bg-background/20 text-background"
                : "text-background/75 hover:text-background hover:bg-background/10"
            }`}
          >
            <Zap className={`size-4 ${fastMode ? "fill-current" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-pressed={soundEnabled}
            title={soundEnabled ? "Mute sound" : "Enable sound"}
            className="size-8 rounded-md inline-flex items-center justify-center text-background/75 hover:text-background hover:bg-background/10 transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="size-4" />
            ) : (
              <VolumeX className="size-4" />
            )}
          </button>

          <span aria-hidden="true" className="h-4 w-px bg-background/20 mx-0.5" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close autoplay"
            title="Close"
            className="size-8 rounded-md inline-flex items-center justify-center text-background/75 hover:text-background hover:bg-background/10 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {runnerError && (
        <div className="shrink-0 px-4 py-2 bg-destructive/10 border-b border-destructive/30 text-xs text-destructive">
          {runnerError}
        </div>
      )}

      {/* Game Surface */}
      <div className="relative flex-1 min-h-0 w-full bg-card overflow-hidden">
        {!isReady && !game.missing && !runnerError && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {game.missing ? (
          <div className="h-full flex items-center justify-center p-6 text-sm text-muted-foreground">
            Game runtime for &ldquo;{loadedModel.file.game || challenge.game || "t-rex"}&rdquo; is not available.
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="w-full h-full block select-none touch-none outline-none"
            style={{
              imageRendering: gameConfig?.canvas?.pixelated ? "pixelated" : "auto",
            }}
          />
        )}
      </div>
    </PaneCard>
  );
}

export default Section6;
