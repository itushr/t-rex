import { useEffect, useRef, type RefObject } from "react";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type {
  WasmImitationModelInstance,
  WasmModelInstance,
  WasmRLAgentInstance,
} from "../../components/modules/modelTypes";
import type { AutoplayLearningMode } from "./useAutoplayArtifact";

const FRAME_MS = 1000 / 60;
const BATCH_BUDGET_MS = 10;

interface UseAutoplayLoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  modelRef: RefObject<WasmModelInstance | null>;
  learningMode: AutoplayLearningMode;
  actions: readonly string[];
  speed: number;
  autoSpeed: boolean;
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

function advanceTick1x(game: WasmGameInstance, tickMs: number): void {
  let rem = tickMs;
  while (rem > 1e-3 && game.lifecycle.status() === "playing") {
    const slice = Math.min(FRAME_MS, rem);
    stepOneFrame1x(game, slice);
    rem -= slice;
  }
}

function dispatchPredictedAction(
  g: WasmGameInstance,
  m: WasmModelInstance,
  mode: AutoplayLearningMode,
  actions: readonly string[]
): void {
  const rawValid = g.controls.validActions();
  const filtered = actions.length > 0 ? rawValid.filter((x) => actions.includes(x)) : rawValid;
  const valid = filtered.length > 0 ? filtered : [...actions];

  let action: string;
  if (mode === "imitation") {
    const featureMap: Record<string, boolean | number | string> = {
      ...g.observations,
      ...g.features,
    };
    action = (m as WasmImitationModelInstance).predict(featureMap, valid);
  } else {
    action = (m as WasmRLAgentInstance).predict(g.stateKey(), valid);
  }

  if (action) g.controls.action(action, true);
}

/** Drives fixed-speed RAF or max-CPU `auto` autoplay with exact 1x physics for RL & imitation models. */
export function useAutoplayLoop({
  gameRef,
  modelRef,
  learningMode,
  actions,
  speed,
  autoSpeed,
  tickMs,
  ready,
}: UseAutoplayLoopArgs): void {
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    if (!ready) return;

    if (autoSpeed) {
      let cancelled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const runBatch = () => {
        if (cancelled) return;
        const g = gameRef.current,
          m = modelRef.current;
        if (!g || !m) {
          timer = setTimeout(runBatch, 50);
          return;
        }
        const start = performance.now();
        let active = false;
        while (
          !cancelled &&
          performance.now() - start < BATCH_BUDGET_MS &&
          g.lifecycle.status() === "playing"
        ) {
          active = true;
          dispatchPredictedAction(g, m, learningMode, actions);
          advanceTick1x(g, tickMs);
        }
        if (!cancelled) timer = setTimeout(runBatch, active ? 0 : 50);
      };
      timer = setTimeout(runBatch, 0);
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
      };
    }

    let cancelled = false,
      rafId = 0,
      lastTime = performance.now(),
      decisionAccum = tickMs;
    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(now - lastTime, 100);
      lastTime = now;
      const g = gameRef.current,
        m = modelRef.current;
      if (g && m) {
        const status = g.lifecycle.status();
        if (status === "waiting") g.lifecycle.step(dt);
        else if (status === "playing") {
          let rem = dt * Math.max(0.1, speedRef.current);
          while (rem > 1e-3 && g.lifecycle.status() === "playing") {
            if (decisionAccum >= tickMs) {
              dispatchPredictedAction(g, m, learningMode, actions);
              decisionAccum -= tickMs;
            }
            const slice = Math.min(FRAME_MS, rem, Math.max(0.5, tickMs - decisionAccum));
            stepOneFrame1x(g, slice);
            rem -= slice;
            decisionAccum += slice;
          }
        } else decisionAccum = tickMs;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [ready, autoSpeed, gameRef, modelRef, learningMode, actions, tickMs]);
}
