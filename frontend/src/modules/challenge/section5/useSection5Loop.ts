import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ModuleGameConfig, WasmGameInstance } from "@/components/modules/gameTypes";
import type { WasmRLAgentInstance } from "@/components/modules/modelTypes";

const FRAME_MS = 1000 / 60;
const BATCH_BUDGET_MS = 12;

interface UseSection5LoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  gameConfig: ModuleGameConfig | undefined;
  actions: readonly string[];
  repeat: boolean;
  speedUp: boolean;
  ready: boolean;
}

function resolveValidActions(game: WasmGameInstance, allowed: readonly string[]): string[] {
  const raw = game.controls.validActions();
  const filtered = allowed.length > 0 ? raw.filter((a) => allowed.includes(a)) : raw;
  return filtered.length > 0 ? filtered : [...allowed];
}

function advanceSlice(game: WasmGameInstance, ms: number): void {
  const internalSpeed = Math.max(0.1, Number(game.settings.speed) || 1);
  let rem = ms / internalSpeed;
  while (rem > 1e-3 && game.lifecycle.status() === "playing") {
    const chunk = Math.min(100, rem);
    game.lifecycle.step(chunk);
    rem -= chunk;
  }
}

export function useSection5Loop({
  gameRef,
  agentRef,
  gameConfig,
  actions,
  repeat,
  speedUp,
  ready,
}: UseSection5LoopArgs) {
  const [episodes, setEpisodes] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const tickMs = gameConfig?.rl?.tickMs ?? 10;
  const restartDelayMs = gameConfig?.rl?.restartDelayMs ?? 300;

  const restartEpisode = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    g.resetReward();
    g.lifecycle.restart();
  }, [gameRef]);

  useEffect(() => {
    if (!ready) return;

    let cancelled = false;
    let rafId = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let handledGameOver = false;
    let lastState: string | null = null;
    let lastAction: string | null = null;

    const stepRlTick = (g: WasmGameInstance, a: WasmRLAgentInstance) => {
      const status = g.lifecycle.status();
      if (status === "playing") {
        handledGameOver = false;
        const stateKey = g.stateKey();
        const valid = resolveValidActions(g, actionsRef.current);
        const reward = g.consumeReward();
        if (lastState !== null && lastAction !== null) {
          a.recordStep({
            state: lastState,
            action: lastAction,
            reward,
            nextState: stateKey,
            nextValidActions: valid,
            done: false,
          });
        }
        const chosen = a.selectAction(stateKey, valid);
        if (chosen) {
          g.controls.action(chosen, true);
        }
        lastState = stateKey;
        lastAction = chosen;
        return;
      }

      if (status === "game_over" && !handledGameOver) {
        handledGameOver = true;
        const reward = g.consumeReward();
        if (lastState !== null && lastAction !== null) {
          a.recordStep({
            state: lastState,
            action: lastAction,
            reward,
            nextState: g.stateKey(),
            nextValidActions: [],
            done: true,
          });
        }
        a.endEpisode(reward);
        lastState = null;
        lastAction = null;

        const score = Number(g.observations.score ?? 0) || 0;
        setEpisodes((e) => e + 1);
        setBestScore((b) => (score > b ? Math.round(score) : b));

        if (repeatRef.current) {
          if (speedUp) {
            g.resetReward();
            g.lifecycle.restart();
            handledGameOver = false;
          } else {
            restartTimer = setTimeout(() => {
              if (!cancelled && g.lifecycle.status() === "game_over") {
                g.resetReward();
                g.lifecycle.restart();
                handledGameOver = false;
              }
            }, restartDelayMs);
          }
        }
      }
    };

    if (speedUp) {
      const runBatch = () => {
        if (cancelled) return;
        const g = gameRef.current;
        const a = agentRef.current;
        if (!g || !a) {
          timer = setTimeout(runBatch, 50);
          return;
        }
        const start = performance.now();
        let active = false;
        while (!cancelled && performance.now() - start < BATCH_BUDGET_MS) {
          const st = g.lifecycle.status();
          if (st !== "playing" && !(st === "game_over" && repeatRef.current)) {
            break;
          }
          active = true;
          stepRlTick(g, a);
          if (g.lifecycle.status() === "playing") {
            let rem = tickMs;
            while (rem > 1e-3 && g.lifecycle.status() === "playing") {
              const s = Math.min(FRAME_MS, rem);
              advanceSlice(g, s);
              rem -= s;
            }
          }
        }
        if (!cancelled) timer = setTimeout(runBatch, active ? 0 : 50);
      };
      timer = setTimeout(runBatch, 0);
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
        if (restartTimer) clearTimeout(restartTimer);
      };
    }

    let lastTime = performance.now();
    let accum = tickMs;

    const frame = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(now - lastTime, 100);
      lastTime = now;
      const g = gameRef.current;
      const a = agentRef.current;
      if (g && a) {
        const st = g.lifecycle.status();
        if (st === "playing") {
          accum += dt;
          if (accum >= tickMs) {
            accum = 0;
            stepRlTick(g, a);
          }
        } else if (st === "game_over") {
          stepRlTick(g, a);
        }
      }
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (restartTimer) clearTimeout(restartTimer);
    };
  }, [ready, speedUp, gameRef, agentRef, tickMs, restartDelayMs]);

  return { episodes, bestScore, restartEpisode };
}
