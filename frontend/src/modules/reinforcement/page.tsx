import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { GameCanvas } from "../../components/modules/GameCanvas";
import { resolveGame } from "../../components/modules/gameLoader";
import { resolveModel } from "../../components/modules/modelLoader";
import { useWasmGame } from "../../components/modules/useWasmGame";
import { useWasmRLModel } from "../../components/modules/useWasmModel";
import { DEFAULTS } from "../../consts/defaults";
import { NotFound } from "../../pages/NotFound";
import { useDashboardStore } from "../../stores/dashboardStore";
import { ReinforcementActionPanel } from "./ActionPanel";
import { ReinforcementConfigModal } from "./ConfigModal";
import { saveReinforcementModel } from "./saveReinforcementModel";
import { useReinforcementConfig } from "./useReinforcementConfig";
import { useReinforcementLoop } from "./useReinforcementLoop";
import { ReinforcementVisualizerModal } from "./VisualizerModal";

const EMPTY_ACTIONS: readonly string[] = [];

export function ReinforcementPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const gameConfig = resolveGame(searchParams.get("game"));
  const modelId = searchParams.get("model")?.trim() || DEFAULTS.reinforcementModel;
  const modelConfig = resolveModel(modelId, "reinforcement");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const speedUpRef = useRef(false);
  const defaultActions = useMemo(() => gameConfig?.actions ?? EMPTY_ACTIONS, [gameConfig]);
  const game = useWasmGame(gameConfig, canvasRef, speedUpRef);
  const model = useWasmRLModel(modelConfig, defaultActions);
  const isReady = game.ready && model.ready;

  const [repeat, setRepeat] = useState(true);
  const [pausePerPrediction, setPausePerPrediction] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isVisualizerOpen, setIsVisualizerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const { config, applyConfig, soundEnabled, toggleSound, knownVars } = useReinforcementConfig({
    modelConfig, gameConfig, gameRef: game.gameRef, agentRef: model.agentRef,
    gameReady: game.ready, modelReady: model.ready, setSearchParams,
  });
  speedUpRef.current = config.speedUp;

  const { tries, scoreHistory, lastPredictionRef, restartEpisode } = useReinforcementLoop({
    gameRef: game.gameRef, agentRef: model.agentRef, gameConfig, actions: config.actions,
    repeat, speedUp: config.speedUp, pausePerPrediction, ready: isReady,
  });

  const handleTogglePlayPause = useCallback(() => {
    const inst = game.gameRef.current;
    if (!inst || !isReady || isSaving) return;
    const status = inst.lifecycle.status();
    if (status === "playing") inst.lifecycle.pause();
    else if (status === "paused") inst.lifecycle.resume();
    else if (status === "game_over") restartEpisode();
    else { inst.resetReward(); inst.lifecycle.start(); }
  }, [game.gameRef, isReady, isSaving, restartEpisode]);

  const handleSaveModel = useCallback(async () => {
    const g = game.gameRef.current, a = model.agentRef.current;
    if (!gameConfig || !modelConfig || !g || !a || isSaving) return;
    g.lifecycle.pause();
    setIsSaving(true);
    try {
      await saveReinforcementModel({ gameConfig, modelConfig, game: g, agent: a, actions: config.actions, tries });
      useDashboardStore.getState().invalidate();
      navigate("/dashboard");
    } catch (err) {
      alert(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally { setIsSaving(false); }
  }, [gameConfig, modelConfig, game.gameRef, model.agentRef, config.actions, tries, isSaving, navigate]);

  if (!gameConfig || !modelConfig || game.missing || model.missing) return <NotFound />;

  return (
    <>
      <GameCanvas canvasRef={canvasRef} config={gameConfig.canvas} />
      <ReinforcementActionPanel
        status={game.status} tries={tries} repeat={repeat} soundEnabled={soundEnabled}
        isLoading={!isReady} isSaving={isSaving} onTogglePlayPause={handleTogglePlayPause}
        onToggleRepeat={() => setRepeat((v) => !v)} onToggleSound={toggleSound}
        onToggleConfig={() => setIsConfigOpen((v) => !v)}
        onToggleVisualizer={() => setIsVisualizerOpen((v) => !v)} onSaveModel={handleSaveModel}
      />
      <ReinforcementConfigModal
        isOpen={isConfigOpen} onClose={() => setIsConfigOpen(false)} config={config}
        onApply={applyConfig} modelConfig={modelConfig} gameConfig={gameConfig} knownVars={knownVars}
      />
      <ReinforcementVisualizerModal
        isOpen={isVisualizerOpen} onClose={() => setIsVisualizerOpen(false)} gameRef={game.gameRef} agentRef={model.agentRef}
        modelConfig={modelConfig} actions={config.actions} scoreHistory={scoreHistory} lastPredictionRef={lastPredictionRef}
        pausePerPrediction={pausePerPrediction} onTogglePausePerPrediction={setPausePerPrediction}
      />
    </>
  );
}

export default ReinforcementPage;
