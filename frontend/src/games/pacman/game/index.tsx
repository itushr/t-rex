import { useEffect, useRef, useState } from "react";
import "./pacman.css";
import { startPacmanGame, stopPacmanGame } from "./pacmanCore";
import { pacmanSoundManager } from "../sounds";
import { createPacmanController, PacmanController } from "../controller";
import {
  drawPacmanOverlayPaths,
  usePacmanVisualizerStore,
} from "../visualizer/pacmanPathVisualizer";
import type { GameStatus } from "../../types";

export interface PacmanGameProps {
  interactive?: boolean;
  soundEnabled?: boolean;
  onStatusChange?: (status: GameStatus) => void;
  onReady?: (controller: PacmanController) => void;
  onEngineInstance?: (instance: any) => void;
}

export function PacmanGame({
  interactive = true,
  soundEnabled = false,
  onStatusChange,
  onReady,
  onEngineInstance,
}: PacmanGameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pathCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pathToggles = usePacmanVisualizerStore((s) => s.toggles);
  const resetPathToggles = usePacmanVisualizerStore((s) => s.reset);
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
      const s = Math.min(clientWidth / 570, clientHeight / 720);
      setScale(Math.max(0.3, Math.min(s, 1.2)));
    };

    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  useEffect(() => {
    pacmanSoundManager.setSoundEnabled(soundEnabledRef.current);

    (window as any).PACMAN_AUTO_START = interactiveRef.current && !onStatusChangeRef.current;
    (window as any).onPacmanStatusChange = (status: GameStatus) => {
      onStatusChangeRef.current?.(status);
    };

    startPacmanGame();

    const controller = createPacmanController();
    onReadyRef.current?.(controller);
    onEngineInstanceRef.current?.(controller);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!interactiveRef.current || e.defaultPrevented) return;
      const win = window as any;

      let direction: number | null = null;
      if (e.code === "ArrowRight" || e.code === "KeyD") direction = 1;
      else if (e.code === "ArrowDown" || e.code === "KeyS") direction = 2;
      else if (e.code === "ArrowLeft" || e.code === "KeyA") direction = 3;
      else if (e.code === "ArrowUp" || e.code === "KeyW") direction = 4;

      if (direction !== null) {
        e.preventDefault();
        if (typeof win.startPacmanDirectly === "function") {
          win.startPacmanDirectly(direction);
        } else if (typeof win.movePacman === "function") {
          win.movePacman(direction);
        }
      } else if (e.code === "KeyP") {
        e.preventDefault();
        if (win.PAUSE) {
          win.resumeGame?.();
        } else {
          win.pauseGame?.();
        }
      } else if (e.code === "Space") {
        e.preventDefault();
        if (win.GAMEOVER) {
          controller.restart();
        } else if (win.PAUSE) {
          controller.resume();
        } else if (typeof win.startPacmanDirectly === "function") {
          win.startPacmanDirectly();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      stopPacmanGame();
      resetPathToggles();
      (window as any).onPacmanStatusChange = null;
      (window as any).PACMAN_AUTO_START = true;
      (window as any).PACMAN_GAME_CONFIG = undefined;
      (window as any).applyPacmanGameConfig = undefined;
    };
  }, [resetPathToggles]);

  useEffect(() => {
    const canvas = pathCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const anyEnabled = Object.values(pathToggles).some(Boolean);
    if (!anyEnabled) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let rafId = 0;
    const renderLoop = () => {
      drawPacmanOverlayPaths(ctx, pathToggles);
      rafId = window.requestAnimationFrame(renderLoop);
    };
    renderLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [pathToggles]);

  return (
    <div
      ref={containerRef}
      className="pacman-root fixed inset-0 w-full h-full flex items-center justify-center bg-black overflow-hidden select-none pt-20"
    >
      <div
        id="panel"
        style={{
          transform: `scale(${scale})`,
          transformOrigin: "center center",
        }}
      >
        <h1>pac-man</h1>
        <canvas id="canvas-panel-title-pacman" width="38" height="32" />
        <div id="score">
          <h2>1UP</h2>
          <span>00</span>
        </div>
        <div id="highscore">
          <h2>High Score</h2>
          <span>00</span>
        </div>
        <div id="board">
          <canvas id="canvas-board" width="550" height="550" />
          <canvas id="canvas-paths" width="550" height="550" />
          <canvas id="canvas-bubbles" width="550" height="550" />
          <canvas id="canvas-fruits" width="550" height="550" />
          <canvas id="canvas-pacman" width="550" height="550" />
          <canvas id="canvas-ghost-blinky" width="550" height="550" />
          <canvas id="canvas-ghost-pinky" width="550" height="550" />
          <canvas id="canvas-ghost-inky" width="550" height="550" />
          <canvas id="canvas-ghost-clyde" width="550" height="550" />
          <canvas
            id="canvas-rl-paths"
            ref={pathCanvasRef}
            width="550"
            height="550"
            className="pointer-events-none"
            style={{ position: "absolute", top: 0, left: 0, width: 550, height: 550, zIndex: 20 }}
          />
        </div>
        <canvas id="canvas-lifes" width="120" height="30" />
        <canvas id="canvas-level-fruits" width="265" height="30" />
        <div id="message" />
      </div>
    </div>
  );
}

export default PacmanGame;
