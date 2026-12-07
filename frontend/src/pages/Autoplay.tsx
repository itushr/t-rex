import { useEffect, useRef, useState, useCallback, Suspense, useMemo } from "react";
import { DEFAULT_GAME_ID, getGameDefinition, normalizeGameId } from "../constants/games";
import { ActionPanel } from "../components/ActionPanel";
import { GameNotFound } from "../components/GameNotFound";
import { useAutoplayPlaybackRecorder } from "../game/useAutoplayPlaybackRecorder";
import type { GameStatus } from "../games/types";
import ActionPanel3 from "@/components/ActionPanel3";

export function Autoplay({ gameId = DEFAULT_GAME_ID, modelName, isPrivate = false }: {
  gameId?: string; modelName: string; isPrivate?: boolean;
}) {
  const normId = normalizeGameId(gameId), def = useMemo(() => getGameDefinition(normId), [normId]);
  const [gameStatus, setGameStatus] = useState<GameStatus>("paused");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [modelLoading, setModelLoading] = useState(true);
  const [gameLoading, setGameLoading] = useState(true);
  const unmuted = useRef(false), ctrlRef = useRef<any>(null), engRef = useRef<any>(null), autoRef = useRef<any>(null);

  if (!autoRef.current && def?.createAutoplay) autoRef.current = def.createAutoplay();
  const rec = useAutoplayPlaybackRecorder(gameStatus, autoRef.current, modelName, isPrivate);
  const isLoading = modelLoading || gameLoading;

  const toggleSound = useCallback(() => { unmuted.current = true; setSoundEnabled((p) => !p); }, []);
  const startAutoplay = useCallback(() => { autoRef.current?.start?.(() => engRef.current); }, []);
  const stopAutoplay = useCallback(() => { autoRef.current?.stop?.(); }, []);

  const handleStatusChange = useCallback((next: GameStatus) => {
    if (isLoading && next === "playing") { ctrlRef.current?.pause?.(); return; }
    setGameStatus(next);
    if (!unmuted.current && next === "playing") { unmuted.current = true; setSoundEnabled(true); }
    if (next === "playing") startAutoplay(); else stopAutoplay();
  }, [isLoading, startAutoplay, stopAutoplay]);

  const handlePlayToggle = useCallback(() => {
    if (isLoading) return;
    if (gameStatus === "crashed") ctrlRef.current?.restart?.();
    else if (gameStatus === "playing") ctrlRef.current?.pause?.();
    else {
      if (!unmuted.current) { unmuted.current = true; setSoundEnabled(true); }
      ctrlRef.current?.play?.();
    }
  }, [gameStatus, isLoading]);

  const handleRestart = useCallback(() => { if (!isLoading) ctrlRef.current?.restart?.(); }, [isLoading]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.code === "Space") {
        if (isLoading) { e.preventDefault(); return; }
        if (gameStatus === "crashed") { e.preventDefault(); handleRestart(); }
        else if (gameStatus === "paused") { e.preventDefault(); handlePlayToggle(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gameStatus, handleRestart, handlePlayToggle, isLoading]);

  useEffect(() => {
    let active = true;
    if (!modelName) { setModelLoading(false); return; }
    setModelLoading(true);
    Promise.resolve(autoRef.current?.init?.(modelName, isPrivate))
      .then(() => { if (active) setModelLoading(false); })
      .catch(() => { if (active) setModelLoading(false); });
    return () => { active = false; stopAutoplay(); };
  }, [modelName, isPrivate, stopAutoplay]);

  if (!def) return <GameNotFound />;
  const GameComponent = def.gameComponent;

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center relative overflow-hidden bg-background">
      <Suspense fallback={<div className="text-muted-foreground text-xs">Loading game...</div>}>
        {GameComponent && (
          <GameComponent
            interactive={false} soundEnabled={soundEnabled} onStatusChange={handleStatusChange}
            onReady={(c: any) => { ctrlRef.current = c; setGameLoading(false); }}
            onEngineInstance={(e: any) => { engRef.current = e; }} onRunnerInstance={(r: any) => { engRef.current = r; }}
          />
        )}
      </Suspense>
      {/* <ActionPanel
        mode="autoplay" soundEnabled={soundEnabled} onToggleSound={toggleSound}
        gameStatus={gameStatus} onTogglePlayPause={handlePlayToggle} onRestart={handleRestart}
        soundDisabled={!def.hasSound} isRecording={rec.isRecording} isRecordingPaused={rec.isRecordingPaused}
        onToggleRecord={rec.toggleRecord} showVisualize={true} onVisualize={rec.visualizePlayback}
        isLoading={isLoading}
      /> */}

      <ActionPanel3
        gameStatus={gameStatus}
        onTogglePlayPause={handlePlayToggle}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
        isRecording={rec.isRecording}
        isRecordingPaused={rec.isRecordingPaused}
        onToggleRecord={rec.toggleRecord}
        onVisualize={rec.visualizePlayback}
        isSaving={rec.isSaving}
        isLoading={isLoading}
      />
    </div>
  );
}

export default Autoplay;
