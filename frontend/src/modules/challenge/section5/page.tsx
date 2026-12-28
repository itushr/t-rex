import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { resolveGame } from "@/components/modules/gameLoader";
import { useWasmGame } from "@/components/modules/useWasmGame";
import { useWasmRLModel } from "@/components/modules/useWasmModel";
import { draftsToRewardPolicy } from "../../reinforcement/rewardTypes";
import { draftsToOrderedStateSpec } from "../../reinforcement/stateTypes";
import { extractAllowedVariables, resolveChallengeModel } from "../challengeState";
import { PaneCard } from "../components/PaneCard";
import type { ChallengeData, ChallengeSolutionDraft } from "../types";
import { useSection5Loop } from "./useSection5Loop";

interface Section5Props {
  challenge: ChallengeData;
  draft: ChallengeSolutionDraft;
  onClose: () => void;
}

export function Section5({ challenge, draft, onClose }: Section5Props) {
  const gameConfig = useMemo(
    () => resolveGame(challenge.game ?? "t-rex"),
    [challenge.game]
  );
  const modelConfig = useMemo(
    () => resolveChallengeModel(draft.selectedModel || "q-learning"),
    [draft.selectedModel]
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [repeat, setRepeat] = useState(true);
  const [speedUp, setSpeedUp] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const speedUpRef = useRef(false);
  speedUpRef.current = speedUp;

  const activeActions = useMemo(() => {
    const entries = Object.entries(draft.actions)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([k]) => k);
    return entries.length > 0
      ? entries
      : [...(gameConfig?.actions ?? ["stand", "jump", "duck"])];
  }, [draft.actions, gameConfig]);

  const game = useWasmGame(gameConfig, canvasRef, speedUpRef);
  const model = useWasmRLModel(modelConfig, activeActions);
  const isReady = game.ready && model.ready;

  const { knownVars } = useMemo(
    () => extractAllowedVariables(challenge.variables),
    [challenge.variables]
  );

  // Sync Section 2 states, rewards, gameConfig, and RL parameters into WASM game & agent
  useEffect(() => {
    const inst = game.gameRef.current;
    if (!game.ready || !inst) return;

    const allowedList =
      knownVars.size > 0
        ? Array.from(knownVars)
        : gameConfig?.allowedObservations;
    if (allowedList) inst.setAllowedObservations(allowedList);

    const stateSpec = draftsToOrderedStateSpec(draft.states);
    if (stateSpec.length > 0) inst.setState(stateSpec);

    const rewardSpec = draftsToRewardPolicy(draft.rewards);
    if (rewardSpec.length > 0) inst.setRewards(rewardSpec);

    for (const [k, v] of Object.entries(draft.gameConfig)) {
      if (k === "rendering" || k === "sound") continue;
      if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") {
        inst.settings[k === "night_mode" ? "nightMode" : k] = v;
      }
    }
    inst.settings.rendering = true;
    inst.settings.sound = soundEnabled && !speedUp;
  }, [
    game.ready,
    game.gameRef,
    knownVars,
    gameConfig,
    draft.states,
    draft.rewards,
    draft.gameConfig,
    soundEnabled,
    speedUp,
  ]);

  useEffect(() => {
    const agent = model.agentRef.current;
    if (!model.ready || !agent) return;
    agent.updateConfig({
      ...draft.parameters,
      actions: activeActions,
    });
  }, [model.ready, model.agentRef, draft.parameters, activeActions]);

  const { episodes, bestScore, restartEpisode } = useSection5Loop({
    gameRef: game.gameRef,
    agentRef: model.agentRef,
    gameConfig,
    actions: activeActions,
    repeat,
    speedUp,
    ready: isReady,
  });

  const handleTogglePlayPause = useCallback(() => {
    const inst = game.gameRef.current;
    if (!inst || !isReady) return;
    const status = inst.lifecycle.status();
    if (status === "playing") inst.lifecycle.pause();
    else if (status === "paused") inst.lifecycle.resume();
    else if (status === "game_over") restartEpisode();
    else {
      inst.resetReward();
      inst.lifecycle.start();
    }
  }, [game.gameRef, isReady, restartEpisode]);

  const isPlaying = game.status === "playing";
  const isGameOver = game.status === "game_over";

  return (
    <PaneCard className="h-full">
      {/* Section 5 Header: exact same bg & height as PaneTabs, options starting from the right */}
      <div className="shrink-0 h-11 flex items-center justify-between gap-3 px-4 bg-foreground text-background">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-medium truncate">RL Training</span>
          <span className="text-xs font-mono text-background/75 tabular-nums truncate">
            ep {episodes} · best {bestScore}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!isReady}
            onClick={handleTogglePlayPause}
            aria-label={isGameOver ? "Restart" : isPlaying ? "Pause" : "Play"}
            title={isGameOver ? "Restart episode" : isPlaying ? "Pause" : "Start training"}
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
            onClick={() => setSpeedUp((v) => !v)}
            aria-pressed={speedUp}
            title={speedUp ? "Disable fast mode" : "Enable fast mode"}
            className={`size-8 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
              speedUp
                ? "bg-background/20 text-background"
                : "text-background/75 hover:text-background hover:bg-background/10"
            }`}
          >
            <Zap className={`size-4 ${speedUp ? "fill-current" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setRepeat((v) => !v)}
            aria-pressed={repeat}
            title={repeat ? "Disable auto-retry" : "Enable auto-retry"}
            className={`size-8 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer ${
              repeat
                ? "bg-background/20 text-background"
                : "text-background/75 hover:text-background hover:bg-background/10"
            }`}
          >
            <Repeat className="size-4" />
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
            aria-label="Close RL training"
            title="Close"
            className="size-8 rounded-md inline-flex items-center justify-center text-background/75 hover:text-background hover:bg-background/10 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Game Surface */}
      <div className="relative flex-1 min-h-0 w-full bg-background overflow-hidden">
        {!isReady && !game.missing && !model.missing && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {game.missing || model.missing ? (
          <div className="h-full flex items-center justify-center p-6 text-sm text-muted-foreground">
            RL runtime is not available for this challenge configuration.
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

export default Section5;
