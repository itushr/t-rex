import { useCallback, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { GameCanvas } from "../../components/modules/GameCanvas";
import { resolveGame } from "../../components/modules/gameLoader";
import { resolveModel } from "../../components/modules/modelLoader";
import { useWasmGame } from "../../components/modules/useWasmGame";
import { DEFAULTS } from "../../consts/defaults";
import { NotFound } from "../../pages/NotFound";
import { KeyboardController } from "../play/KeyboardController";
import { MouseController } from "../play/MouseController";
import { TouchController } from "../play/TouchController";
import { ImmitationActionPanel } from "./ActionPanel";
import { ImmitationConfigModal } from "./ConfigModal";
import { useImmitationConfig } from "./useImmitationConfig";

const EMPTY_BINDINGS = [] as const;

export function ImmitationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const gameConfig = resolveGame(searchParams.get("game"));
  const modelId = searchParams.get("model")?.trim() || DEFAULTS.imitationModel;
  const modelConfig = resolveModel(modelId, "supervised");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const game = useWasmGame(gameConfig, canvasRef);

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);

  const { config, applyConfig, knownVars } = useImmitationConfig({
    modelConfig,
    gameConfig,
    gameRef: game.gameRef,
    gameReady: game.ready,
    setSearchParams,
  });

  const handleTogglePlayPause = useCallback(() => {
    const inst = game.gameRef.current;
    if (!inst || !game.ready) return;
    const status = inst.lifecycle.status();
    if (status === "playing") inst.lifecycle.pause();
    else if (status === "paused") inst.lifecycle.resume();
    else if (status === "game_over") inst.lifecycle.restart();
    else inst.lifecycle.start();
  }, [game.gameRef, game.ready]);

  const handleToggleRecord = useCallback(() => {
    if (!game.ready) return;
    if (!isRecording) {
      setIsRecording(true);
      setIsRecordingPaused(false);
      const inst = game.gameRef.current;
      if (inst && inst.lifecycle.status() === "waiting") {
        inst.lifecycle.start();
      }
      return;
    }
    setIsRecordingPaused((prev) => !prev);
  }, [game.gameRef, game.ready, isRecording]);

  // Intentionally a no-op for now.
  const handleForward = useCallback(() => {}, []);

  if (!gameConfig || !modelConfig || game.missing) return <NotFound />;

  return (
    <>
      <GameCanvas canvasRef={canvasRef} config={gameConfig.canvas} />
      <KeyboardController
        gameRef={game.gameRef}
        bindings={isConfigOpen ? EMPTY_BINDINGS : gameConfig.controls.keyboard}
      />
      <MouseController
        gameRef={game.gameRef}
        surfaceRef={canvasRef}
        bindings={isConfigOpen ? EMPTY_BINDINGS : gameConfig.controls.mouse}
      />
      <TouchController
        gameRef={game.gameRef}
        surfaceRef={canvasRef}
        bindings={isConfigOpen ? EMPTY_BINDINGS : gameConfig.controls.touch}
      />
      <ImmitationActionPanel
        status={game.status}
        isLoading={!game.ready}
        isRecording={isRecording}
        isRecordingPaused={isRecordingPaused}
        onToggleRecord={handleToggleRecord}
        onTogglePlayPause={handleTogglePlayPause}
        onToggleConfig={() => setIsConfigOpen((v) => !v)}
        onForward={handleForward}
      />
      <ImmitationConfigModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        config={config}
        onApply={applyConfig}
        modelConfig={modelConfig}
        gameConfig={gameConfig}
        knownVars={knownVars}
      />
    </>
  );
}

export default ImmitationPage;
