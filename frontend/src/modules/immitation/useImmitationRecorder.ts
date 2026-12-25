import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { WasmGameInstance } from "../../components/modules/gameTypes";

export interface RecordedGameplaySample {
  features: Record<string, boolean | number | string>;
  action: string;
}

interface UseImmitationRecorderArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  gameReady: boolean;
  isRecording: boolean;
  isRecordingPaused: boolean;
  actions: readonly string[];
}

const SAMPLE_INTERVAL_MS = 50;

export function useImmitationRecorder({
  gameRef,
  gameReady,
  isRecording,
  isRecordingPaused,
  actions,
}: UseImmitationRecorderArgs) {
  const samplesRef = useRef<RecordedGameplaySample[]>([]);
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const activeRef = useRef(false);
  activeRef.current = isRecording && !isRecordingPaused;

  const captureSample = useCallback((game: WasmGameInstance, explicitAction?: string) => {
    const allowed = actionsRef.current;
    const obs = game.observations;
    let action = explicitAction;
    if (!action) {
      if (obs.ducking) action = "duck";
      else action = "stand";
    }
    if (allowed.length > 0 && !allowed.includes(action)) {
      return;
    }

    const rawFeatures = game.features;
    const features: Record<string, boolean | number | string> = {};
    for (const [k, v] of Object.entries(rawFeatures)) {
      if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") {
        features[k] = v;
      }
    }
    if (Object.keys(features).length === 0) return;
    samplesRef.current.push({ features, action });
  }, []);

  useEffect(() => {
    const game = gameRef.current;
    if (!gameReady || !game) return;

    let pendingEventAction: string | null = null;
    const offJump = game.onEvent("jump", () => {
      if (!activeRef.current || game.lifecycle.status() !== "playing") return;
      pendingEventAction = "jump";
      captureSample(game, "jump");
    });
    const offDuck = game.onEvent("duck", () => {
      if (!activeRef.current || game.lifecycle.status() !== "playing") return;
      pendingEventAction = "duck";
      captureSample(game, "duck");
    });

    let rafId = 0;
    let lastSampleAt = 0;

    const loop = (now: number) => {
      if (
        activeRef.current &&
        game.lifecycle.status() === "playing" &&
        now - lastSampleAt >= SAMPLE_INTERVAL_MS
      ) {
        lastSampleAt = now;
        if (pendingEventAction) {
          pendingEventAction = null;
        } else {
          captureSample(game);
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      offJump();
      offDuck();
    };
  }, [gameReady, gameRef, captureSample]);

  const getSamples = useCallback(() => samplesRef.current, []);
  const clearSamples = useCallback(() => {
    samplesRef.current = [];
  }, []);

  return { getSamples, clearSamples };
}
