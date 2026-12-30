import { useEffect, useRef, useState, type RefObject } from "react";
import type { WasmGameInstance } from "@/components/modules/gameTypes";
import type { WasmRLAgentInstance } from "@/components/modules/modelTypes";
import type { Section6OnnxDqnRunner } from "./onnxDqnRunner";
import type { Section6OnnxImitationRunner } from "./onnxImitationRunner";

const FRAME_MS = 1000 / 60;
const BATCH_BUDGET_MS = 10;

export type Section6ActiveRunner =
  | { kind: "imitation"; runner: Section6OnnxImitationRunner }
  | { kind: "dqn"; runner: Section6OnnxDqnRunner }
  | { kind: "q_learning"; agent: WasmRLAgentInstance };

interface UseSection6LoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  runnerRef: RefObject<Section6ActiveRunner | null>;
  actions: readonly string[];
  speed: number;
  fastMode: boolean;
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

function resolveValidActions(
  game: WasmGameInstance,
  actions: readonly string[]
): string[] {
  const raw = game.controls.validActions();
  const filtered =
    actions.length > 0 ? raw.filter((x) => actions.includes(x)) : raw;
  return filtered.length > 0 ? filtered : [...actions];
}

async function dispatchAction(
  game: WasmGameInstance,
  active: Section6ActiveRunner,
  actions: readonly string[]
): Promise<void> {
  const valid = resolveValidActions(game, actions);
  let action = "";

  if (active.kind === "imitation") {
    const featureMap: Record<string, boolean | number | string> = {
      ...game.observations,
      ...game.variables,
      ...game.features,
    };
    const res = await active.runner.predict(featureMap, valid);
    action = res.action;
  } else if (active.kind === "dqn") {
    const stateKey = game.stateKey();
    action = await active.runner.predict(stateKey, valid);
  } else {
    const stateKey = game.stateKey();
    action = active.agent.predict(stateKey, valid);
  }

  if (action && game.lifecycle.status() === "playing") {
    game.controls.action(action, true);
  }
}

export function useSection6Loop({
  gameRef,
  runnerRef,
  actions,
  speed,
  fastMode,
  tickMs,
  ready,
}: UseSection6LoopArgs) {
  const [score, setScore] = useState(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    if (!ready) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let rafId = 0;
    let lastScoreSync = 0;

    const syncScore = (g: WasmGameInstance, now: number) => {
      if (now - lastScoreSync >= 120) {
        lastScoreSync = now;
        const cur = Math.round(Number(g.observations.score ?? 0) || 0);
        setScore(cur);
      }
    };

    if (fastMode) {
      const runBatch = async () => {
        if (cancelled) return;
        const g = gameRef.current;
        const r = runnerRef.current;
        if (!g || !r) {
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
          await dispatchAction(g, r, actions);
          if (cancelled) return;
          advanceTick1x(g, tickMs);
        }
        syncScore(g, performance.now());
        if (!cancelled) timer = setTimeout(runBatch, active ? 0 : 50);
      };
      timer = setTimeout(runBatch, 0);
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
      };
    }

    let lastTime = performance.now();
    let decisionAccum = tickMs;
    let predicting = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(now - lastTime, 100);
      lastTime = now;
      const g = gameRef.current;
      const r = runnerRef.current;
      if (g && r) {
        const status = g.lifecycle.status();
        if (status === "waiting") {
          g.lifecycle.step(dt);
        } else if (status === "playing") {
          let rem = dt * Math.max(0.1, speedRef.current);
          while (rem > 1e-3 && g.lifecycle.status() === "playing") {
            if (decisionAccum >= tickMs && !predicting) {
              decisionAccum -= tickMs;
              predicting = true;
              void dispatchAction(g, r, actions).finally(() => {
                predicting = false;
              });
            }
            const slice = Math.min(
              FRAME_MS,
              rem,
              Math.max(0.5, tickMs - decisionAccum)
            );
            stepOneFrame1x(g, slice);
            rem -= slice;
            decisionAccum += slice;
          }
        } else {
          decisionAccum = tickMs;
        }
        syncScore(g, now);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [ready, fastMode, gameRef, runnerRef, actions, tickMs]);

  return { score };
}
