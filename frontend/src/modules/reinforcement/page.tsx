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

const EMPTY_ACTIONS: readonly string[] = [];

export function ReinforcementPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const gameConfig = resolveGame(searchParams.get("game"));
  const modelId = searchParams.get("model")?.trim() || DEFAULTS.reinforcementModel;
  const modelConfig = resolveModel(modelId, "reinforcement");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const defaultActions = useMemo(() => gameConfig?.actions ?? EMPTY_ACTIONS, [gameConfig]);
  const game = useWasmGame(gameConfig, canvasRef);
  const model = useWasmRLModel(modelConfig, defaultActions);
  const isReady = game.ready && model.ready;

  const [repeat, setRepeat] = useState(true);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const { config, applyConfig, soundEnabled, toggleSound, knownVars } = useReinforcementConfig({
    modelConfig, gameConfig, gameRef: game.gameRef, agentRef: model.agentRef,
    gameReady: game.ready, modelReady: model.ready, setSearchParams,
  });

  const { tries, restartEpisode } = useReinforcementLoop({
    gameRef: game.gameRef, agentRef: model.agentRef, gameConfig, actions: config.actions, repeat, ready: isReady,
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

  const handleToggleRepeat = useCallback(() => setRepeat((prev) => !prev), []);
  const handleToggleConfig = useCallback(() => setIsConfigOpen((prev) => !prev), []);

  const handleSaveModel = useCallback(async () => {
    if (!gameConfig || !modelConfig || !game.gameRef.current || !model.agentRef.current || isSaving) return;
    game.gameRef.current.lifecycle.pause();
    setIsSaving(true);
    try {
      await saveReinforcementModel({
        gameConfig, modelConfig, game: game.gameRef.current, agent: model.agentRef.current,
        actions: config.actions, tries,
      });
      useDashboardStore.getState().invalidate();
      navigate("/dashboard");
    } catch (err) {
      alert(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSaving(false);
    }
  }, [gameConfig, modelConfig, game.gameRef, model.agentRef, config.actions, tries, isSaving, navigate]);

  if (!gameConfig || !modelConfig || game.missing || model.missing) return <NotFound />;

  return (
    <>
      <GameCanvas canvasRef={canvasRef} config={gameConfig.canvas} />
      <ReinforcementActionPanel
        status={game.status} tries={tries} repeat={repeat} soundEnabled={soundEnabled}
        isLoading={!isReady} isSaving={isSaving} onTogglePlayPause={handleTogglePlayPause}
        onToggleRepeat={handleToggleRepeat} onToggleSound={toggleSound}
        onToggleConfig={handleToggleConfig} onSaveModel={handleSaveModel}
      />
      <ReinforcementConfigModal
        isOpen={isConfigOpen} onClose={() => setIsConfigOpen(false)} config={config}
        onApply={applyConfig} modelConfig={modelConfig} gameConfig={gameConfig} knownVars={knownVars}
      />
    </>
  );
}

export default ReinforcementPage;
