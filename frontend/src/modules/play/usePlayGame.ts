import { useEffect, useRef, useState, type RefObject } from "react";
import { hasGameWasm, loadGameInstance } from "./gameLoader";
import type { PlayGameConfig, WasmGameInstance } from "./types";

export interface UsePlayGameResult {
  gameRef: RefObject<WasmGameInstance | null>;
  missing: boolean;
}

export function usePlayGame(
  config: PlayGameConfig | undefined,
  canvasRef: RefObject<HTMLCanvasElement | null>
): UsePlayGameResult {
  const gameRef = useRef<WasmGameInstance | null>(null);
  const [runtimeMissing, setRuntimeMissing] = useState(false);

  const staticMissing = !hasGameWasm(config);

  useEffect(() => {
    setRuntimeMissing(false);
    if (!config || staticMissing) return;

    let cancelled = false;
    let rafId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let removeResizeListener: (() => void) | null = null;

    async function mount() {
      const game = await loadGameInstance(config!);
      if (cancelled) {
        game?.destroy();
        return;
      }

      if (!game) {
        setRuntimeMissing(true);
        return;
      }

      if (config!.settings) {
        for (const [key, value] of Object.entries(config!.settings)) {
          game.settings[key] = value;
        }
      }

      gameRef.current = game;

      const canvas = canvasRef.current;
      if (canvas) {
        game.attachCanvas(canvas);
        const syncSize = () => {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            game.resize(rect.width, rect.height);
          }
        };
        syncSize();

        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(syncSize);
          resizeObserver.observe(canvas);
        }
        window.addEventListener("resize", syncSize);
        removeResizeListener = () => window.removeEventListener("resize", syncSize);
      }

      let lastTime = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(now - lastTime, 100);
        lastTime = now;
        game.lifecycle.step(dt);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    void mount();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      removeResizeListener?.();
      gameRef.current?.destroy();
      gameRef.current = null;
      if (config.canvas?.invertClass) {
        document.body.classList.remove(config.canvas.invertClass);
      }
    };
  }, [config, staticMissing, canvasRef]);

  return { gameRef, missing: staticMissing || runtimeMissing };
}
