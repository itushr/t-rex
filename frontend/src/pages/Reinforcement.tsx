import { useState, useRef, useCallback, useEffect, Suspense, useMemo } from "react";
import { DEFAULT_GAME_ID, getGameDefinition } from "../constants/games";
import { DEFAULT_RL_MODEL_ID, getModelDefinition, getModelVisualizerType } from "../constants/models";
import { VisualizerModal } from "../components/actionpanel/VisualizerModal";
import { ActionPanel } from "../components/ActionPanel";
import { GameNotFound } from "../components/GameNotFound";
import { useReinforcementSession } from "../game/useReinforcementSession";
import { useDashboardStore } from "../stores/dashboardStore";
import { useNavigate } from "react-router";
import type { GameStatus } from "../games/types";
import ActionPanel2 from "@/components/ActionPanel2";

export function Reinforcement({ gameId = DEFAULT_GAME_ID }: { gameId?: string }) {
  const navigate = useNavigate();
  const def = useMemo(() => getGameDefinition(gameId), [gameId]);
  const [gameStatus, setGameStatus] = useState<GameStatus>("paused");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isGameLoading, setIsGameLoading] = useState(true);
  const [isInspectOpen, setIsInspectOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState(DEFAULT_RL_MODEL_ID);
  const [isSaving, setIsSaving] = useState(false);
  const [isBgPlaying, setIsBgPlaying] = useState(false);
  const isBgEnabledRef = useRef(false);
  const ctrlRef = useRef<any>(null), engRef = useRef<any>(null);

  const toggleSound = useCallback(() => { setSoundEnabled((p) => !p); }, []);
  const handleStatusChange = useCallback((s: GameStatus) => {
    if ((isGameLoading || isSaving || isBgEnabledRef.current) && s === "playing") {
      ctrlRef.current?.pause?.();
      return;
    }
    setGameStatus(s);
  }, [isGameLoading, isSaving]);

  const handleRestart = useCallback(() => {
    if (!isGameLoading && !isSaving) ctrlRef.current?.restart?.();
  }, [isGameLoading, isSaving]);

  const stopBgPlaying = useCallback(() => setIsBgPlaying(false), []);
  const handlePauseForPrediction = useCallback(() => {
    if (isBgEnabledRef.current) {
      setIsBgPlaying(false);
    } else {
      ctrlRef.current?.pause?.();
      setGameStatus("paused");
    }
  }, []);
  const rl = useReinforcementSession(
    def?.id || gameId,
    selectedModel,
    engRef,
    gameStatus,
    handleRestart,
    isBgPlaying,
    stopBgPlaying,
    handlePauseForPrediction
  );
  const isBackground = Boolean(rl?.config?.background);
  isBgEnabledRef.current = isBackground;

  // Keep visible game paused when background training is turned on
  const prevBgRef = useRef(false);
  useEffect(() => {
    if (isBackground && !prevBgRef.current) {
      if (gameStatus === "playing") {
        ctrlRef.current?.pause?.();
        setIsBgPlaying(true);
      }
    } else if (!isBackground && prevBgRef.current) {
      setIsBgPlaying(false);
    }
    prevBgRef.current = isBackground;
  }, [isBackground, gameStatus]);

  const handlePlayToggle = useCallback(() => {
    if (isGameLoading || isSaving) return;
    if (isBackground) {
      ctrlRef.current?.pause?.();
      setIsBgPlaying((p) => !p);
      return;
    }
    if (gameStatus === "crashed") ctrlRef.current?.restart?.();
    else if (gameStatus === "playing") ctrlRef.current?.pause?.();
    else {
      ctrlRef.current?.play?.();
    }
  }, [gameStatus, isGameLoading, isSaving, isBackground]);

  const handleSaveModel = useCallback(async () => {
    if (!rl || isSaving) return;
    setIsBgPlaying(false);
    ctrlRef.current?.pause?.();
    setIsSaving(true);
    try {
      await rl.saveModel();
      useDashboardStore.getState().invalidate();
      navigate("/dashboard");
    } catch (err: any) {
      alert(`Save failed: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  }, [rl, isSaving, navigate]);

  const handleVisualize = useCallback(() => {
    if (getModelVisualizerType(selectedModel) === "modal") setIsInspectOpen((v) => !v);
    else navigate(`/visualize/model/${selectedModel}`);
  }, [selectedModel, navigate]);

  if (!def) return <GameNotFound />;
  const GameComponent = def.gameComponent;
  const modelDef = getModelDefinition(selectedModel);
  const canOpenVisualizerModal = Boolean(modelDef?.getVisualizerTabs || def.getVisualizerTabs);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center relative overflow-hidden bg-background">
      <Suspense fallback={<div className="text-muted-foreground text-xs">Loading game...</div>}>
        {GameComponent && (
          <GameComponent interactive={false} soundEnabled={soundEnabled}
            onReady={(c: any) => {
              ctrlRef.current = c;
              setIsGameLoading(false);
              if (rl?.config?.gameConfig) {
                def.applyGameConfig?.(rl.config.gameConfig, c);
              }
            }}
            onEngineInstance={(e: any) => { engRef.current = e; }}
            onRunnerInstance={(r: any) => { engRef.current = r; }} onStatusChange={handleStatusChange} />
        )}
      </Suspense>
      {/* <ActionPanel mode="reinforcement" soundEnabled={soundEnabled} onToggleSound={toggleSound}
        gameStatus={gameStatus} onTogglePlayPause={handlePlayToggle} onRestart={handleRestart}
        soundDisabled={!def.hasSound} tries={rl?.tries ?? 1} repeat={rl?.repeat ?? true}
        onToggleRepeat={() => rl?.setRepeat((p: boolean) => !p)} rlConfig={rl?.config}
        onSaveRLConfig={rl?.updateConfig} showVisualize={true} onVisualize={handleVisualize}
        selectedModel={selectedModel} onSelectModel={setSelectedModel} onForward={handleSaveModel}
        isForwardLoading={isSaving} isLoading={isGameLoading} /> */}
      <ActionPanel2
        gameStatus={isBackground ? (isBgPlaying ? "playing" : "paused") : gameStatus}
        onTogglePlayPause={handlePlayToggle}
        tries={rl?.tries ?? 1}
        repeat={rl?.repeat ?? true}
        onToggleRepeat={() => rl?.setRepeat((p: boolean) => !p)}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        rlConfig={rl?.config}
        onSaveRLConfig={rl?.updateConfig}
        gameId={def.id}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        onVisualize={handleVisualize}
        onSaveModel={handleSaveModel}
        isSaving={isSaving}
        isLoading={isGameLoading}
      />
      {isInspectOpen && canOpenVisualizerModal && rl && (
        <VisualizerModal
          isOpen={isInspectOpen}
          onClose={() => setIsInspectOpen(false)}
          modelId={selectedModel}
          gameId={def.id}
          inspectData={rl.getInspectData()}
          actions={rl.actions}
          stateHeader={rl.stateHeader}
        />
      )}
    </div>
  );
}

export default Reinforcement;
