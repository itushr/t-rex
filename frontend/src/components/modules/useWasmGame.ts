import { useEffect, useRef, useState, type RefObject } from "react";
import { hasGameWasm, loadGameInstance } from "./gameLoader";
import type { GameLifecycleStatus, ModuleGameConfig, WasmGameInstance } from "./gameTypes";

export interface UseWasmGameResult {
  gameRef: RefObject<WasmGameInstance | null>;
  missing: boolean;
  ready: boolean;
  status: GameLifecycleStatus;
}

export function useWasmGame(
  config: ModuleGameConfig | undefined,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  externalSteppingRef?: RefObject<boolean>
): UseWasmGameResult {
  const gameRef = useRef<WasmGameInstance | null>(null);
  const [runtimeMissing, setRuntimeMissing] = useState(false);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<GameLifecycleStatus>("waiting");
  const staticMissing = !hasGameWasm(config);

  useEffect(() => {
    setRuntimeMissing(false);
    setReady(false);
    setStatus("waiting");
    if (!config || staticMissing) return;

    let cancelled = false;
    let rafId = 0;
    let lastStatus: GameLifecycleStatus = "waiting";
    let resizeObserver: ResizeObserver | null = null;
    let removeResize: (() => void) | null = null;

    const syncStatus = (next: GameLifecycleStatus) => {
      if (next !== lastStatus) {
        lastStatus = next;
        setStatus(next);
      }
    };

    async function mount() {
      const game = await loadGameInstance(config!);
      if (cancelled) return void game?.destroy();
      if (!game) return void setRuntimeMissing(true);

      if (config!.settings) {
        for (const [k, v] of Object.entries(config!.settings)) game.settings[k] = v;
      }

      gameRef.current = game;
      syncStatus(game.lifecycle.status());
      setReady(true);

      const canvas = canvasRef.current;
      if (canvas) {
        game.attachCanvas(canvas);
        const syncSize = () => {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) game.resize(rect.width, rect.height);
        };
        syncSize();
        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(syncSize);
          resizeObserver.observe(canvas);
        }
        window.addEventListener("resize", syncSize);
        removeResize = () => window.removeEventListener("resize", syncSize);
      }

      let lastTime = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(now - lastTime, 100);
        lastTime = now;
        if (!externalSteppingRef?.current) game.lifecycle.step(dt);
        syncStatus(game.lifecycle.status());
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    void mount();
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      removeResize?.();
      gameRef.current?.destroy();
      gameRef.current = null;
      if (config.canvas?.invertClass) document.body.classList.remove(config.canvas.invertClass);
    };
  }, [config, staticMissing, canvasRef, externalSteppingRef]);

  return { gameRef, missing: staticMissing || runtimeMissing, ready, status };
}
