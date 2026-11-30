import { useEffect, useRef, useState } from "react";
import "./pacman.css";
import { PacmanEngine } from "./pacmanEngine";
import { pacmanSoundManager } from "../sounds";
import { createPacmanController, PacmanController } from "../controller";
import type { GameStatus } from "../../../game/useGameRunnerControls";

export interface PacmanGameProps {
  interactive?: boolean;
  soundEnabled?: boolean;
  onStatusChange?: (status: GameStatus) => void;
  onReady?: (controller: PacmanController) => void;
  onEngineInstance?: (engine: PacmanEngine) => void;
}

export function PacmanGame({
  interactive = true,
  soundEnabled = false,
  onStatusChange,
  onReady,
  onEngineInstance,
}: PacmanGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PacmanEngine | null>(null);

  const onReadyRef = useRef(onReady);
  const onEngineInstanceRef = useRef(onEngineInstance);
  const onStatusChangeRef = useRef(onStatusChange);
  const soundEnabledRef = useRef(soundEnabled);
  const interactiveRef = useRef(interactive);

  onReadyRef.current = onReady;
  onEngineInstanceRef.current = onEngineInstance;
  onStatusChangeRef.current = onStatusChange;
  soundEnabledRef.current = soundEnabled;
  interactiveRef.current = interactive;

  const [scale, setScale] = useState(1);

  useEffect(() => {
    pacmanSoundManager.setSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    const updateScale = () => {
      if (!containerRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      if (!clientWidth || !clientHeight) return;
      const s = Math.min(clientWidth / 550, clientHeight / 640);
      setScale(Math.max(0.2, Math.min(s, 1.2)));
    };

    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    pacmanSoundManager.setSoundEnabled(soundEnabledRef.current);

    const engine = new PacmanEngine(container);
    engineRef.current = engine;
    (window as any).pacmanEngine = engine;

    engine.onStatusChange = (status) => {
      onStatusChangeRef.current?.(status);
    };

    onReadyRef.current?.(createPacmanController(engine));
    onEngineInstanceRef.current?.(engine);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!interactiveRef.current) return;

      let direction: number | null = null;
      if (e.code === "ArrowRight" || e.code === "KeyD") direction = 1;
      else if (e.code === "ArrowDown" || e.code === "KeyS") direction = 2;
      else if (e.code === "ArrowLeft" || e.code === "KeyA") direction = 3;
      else if (e.code === "ArrowUp" || e.code === "KeyW") direction = 4;

      if (direction !== null) {
        e.preventDefault();
        if (engine.isGameOver) {
          engine.restart();
          engine.setDirection(direction);
        } else if (!engine.isStarted) {
          engine.start(direction);
        } else if (engine.isPaused) {
          engine.resume();
          engine.setDirection(direction);
        } else {
          engine.setDirection(direction);
        }
      } else if (e.code === "KeyP") {
        e.preventDefault();
        if (engine.isPaused) {
          engine.resume();
        } else if (engine.isStarted) {
          engine.pause();
        }
      } else if (e.code === "Space") {
        e.preventDefault();
        if (engine.isGameOver) {
          engine.restart();
        } else if (!engine.isStarted) {
          engine.start();
        } else if (engine.isPaused) {
          engine.resume();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      engine.destroy();
      (window as any).pacmanEngine = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="pacman-root relative w-full h-full flex items-center justify-center bg-black overflow-hidden select-none"
    >
      <div
        ref={panelRef}
        id="pacman-panel"
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "center center",
        }}
      >
        <div id="pacman-score">
          <h2>1UP</h2>
          <span>00</span>
        </div>
        <div id="pacman-highscore">
          <h2>HIGH SCORE</h2>
          <span>00</span>
        </div>
        <div id="pacman-board">
          <canvas id="canvas-board" width="550" height="550" />
          <canvas id="canvas-paths" width="550" height="550" />
          <canvas id="canvas-bubbles" width="550" height="550" />
          <canvas id="canvas-fruits" width="550" height="550" />
          <canvas id="canvas-pacman" width="550" height="550" />
          <canvas id="canvas-ghost-blinky" width="550" height="550" />
          <canvas id="canvas-ghost-pinky" width="550" height="550" />
          <canvas id="canvas-ghost-inky" width="550" height="550" />
          <canvas id="canvas-ghost-clyde" width="550" height="550" />
          <div id="pacman-message">READY!</div>
        </div>
        <canvas id="canvas-lifes" width="550" height="30" />
        <canvas id="canvas-level-fruits" width="550" height="30" />
      </div>
    </div>
  );
}

export default PacmanGame;
