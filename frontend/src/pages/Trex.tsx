import { useEffect, useRef, useState } from "react";

interface TrexWasmGame {
  id: string;
  observations: Record<string, number | boolean | string>;
  settings: {
    rendering: boolean;
    sound: boolean;
    speed: number;
    cactus: boolean;
    bird: boolean;
    nightMode: boolean;
  };
  controls: {
    jump: () => void;
    releaseJump: () => void;
    duck: (active?: boolean) => void;
    stand: () => void;
    action: (name: string, active?: boolean) => void;
    validActions: () => string[];
  };
  lifecycle: {
    start: () => void;
    pause: () => void;
    resume: () => void;
    restart: () => void;
    step: (dtMs: number) => void;
    status: () => "waiting" | "playing" | "paused" | "game_over";
  };
  onEvent: (name: string, cb: (payload: Record<string, unknown>) => void) => () => void;
  attachCanvas: (canvas: HTMLCanvasElement) => void;
  resize: (width: number, height: number) => void;
  render: () => void;
  destroy: () => void;
}

export function Trex() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<TrexWasmGame | null>(null);
  const [status, setStatus] = useState<string>("loading");
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [speed, setSpeed] = useState(1.0);
  const [sound, setSound] = useState(true);
  const [rendering, setRendering] = useState(true);
  const [cactus, setCactus] = useState(true);
  const [bird, setBird] = useState(true);
  const [nightMode, setNightMode] = useState(true);
  const [lastEvent, setLastEvent] = useState<string>("none");

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let unsubAll: (() => void) | null = null;
    let ro: ResizeObserver | null = null;

    async function boot() {
      try {
        const wasmUrl = "/wasm/t-rex/t-rex.js";
        const mod = await import(/* @vite-ignore */ wasmUrl);
        await mod.default("/wasm/t-rex/t-rex_bg.wasm");
        if (cancelled) return;

        const game: TrexWasmGame = mod.createTrexGame();
        gameRef.current = game;
        setStatus(game.lifecycle.status());

        unsubAll = game.onEvent("*", (ev) => {
          setLastEvent(`${String(ev.name)} (${String(ev.value ?? "")})`);
          setStatus(game.lifecycle.status());
        });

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
          ro = new ResizeObserver(syncSize);
          ro.observe(canvas);
        }

        let lastTime = performance.now();
        let hudTick = 0;
        const frame = (now: number) => {
          if (cancelled) return;
          const dt = Math.min(now - lastTime, 100);
          lastTime = now;
          game.lifecycle.step(dt);
          hudTick++;
          if (hudTick % 4 === 0) {
            const obs = game.observations;
            setScore(Number(obs.score || 0));
            setHighScore(Number(obs.high_score || 0));
            setStatus(game.lifecycle.status());
          }
          rafId = requestAnimationFrame(frame);
        };
        rafId = requestAnimationFrame(frame);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load T-Rex WASM");
        }
      }
    }

    void boot();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      unsubAll?.();
      gameRef.current?.destroy();
      gameRef.current = null;
      document.body.classList.remove("inverted");
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        if (e.repeat) return;
        const st = game.lifecycle.status();
        if (st === "game_over") {
          game.lifecycle.restart();
        } else if (st === "paused") {
          game.lifecycle.resume();
        } else {
          game.controls.jump();
        }
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        if (!e.repeat) game.controls.duck(true);
      } else if (e.code === "Enter" && game.lifecycle.status() === "game_over") {
        e.preventDefault();
        game.lifecycle.restart();
      } else if (e.code === "KeyP" && !e.repeat) {
        const st = game.lifecycle.status();
        if (st === "playing") game.lifecycle.pause();
        else if (st === "paused") game.lifecycle.resume();
      } else if (e.code === "KeyR" && !e.repeat) {
        game.lifecycle.restart();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      if (e.code === "Space" || e.code === "ArrowUp") {
        game.controls.releaseJump();
      } else if (e.code === "ArrowDown") {
        game.controls.duck(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const updateSetting = <K extends keyof TrexWasmGame["settings"]>(
    key: K,
    val: TrexWasmGame["settings"][K],
    setter: (v: TrexWasmGame["settings"][K]) => void
  ) => {
    setter(val);
    if (gameRef.current) {
      gameRef.current.settings[key] = val;
      if (key === "rendering" && val) gameRef.current.render();
    }
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col items-center justify-center p-4 select-none">
      <style>{`.inverted { filter: invert(100%); background-color: #000; }`}</style>

      <div className="w-full max-w-4xl flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Chrome Dino T-Rex (Rust WASM)</h1>
            <p className="text-xs text-muted-foreground">
              Space / Up: Jump &bull; Down: Duck / Fast Drop &bull; P: Pause &bull; R: Restart
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            <span>STATUS: <strong>{status.toUpperCase()}</strong></span>
            <span>SCORE: <strong>{String(score).padStart(5, "0")}</strong></span>
            <span>HI: <strong>{String(highScore).padStart(5, "0")}</strong></span>
          </div>
        </div>

        {error ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        ) : (
          <div className="w-full rounded-xl border border-border bg-[#f7f7f7] p-4 shadow-sm">
            <canvas
              ref={canvasRef}
              onPointerDown={() => {
                const g = gameRef.current;
                if (!g) return;
                if (g.lifecycle.status() === "game_over") g.lifecycle.restart();
                else g.controls.jump();
              }}
              onPointerUp={() => gameRef.current?.controls.releaseJump()}
              className="w-full aspect-[4/1] block cursor-pointer"
              style={{ imageRendering: "pixelated" }}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => gameRef.current?.lifecycle.start()}
              className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground font-medium cursor-pointer"
            >
              Start
            </button>
            <button
              type="button"
              onClick={() => {
                const g = gameRef.current;
                if (!g) return;
                if (g.lifecycle.status() === "paused") g.lifecycle.resume();
                else g.lifecycle.pause();
              }}
              className="px-3 py-1.5 rounded-md border border-border bg-secondary text-secondary-foreground font-medium cursor-pointer"
            >
              {status === "paused" ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              onClick={() => gameRef.current?.lifecycle.restart()}
              className="px-3 py-1.5 rounded-md border border-border bg-secondary text-secondary-foreground font-medium cursor-pointer"
            >
              Restart
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={rendering}
                onChange={(e) => updateSetting("rendering", e.target.checked, setRendering)}
              />
              Render
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sound}
                onChange={(e) => updateSetting("sound", e.target.checked, setSound)}
              />
              Sound
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={cactus}
                onChange={(e) => updateSetting("cactus", e.target.checked, setCactus)}
              />
              Cactus
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={bird}
                onChange={(e) => updateSetting("bird", e.target.checked, setBird)}
              />
              Bird
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={nightMode}
                onChange={(e) => updateSetting("nightMode", e.target.checked, setNightMode)}
              />
              Night
            </label>
            <label className="flex items-center gap-1.5">
              <span>Speed {speed.toFixed(1)}x</span>
              <input
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                value={speed}
                onChange={(e) => updateSetting("speed", Number(e.target.value), setSpeed)}
                className="w-20"
              />
            </label>
          </div>
        </div>

        <div className="text-xs font-mono text-muted-foreground flex justify-between px-1">
          <span>Last Event: {lastEvent}</span>
          <span>Unit System: SI (meters, m/s) &rarr; Viewport Canvas</span>
        </div>
      </div>
    </div>
  );
}

export default Trex;
