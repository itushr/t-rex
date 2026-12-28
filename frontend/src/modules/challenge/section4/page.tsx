import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Circle, Loader2, Pause, Play, RotateCcw, Save, X } from "lucide-react";
import { resolveGame } from "@/components/modules/gameLoader";
import { useWasmGame } from "@/components/modules/useWasmGame";
import { useActionPanelTimer } from "@/hooks/useActionPanelTimer";
import { draftsToFeatureSpec } from "../../immitation/featureTypes";
import { saveChallengeDataset } from "../challengeApi";
import { extractAllowedVariables } from "../challengeState";
import { PaneCard } from "../components/PaneCard";
import type {
  ChallengeData,
  ChallengeFileItem,
  ChallengeSolutionDraft,
} from "../types";
import { useSection4Controls } from "./useSection4Controls";
import { useSection4Recorder } from "./useSection4Recorder";

interface Section4Props {
  challenge: ChallengeData;
  draft: ChallengeSolutionDraft;
  onSaved: (file: ChallengeFileItem) => void;
  onClose: () => void;
}

export function Section4({
  challenge,
  draft,
  onSaved,
  onClose,
}: Section4Props) {
  const gameConfig = useMemo(
    () => resolveGame(challenge.game ?? "t-rex"),
    [challenge.game]
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const game = useWasmGame(gameConfig, canvasRef);

  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const timer = useActionPanelTimer(isRecording, isRecordingPaused);

  const { knownVars } = useMemo(
    () => extractAllowedVariables(challenge.variables),
    [challenge.variables]
  );

  const activeActions = useMemo(() => {
    const entries = Object.entries(draft.actions)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([k]) => k);
    return entries.length > 0 ? entries : [...(gameConfig?.actions ?? ["stand", "jump", "duck"])];
  }, [draft.actions, gameConfig]);

  const featureSpecs = useMemo(
    () => draftsToFeatureSpec(draft.features),
    [draft.features]
  );

  // Apply challenge allowed observations, derived features, and game_config from Section 2
  useEffect(() => {
    const inst = game.gameRef.current;
    if (!game.ready || !inst) return;

    const allowedList =
      knownVars.size > 0
        ? Array.from(knownVars)
        : gameConfig?.allowedObservations;
    if (allowedList) {
      inst.setAllowedObservations(allowedList);
    }
    if (Object.keys(featureSpecs).length > 0) {
      inst.setFeatures(featureSpecs);
    }
    for (const [k, v] of Object.entries(draft.gameConfig)) {
      if (k === "rendering") continue;
      if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") {
        inst.settings[k === "night_mode" ? "nightMode" : k] = v;
      }
    }
    inst.settings.rendering = true;
  }, [game.ready, game.gameRef, knownVars, gameConfig, featureSpecs, draft.gameConfig]);

  const { sampleCount, getSamples } = useSection4Recorder({
    gameRef: game.gameRef,
    gameReady: game.ready,
    isRecording,
    isRecordingPaused,
    actions: activeActions,
    allowedVars: knownVars.size > 0 ? knownVars : undefined,
  });

  useSection4Controls({
    gameRef: game.gameRef,
    canvasRef,
    keyboardBindings: gameConfig?.controls.keyboard,
    mouseBindings: gameConfig?.controls.mouse,
    disabled: isSaving,
  });

  const handleToggleRecord = useCallback(() => {
    if (!game.ready || isSaving) return;
    setSaveError(null);
    if (!isRecording) {
      setIsRecording(true);
      setIsRecordingPaused(false);
      const inst = game.gameRef.current;
      if (inst) {
        const s = inst.lifecycle.status();
        if (s === "waiting") inst.lifecycle.start();
        else if (s === "paused") inst.lifecycle.resume();
        else if (s === "game_over") inst.lifecycle.restart();
      }
      return;
    }
    setIsRecordingPaused((p) => !p);
  }, [game.gameRef, game.ready, isRecording, isSaving]);

  const handleTogglePlayPause = useCallback(() => {
    const inst = game.gameRef.current;
    if (!inst || !game.ready || isSaving) return;
    const status = inst.lifecycle.status();
    if (status === "playing") inst.lifecycle.pause();
    else if (status === "paused") inst.lifecycle.resume();
    else if (status === "game_over") inst.lifecycle.restart();
    else inst.lifecycle.start();
  }, [game.gameRef, game.ready, isSaving]);

  const handleSave = useCallback(async () => {
    if (isSaving) return;
    const samples = [...getSamples()];
    if (samples.length === 0) {
      setSaveError("Record some gameplay frames first before saving.");
      return;
    }

    const inst = game.gameRef.current;
    if (inst && inst.lifecycle.status() === "playing") {
      inst.lifecycle.pause();
    }
    setIsRecordingPaused(true);
    setIsSaving(true);
    setSaveError(null);

    try {
      const saved = await saveChallengeDataset(challenge._id, {
        features: Object.keys(featureSpecs),
        feature_specs: featureSpecs,
        actions: activeActions,
        game_settings: draft.gameConfig,
        samples,
      });
      onSaved(saved);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save dataset");
    } finally {
      setIsSaving(false);
    }
  }, [
    isSaving,
    getSamples,
    game.gameRef,
    challenge._id,
    featureSpecs,
    activeActions,
    draft.gameConfig,
    onSaved,
  ]);

  const isPlaying = game.status === "playing";
  const isGameOver = game.status === "game_over";
  const isActivelyRecording = isRecording && !isRecordingPaused;

  return (
    <PaneCard className="h-full">
      {/* Section 4 Header: exact same bg & height as PaneTabs, options starting from the right */}
      <div className="shrink-0 h-11 flex items-center justify-between gap-3 px-4 bg-foreground text-background">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium truncate">Record Gameplay</span>
          {(isRecording || sampleCount > 0) && (
            <span className="text-xs font-mono text-background/75 tabular-nums truncate">
              {timer.mins}:{timer.secs} · {sampleCount} samples
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!game.ready || isSaving}
            onClick={handleToggleRecord}
            title={
              !isRecording
                ? "Start recording"
                : isRecordingPaused
                  ? "Resume recording"
                  : "Pause recording"
            }
            className="h-8 px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-medium text-background/85 hover:text-background hover:bg-background/10 transition-colors cursor-pointer disabled:opacity-40"
          >
            <Circle
              className={`size-3.5 ${
                isActivelyRecording
                  ? "fill-destructive text-destructive animate-pulse"
                  : "text-background/80"
              }`}
            />
            <span>
              {!isRecording ? "Record" : isRecordingPaused ? "Resume" : "Pause Rec"}
            </span>
          </button>

          <span aria-hidden="true" className="h-4 w-px bg-background/20 mx-0.5" />

          <button
            type="button"
            disabled={!game.ready || isSaving}
            onClick={handleTogglePlayPause}
            aria-label={isGameOver ? "Restart" : isPlaying ? "Pause" : "Play"}
            title={isGameOver ? "Restart" : isPlaying ? "Pause" : "Play"}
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
            disabled={!game.ready || isSaving || sampleCount === 0}
            onClick={handleSave}
            title="Save recorded dataset"
            className="h-8 px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-medium text-background/85 hover:text-background hover:bg-background/10 transition-colors cursor-pointer disabled:opacity-40"
          >
            {isSaving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            <span>Save</span>
          </button>

          <span aria-hidden="true" className="h-4 w-px bg-background/20 mx-0.5" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close recorder"
            title="Close"
            className="size-8 rounded-md inline-flex items-center justify-center text-background/75 hover:text-background hover:bg-background/10 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {saveError && (
        <div className="shrink-0 px-4 py-2 bg-destructive/10 border-b border-destructive/30 text-xs text-destructive">
          {saveError}
        </div>
      )}

      {/* Game Surface */}
      <div className="relative flex-1 min-h-0 w-full bg-background overflow-hidden">
        {!game.ready && !game.missing && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {game.missing ? (
          <div className="h-full flex items-center justify-center p-6 text-sm text-muted-foreground">
            Game runtime for &ldquo;{challenge.game ?? "t-rex"}&rdquo; is not available.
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

        {game.ready && !isRecording && sampleCount === 0 && (
          <div className="pointer-events-none absolute bottom-4 inset-x-0 flex justify-center">
            <span className="px-3 py-1.5 rounded-md bg-card/90 border border-border text-xs text-muted-foreground">
              Click Record and use Space / Up to jump, Down to duck
            </span>
          </div>
        )}
      </div>
    </PaneCard>
  );
}

export default Section4;
