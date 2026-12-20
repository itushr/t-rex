import { useEffect, useRef, type RefObject } from "react";
import { loadGameInstance } from "./gameLoader";
import type { PlayGameConfig, WasmGameInstance } from "./types";

export function usePlayGame(
  config: PlayGameConfig | undefined,
  canvasRef: RefObject<HTMLCanvasElement | null>
): RefObject<WasmGameInstance | null> {
  const gameRef = useRef<WasmGameInstance | null>(null);

  useEffect(() => {
    if (!config) return;

    let cancelled = false;
    let rafId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let removeResizeListener: (() => void) | null = null;

    async function mount() {
      try {
        const game = await loadGameInstance(config!);
        if (cancelled) {
          game.destroy();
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
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to initialize play game:", err);
        }
      }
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
  }, [config, canvasRef]);

  return gameRef;
}
