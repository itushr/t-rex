import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { saveReinforcementModel } from "./saveReinforcementModel";
import { useReinforcementLoop } from "./useReinforcementLoop";

const EMPTY_ACTIONS: readonly string[] = [];

export function ReinforcementPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const gameConfig = resolveGame(searchParams.get("game"));
  const modelId = searchParams.get("model")?.trim() || DEFAULTS.reinforcementModel;
  const modelConfig = resolveModel(modelId, "reinforcement");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const actions = useMemo(() => gameConfig?.actions ?? EMPTY_ACTIONS, [gameConfig]);
  const game = useWasmGame(gameConfig, canvasRef);
  const model = useWasmRLModel(modelConfig, actions);
  const isReady = game.ready && model.ready;

  const [repeat, setRepeat] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(() => Boolean(gameConfig?.settings?.sound ?? true));
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => setSoundEnabled(Boolean(gameConfig?.settings?.sound ?? true)), [gameConfig]);
  useEffect(() => {
    if (game.gameRef.current) game.gameRef.current.settings.sound = soundEnabled;
  }, [game.ready, game.gameRef, soundEnabled]);

  const { tries, restartEpisode } = useReinforcementLoop({
    gameRef: game.gameRef, agentRef: model.agentRef, gameConfig, actions, repeat, ready: isReady,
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

  const handleToggleSound = useCallback(() => setSoundEnabled((prev) => !prev), []);
  const handleToggleRepeat = useCallback(() => setRepeat((prev) => !prev), []);

  const handleSaveModel = useCallback(async () => {
    if (!gameConfig || !modelConfig || !game.gameRef.current || !model.agentRef.current || isSaving) return;
    game.gameRef.current.lifecycle.pause();
    setIsSaving(true);
    try {
      await saveReinforcementModel({
        gameConfig, modelConfig, game: game.gameRef.current, agent: model.agentRef.current, actions, tries,
      });
      useDashboardStore.getState().invalidate();
      navigate("/dashboard");
    } catch (err) {
      alert(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSaving(false);
    }
  }, [gameConfig, modelConfig, game.gameRef, model.agentRef, actions, tries, isSaving, navigate]);

  if (!gameConfig || !modelConfig || game.missing || model.missing) return <NotFound />;

  return (
    <>
      <GameCanvas canvasRef={canvasRef} config={gameConfig.canvas} />
      <ReinforcementActionPanel
        status={game.status}
        tries={tries}
        repeat={repeat}
        soundEnabled={soundEnabled}
        isLoading={!isReady}
        isSaving={isSaving}
        onTogglePlayPause={handleTogglePlayPause}
        onToggleRepeat={handleToggleRepeat}
        onToggleSound={handleToggleSound}
        onSaveModel={handleSaveModel}
      />
    </>
  );
}

export default ReinforcementPage;
