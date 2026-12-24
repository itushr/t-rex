import { useEffect, useRef, useState, type RefObject } from "react";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type { WasmRLAgentInstance } from "../../components/modules/modelTypes";

const FRAME_MS = 1000 / 60;

interface UseAutoplayLoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  actions: readonly string[];
  speed: number;
  tickMs: number;
  ready: boolean;
}

function stepOneFrame1x(game: WasmGameInstance, simSlice: number): void {
  const internalSpeed = Math.max(0.1, Number(game.settings.speed) || 1);
  let rawDt = simSlice / internalSpeed;
  while (rawDt > 1e-3 && game.lifecycle.status() === "playing") {
    const chunk = Math.min(100, rawDt);
    game.lifecycle.step(chunk);
    rawDt -= chunk;
  }
}

function dispatchGreedyAction(
  game: WasmGameInstance,
  agent: WasmRLAgentInstance,
  actions: readonly string[]
): void {
  const stateKey = game.stateKey();
  const rawValid = game.controls.validActions();
  const filtered = actions.length > 0 ? rawValid.filter((a) => actions.includes(a)) : rawValid;
  const validActions = filtered.length > 0 ? filtered : [...actions];
  const action = agent.predict(stateKey, validActions);
  if (action) game.controls.action(action, true);
}

/** Drives smooth speed-scaled playback with exact 1x physics & greedy policy cadence. */
export function useAutoplayLoop({
  gameRef, agentRef, actions, speed, tickMs, ready,
}: UseAutoplayLoopArgs) {
  const [score, setScore] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const lastScoreRef = useRef(0);

  useEffect(() => {
    if (!ready) return;

    let cancelled = false;
    let rafId = 0;
    let lastTime = performance.now();
    let decisionAccum = tickMs;

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(now - lastTime, 100);
      lastTime = now;

      const game = gameRef.current;
      const agent = agentRef.current;
      if (game && agent) {
        const status = game.lifecycle.status();
        if (status === "waiting") {
          game.lifecycle.step(dt);
        } else if (status === "playing") {
          let remaining = dt * Math.max(0.1, speedRef.current);
          while (remaining > 1e-3 && game.lifecycle.status() === "playing") {
            if (decisionAccum >= tickMs) {
              dispatchGreedyAction(game, agent, actions);
              decisionAccum -= tickMs;
            }
            const slice = Math.min(FRAME_MS, remaining, Math.max(0.5, tickMs - decisionAccum));
            stepOneFrame1x(game, slice);
            remaining -= slice;
            decisionAccum += slice;
          }
        } else {
          decisionAccum = tickMs;
        }

        const rawScore = Number(game.observations.score ?? 0);
        const intScore = Number.isFinite(rawScore) ? Math.max(0, Math.floor(rawScore)) : 0;
        if (intScore !== lastScoreRef.current) {
          lastScoreRef.current = intScore;
          setScore(intScore);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => { cancelled = true; if (rafId) cancelAnimationFrame(rafId); };
  }, [ready, gameRef, agentRef, actions, tickMs]);

  return { score };
}
