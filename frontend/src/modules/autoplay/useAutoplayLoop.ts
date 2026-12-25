import { useEffect, useRef, type RefObject } from "react";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type {
  WasmImitationModelInstance,
  WasmModelInstance,
  WasmRLAgentInstance,
} from "../../components/modules/modelTypes";
import type { OnnxImitationRunner } from "./onnxImitationRunner";
import type { AutoplayLearningMode } from "./useAutoplayArtifact";

const FRAME_MS = 1000 / 60;
const BATCH_BUDGET_MS = 10;

interface UseAutoplayLoopArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  modelRef: RefObject<WasmModelInstance | null>;
  onnxRef: RefObject<OnnxImitationRunner | null>;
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

function resolveValidActions(g: WasmGameInstance, actions: readonly string[]): string[] {
  const rawValid = g.controls.validActions();
  const filtered = actions.length > 0 ? rawValid.filter((x) => actions.includes(x)) : rawValid;
  return filtered.length > 0 ? filtered : [...actions];
}

function dispatchSyncAction(
  g: WasmGameInstance,
  m: WasmModelInstance,
  mode: AutoplayLearningMode,
  actions: readonly string[]
): void {
  const valid = resolveValidActions(g, actions);

  let action: string;
  if (mode === "imitation") {
    const featureMap: Record<string, boolean | number | string> = {
      ...g.observations,
      ...g.features,
    };
    const clf = m as WasmImitationModelInstance;
    const detail = clf.predictDetail(featureMap, valid);
    action = detail.action;
    console.log("[autoplay]", {
      mode,
      format: "wasm",
      action,
      probabilities: detail.probabilities,
      path: detail.path,
      valid,
      features: g.features,
    });
  } else {
    const stateKey = g.stateKey();
    action = (m as WasmRLAgentInstance).predict(stateKey, valid);
    console.log("[autoplay]", {
      mode,
      action,
      stateKey,
      valid,
    });
  }

  if (action) g.controls.action(action, true);
}

async function dispatchOnnxAction(
  g: WasmGameInstance,
  runner: OnnxImitationRunner,
  actions: readonly string[]
): Promise<void> {
  const valid = resolveValidActions(g, actions);
  const features = g.features;
  const featureMap: Record<string, boolean | number | string> = {
    ...g.observations,
    ...features,
  };
  const { action, probabilities } = await runner.predict(featureMap, valid);
  console.log("[autoplay]", {
    mode: "imitation",
    format: "onnx",
    action,
    probabilities,
    valid,
    features,
  });
  if (action && g.lifecycle.status() === "playing") {
    g.controls.action(action, true);
  }
}

/** Drives fixed-speed RAF or max-CPU `auto` autoplay for RL (WASM) & imitation (ONNX / WASM) models. */
export function useAutoplayLoop({
  gameRef,
  modelRef,
  onnxRef,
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

    const useOnnx = learningMode === "imitation" && onnxRef.current !== null;

    if (useOnnx) {
      let cancelled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let rafId = 0;

      if (autoSpeed) {
        const runOnnxBatch = async () => {
          if (cancelled) return;
          const g = gameRef.current;
          const runner = onnxRef.current;
          if (!g || !runner) {
            timer = setTimeout(runOnnxBatch, 50);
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
            await dispatchOnnxAction(g, runner, actions);
            if (cancelled) return;
            advanceTick1x(g, tickMs);
          }
          if (!cancelled) timer = setTimeout(runOnnxBatch, active ? 0 : 50);
        };
        timer = setTimeout(runOnnxBatch, 0);
        return () => {
          cancelled = true;
          if (timer) clearTimeout(timer);
        };
      }

      let lastTime = performance.now();
      let decisionAccum = tickMs;
      let predicting = false;

      const tickOnnx = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(now - lastTime, 100);
        lastTime = now;
        const g = gameRef.current;
        const runner = onnxRef.current;
        if (g && runner) {
          const status = g.lifecycle.status();
          if (status === "waiting") {
            g.lifecycle.step(dt);
          } else if (status === "playing") {
            let rem = dt * Math.max(0.1, speedRef.current);
            while (rem > 1e-3 && g.lifecycle.status() === "playing") {
              if (decisionAccum >= tickMs && !predicting) {
                decisionAccum -= tickMs;
                predicting = true;
                void dispatchOnnxAction(g, runner, actions).finally(() => {
                  predicting = false;
                });
              }
              const slice = Math.min(FRAME_MS, rem, Math.max(0.5, tickMs - decisionAccum));
              stepOneFrame1x(g, slice);
              rem -= slice;
              decisionAccum += slice;
            }
          } else {
            decisionAccum = tickMs;
          }
        }
        rafId = requestAnimationFrame(tickOnnx);
      };
      rafId = requestAnimationFrame(tickOnnx);
      return () => {
        cancelled = true;
        if (rafId) cancelAnimationFrame(rafId);
      };
    }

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
          dispatchSyncAction(g, m, learningMode, actions);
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
              dispatchSyncAction(g, m, learningMode, actions);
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
  }, [ready, autoSpeed, gameRef, modelRef, onnxRef, learningMode, actions, tickMs]);
}
