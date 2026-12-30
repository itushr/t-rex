import { useEffect, useRef, useState } from "react";
import { Pause, Play, Zap } from "lucide-react";

type PreviewMode = "imitation" | "reinforcement";

interface Obstacle {
  x: number;
  type: "small" | "large" | "bird";
}

interface LiveTelemetry {
  score: number;
  speed: number;
  dist: number;
  tti: number;
  action: "STAND" | "JUMP" | "DUCK";
}

export function HeroDinoPreview() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<PreviewMode>("imitation");
  const [paused, setPaused] = useState(false);
  const [fast, setFast] = useState(false);
  const [telemetry, setTelemetry] = useState<LiveTelemetry>({
    score: 0,
    speed: 7.5,
    dist: 420,
    tti: 56,
    action: "STAND",
  });

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const fastRef = useRef(fast);
  fastRef.current = fast;

  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.src = "/games/t-rex/default_100_percent/100-offline-sprite.png";

    const updateSize = () => {
      const parent = cvs.parentElement;
      const w = parent ? parent.clientWidth : 640;
      cvs.width = Math.max(320, w);
      cvs.height = 176;
    };
    updateSize();
    window.addEventListener("resize", updateSize);

    const S = 1.15;
    const GY = 148;
    const DX = 36;
    let animId = 0;
    let tick = 0;
    let score = 0;
    let groundX = 0;
    let dinoY = 0;
    let dinoVy = 0;
    let isJumping = false;
    let isDucking = false;
    let duckTimer = 0;
    let lastHudSync = 0;

    const obstacles: Obstacle[] = [
      { x: 460, type: "small" },
      { x: 880, type: "large" },
      { x: 1320, type: "bird" },
    ];

    const stepSimulation = () => {
      const speed = fastRef.current ? 11.2 : 7.4;
      tick++;
      score += fastRef.current ? 0.25 : 0.16;

      if (isJumping) {
        dinoY += dinoVy;
        dinoVy += 0.76;
        if (dinoY >= 0) {
          dinoY = 0;
          dinoVy = 0;
          isJumping = false;
        }
      }
      if (isDucking && --duckTimer <= 0) {
        isDucking = false;
      }

      groundX = (groundX - speed) % 600;
      for (const obs of obstacles) obs.x -= speed;

      let maxX = Math.max(...obstacles.map((o) => o.x));
      for (const obs of obstacles) {
        if (obs.x < -80) {
          obs.x = Math.max(maxX + 340 + Math.random() * 200, cvs.width + 60);
          const r = Math.random();
          obs.type = r < 0.44 ? "small" : r < 0.76 ? "large" : "bird";
          maxX = obs.x;
        }
      }

      const nextObs = obstacles
        .filter((o) => o.x > DX - 24)
        .sort((a, b) => a.x - b.x)[0];

      const triggerDist = fastRef.current ? 170 : 138;
      if (nextObs) {
        const dist = nextObs.x - DX;
        if (dist > 14 && dist < triggerDist) {
          if (nextObs.type === "bird" && !isJumping && !isDucking) {
            isDucking = true;
            duckTimer = fastRef.current ? 26 : 34;
          } else if (nextObs.type !== "bird" && !isJumping) {
            isJumping = true;
            dinoVy = nextObs.type === "large" ? -11.6 : -10.3;
          }
        }
      }

      return { speed, nextObs };
    };

    const loop = (now: number) => {
      let currentSpeed = fastRef.current ? 11.2 : 7.4;
      let nextObs: Obstacle | undefined = obstacles
        .filter((o) => o.x > DX - 24)
        .sort((a, b) => a.x - b.x)[0];

      if (!pausedRef.current) {
        const res = stepSimulation();
        currentSpeed = res.speed;
        nextObs = res.nextObs;
      }

      ctx.clearRect(0, 0, cvs.width, cvs.height);

      if (img.complete && img.naturalWidth > 0) {
        for (let x = groundX; x < cvs.width + 600; x += 600) {
          ctx.drawImage(img, 2, 54, 600, 12, x, GY - 4, 600, 12);
        }

        if (isJumping) {
          ctx.drawImage(img, 848, 2, 44, 47, DX, GY - 47 * S + dinoY, 44 * S, 47 * S);
        } else if (isDucking) {
          ctx.drawImage(
            img,
            tick % 14 < 7 ? 1112 : 1171,
            19,
            59,
            30,
            DX,
            GY - 30 * S,
            59 * S,
            30 * S
          );
        } else {
          ctx.drawImage(
            img,
            tick % 12 < 6 ? 936 : 980,
            2,
            44,
            47,
            DX,
            GY - 47 * S,
            44 * S,
            47 * S
          );
        }

        for (const obs of obstacles) {
          if (obs.x > -80 && obs.x < cvs.width + 80) {
            if (obs.type === "small") {
              ctx.drawImage(img, 228, 2, 17, 35, obs.x, GY - 35 * S, 17 * S, 35 * S);
            } else if (obs.type === "large") {
              ctx.drawImage(img, 332, 2, 25, 50, obs.x, GY - 50 * S, 25 * S, 50 * S);
            } else {
              ctx.drawImage(
                img,
                tick % 16 < 8 ? 134 : 180,
                2,
                46,
                40,
                obs.x,
                GY - 80 * S,
                46 * S,
                40 * S
              );
            }
          }
        }
      }

      if (now - lastHudSync > 90) {
        lastHudSync = now;
        const dist = nextObs ? Math.max(0, Math.round(nextObs.x - DX)) : -1;
        const tti = dist >= 0 && currentSpeed > 0 ? Number((dist / (currentSpeed * 10)).toFixed(2)) : -1;
        const action: LiveTelemetry["action"] = isJumping
          ? "JUMP"
          : isDucking
            ? "DUCK"
            : "STAND";
        setTelemetry({
          score: Math.floor(score),
          speed: Number(currentSpeed.toFixed(1)),
          dist,
          tti,
          action,
        });
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  return (
    <div className="w-full rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Window Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border bg-muted/40">
        <div className="inline-flex items-center gap-1 rounded-lg bg-background border border-border p-1">
          <button
            type="button"
            onClick={() => setMode("imitation")}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === "imitation"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Imitation · ONNX
          </button>
          <button
            type="button"
            onClick={() => setMode("reinforcement")}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === "reinforcement"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Reinforcement · WASM
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFast((v) => !v)}
            aria-pressed={fast}
            title="Toggle fast speed"
            className={`h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
              fast
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            <Zap className="size-3.5" />
            <span>{fast ? "1.5x" : "1x"}</span>
          </button>

          <button
            type="button"
            onClick={() => setPaused((v) => !v)}
            aria-label={paused ? "Resume preview" : "Pause preview"}
            className="size-7 rounded-md border border-border bg-background text-muted-foreground hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {paused ? <Play className="size-3.5 fill-current" /> : <Pause className="size-3.5" />}
          </button>
        </div>
      </div>

      {/* Live Dino Canvas */}
      <div className="relative w-full bg-card">
        <div className="absolute top-3 right-4 z-10 flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <span>SCORE</span>
          <span className="font-semibold text-foreground tabular-nums">
            {String(telemetry.score).padStart(5, "0")}
          </span>
        </div>
        <canvas ref={canvasRef} height={176} className="w-full block" />
      </div>

      {/* Live Observation & Pipeline Strip */}
      <div className="border-t border-border bg-muted/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-xs">
          <span className="text-muted-foreground">
            dist <span className="text-foreground font-medium tabular-nums">{telemetry.dist}</span>
          </span>
          <span className="text-muted-foreground">
            tti <span className="text-foreground font-medium tabular-nums">{telemetry.tti}</span>
          </span>
          <span className="text-muted-foreground">
            speed <span className="text-foreground font-medium tabular-nums">{telemetry.speed}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="text-muted-foreground">action</span>
            <span className="px-2 py-0.5 rounded bg-background border border-border font-semibold text-foreground">
              {telemetry.action}
            </span>
          </span>
        </div>

        <code className="font-mono text-[11px] text-muted-foreground truncate">
          {mode === "imitation"
            ? "tti = max(0, obstacle1_x - dino_x) / speed"
            : "reward: obstacle_cleared (+1.0) · game_over (-10.0)"}
        </code>
      </div>
    </div>
  );
}
