import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { GameCanvas } from "../../components/modules/GameCanvas";
import type {
  WasmImitationModelInstance,
  WasmRLAgentInstance,
} from "../../components/modules/modelTypes";
import { useWasmGame } from "../../components/modules/useWasmGame";
import { useWasmModel } from "../../components/modules/useWasmModel";
import { NotFound } from "../../pages/NotFound";
import { AutoplayActionPanel } from "./ActionPanel";
import { AutoplayConfigModal } from "./ConfigModal";
import { useAutoplayArtifact } from "./useAutoplayArtifact";
import { useAutoplayLoop } from "./useAutoplayLoop";

export function AutoplayPage() {
  const { id } = useParams();
  const artifact = useAutoplayArtifact(id);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const externalSteppingRef = useRef(true);

  const game = useWasmGame(artifact.gameConfig, canvasRef, externalSteppingRef);
  const model = useWasmModel(artifact.modelConfig, artifact.savedActions);
  const [artifactLoaded, setArtifactLoaded] = useState(false);
  const [gameSettings, setGameSettings] = useState<Record<string, boolean | number | string>>({});
  const [speedUp, setSpeedUp] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  useEffect(() => {
    setGameSettings(artifact.savedGameSettings);
    setSpeedUp(false);
  }, [artifact.savedGameSettings]);

  useEffect(() => {
    const inst = game.gameRef.current;
    if (!game.ready || !inst) return;
    if (artifact.savedFeatures) {
      const featErr = inst.setFeatures(artifact.savedFeatures);
      if (featErr) console.error("Failed to apply saved features:", featErr);
    }
    if (artifact.savedStates) {
      const stateErr = inst.setState(artifact.savedStates);
      if (stateErr) console.error("Failed to apply saved states:", stateErr);
    }
    for (const [k, v] of Object.entries(gameSettings)) {
      if (k !== "rendering") inst.settings[k] = v;
    }
    inst.settings.rendering = true;
  }, [game.ready, game.gameRef, artifact.savedFeatures, artifact.savedStates, gameSettings]);

  useEffect(() => {
    setArtifactLoaded(false);
    const inst = model.modelRef.current;
    if (!model.ready || !inst || !artifact.artifactJson) return;

    if (artifact.learningMode === "imitation") {
      const clf = inst as WasmImitationModelInstance;
      const err = clf.loadModel(artifact.artifactJson);
      if (err) {
        console.error("Failed to load imitation model:", err);
        return;
      }
      setArtifactLoaded(true);
      return;
    }

    const agent = inst as WasmRLAgentInstance;
    const err = agent.loadPolicy(artifact.artifactJson);
    if (err) console.error("Failed to load policy:", err);
    agent.updateConfig({ epsilonEnabled: false, epsilon: 0, actions: artifact.savedActions });
    setArtifactLoaded(true);
  }, [
    model.ready,
    model.modelRef,
    artifact.learningMode,
    artifact.artifactJson,
    artifact.savedActions,
  ]);

  const isReady = game.ready && model.ready && artifactLoaded;
  const speed = Number(gameSettings.speed ?? 1) || 1;
  const soundEnabled = Boolean(gameSettings.sound ?? true);

  useAutoplayLoop({
    gameRef: game.gameRef,
    modelRef: model.modelRef,
    learningMode: artifact.learningMode,
    actions: artifact.savedActions,
    speed,
    autoSpeed: speedUp,
    tickMs: artifact.tickMs,
    ready: isReady,
  });

  const handleTogglePlayPause = useCallback(() => {
    const inst = game.gameRef.current;
    if (!inst || !isReady) return;
    const s = inst.lifecycle.status();
    if (s === "playing") inst.lifecycle.pause();
    else if (s === "paused") inst.lifecycle.resume();
    else if (s === "game_over") inst.lifecycle.restart();
    else inst.lifecycle.start();
  }, [game.gameRef, isReady]);

  const handleApplySettings = useCallback((next: Record<string, boolean | number | string>) => {
    setGameSettings((prev) => {
      if (next.speed !== prev.speed) setSpeedUp(false);
      return next;
    });
  }, []);

  const handleToggleSound = useCallback(
    () => setGameSettings((p) => ({ ...p, sound: !Boolean(p.sound ?? true) })),
    []
  );

  if (artifact.loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (artifact.notFound || game.missing || model.missing) return <NotFound />;

  return (
    <>
      <GameCanvas canvasRef={canvasRef} config={artifact.gameConfig?.canvas} />
      <AutoplayActionPanel
        status={game.status}
        speed={speed}
        soundEnabled={soundEnabled}
        isLoading={!isReady}
        onTogglePlayPause={handleTogglePlayPause}
        onToggleSpeedUp={() => setSpeedUp((v) => !v)}
        onToggleConfig={() => setIsConfigOpen((v) => !v)}
        onToggleSound={handleToggleSound}
      />
      <AutoplayConfigModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        gameConfig={artifact.gameConfig}
        settings={gameSettings}
        savedDefaults={artifact.savedGameSettings}
        onApply={handleApplySettings}
      />
    </>
  );
}

export default AutoplayPage;
