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

function readFeatureSnapshot(
  game: WasmGameInstance
): Record<string, boolean | number | string> | null {
  const rawFeatures = game.features;
  const features: Record<string, boolean | number | string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(rawFeatures)) {
    if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") {
      features[k] = v;
      count++;
    }
  }
  return count > 0 ? features : null;
}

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

  useEffect(() => {
    const game = gameRef.current;
    if (!gameReady || !game) return;

    // Cached snapshots read safely outside WASM `onEvent` callbacks to avoid
    // `RefCell` re-entrant borrow panics AND avoid post-jump `jumping: true` leakage.
    let lastFeatures: Record<string, boolean | number | string> | null = null;
    let lastGroundedFeatures: Record<string, boolean | number | string> | null = null;
    let isPlaying = false;
    let pendingEventAction: string | null = null;

    const pushSample = (
      features: Record<string, boolean | number | string> | null,
      action: string
    ) => {
      if (!features) return;
      const allowed = actionsRef.current;
      if (allowed.length > 0 && !allowed.includes(action)) return;
      samplesRef.current.push({ features: { ...features }, action });
    };

    const offJump = game.onEvent("jump", () => {
      if (!activeRef.current || !isPlaying) return;
      const snap = lastGroundedFeatures ?? lastFeatures;
      if (!snap) return;
      // Ensure pre-jump state never leaks `jumping: true` as the predictor for jump.
      const preJump = "jumping" in snap ? { ...snap, jumping: false } : snap;
      pendingEventAction = "jump";
      pushSample(preJump, "jump");
    });

    const offDuck = game.onEvent("duck", () => {
      if (!activeRef.current || !isPlaying) return;
      const snap = lastFeatures;
      if (!snap) return;
      pendingEventAction = "duck";
      pushSample(snap, "duck");
    });

    let rafId = 0;
    let lastSampleAt = 0;

    const loop = (now: number) => {
      const playing = game.lifecycle.status() === "playing";
      isPlaying = playing;

      if (activeRef.current && playing) {
        const obs = game.observations;
        const snap = readFeatureSnapshot(game);
        if (snap) {
          lastFeatures = snap;
          if (!obs.jumping) {
            lastGroundedFeatures = snap;
          }
        }

        if (now - lastSampleAt >= SAMPLE_INTERVAL_MS) {
          lastSampleAt = now;
          if (pendingEventAction) {
            pendingEventAction = null;
          } else if (obs.ducking) {
            pushSample(snap, "duck");
          } else if (!obs.jumping) {
            pushSample(snap, "stand");
          }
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
  }, [gameReady, gameRef]);

  const getSamples = useCallback(() => samplesRef.current, []);
  const clearSamples = useCallback(() => {
    samplesRef.current = [];
  }, []);

  return { getSamples, clearSamples };
}
