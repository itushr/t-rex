import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { WasmGameInstance } from "@/components/modules/gameTypes";

export interface Section4RecordedSample {
  features: Record<string, boolean | number | string>;
  action: string;
}

interface UseSection4RecorderArgs {
  gameRef: RefObject<WasmGameInstance | null>;
  gameReady: boolean;
  isRecording: boolean;
  isRecordingPaused: boolean;
  actions: readonly string[];
  allowedVars?: ReadonlySet<string>;
}

const SAMPLE_INTERVAL_MS = 50;

function readSnapshot(
  game: WasmGameInstance,
  allowedVars?: ReadonlySet<string>
): Record<string, boolean | number | string> | null {
  const combined: Record<string, boolean | number | string> = {};
  let count = 0;

  // Capture raw observations (filtered to allowedVars if provided) so re-featurizing works at train time
  const obs = game.observations;
  for (const [k, v] of Object.entries(obs)) {
    if (allowedVars && allowedVars.size > 0 && !allowedVars.has(k)) continue;
    if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") {
      combined[k] = v;
      count++;
    }
  }

  // Also capture currently evaluated derived features
  const feats = game.features;
  for (const [k, v] of Object.entries(feats)) {
    if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") {
      combined[k] = v;
      count++;
    }
  }

  return count > 0 ? combined : null;
}

export function useSection4Recorder({
  gameRef,
  gameReady,
  isRecording,
  isRecordingPaused,
  actions,
  allowedVars,
}: UseSection4RecorderArgs) {
  const samplesRef = useRef<Section4RecordedSample[]>([]);
  const [sampleCount, setSampleCount] = useState(0);

  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  const allowedVarsRef = useRef(allowedVars);
  allowedVarsRef.current = allowedVars;

  const activeRef = useRef(false);
  activeRef.current = isRecording && !isRecordingPaused;

  useEffect(() => {
    const game = gameRef.current;
    if (!gameReady || !game) return;

    let lastSnap: Record<string, boolean | number | string> | null = null;
    let lastGroundedSnap: Record<string, boolean | number | string> | null = null;
    let isPlaying = false;
    let pendingEventAction: string | null = null;
    let lastUiSync = 0;

    const pushSample = (
      snap: Record<string, boolean | number | string> | null,
      action: string
    ) => {
      if (!snap) return;
      const allowed = actionsRef.current;
      if (allowed.length > 0 && !allowed.includes(action)) return;
      samplesRef.current.push({ features: { ...snap }, action });
    };

    const offJump = game.onEvent("jump", () => {
      if (!activeRef.current || !isPlaying) return;
      const snap = lastGroundedSnap ?? lastSnap;
      if (!snap) return;
      const preJump = "jumping" in snap ? { ...snap, jumping: false } : snap;
      pendingEventAction = "jump";
      pushSample(preJump, "jump");
    });

    const offDuck = game.onEvent("duck", () => {
      if (!activeRef.current || !isPlaying) return;
      const snap = lastSnap;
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
        const snap = readSnapshot(game, allowedVarsRef.current);
        if (snap) {
          lastSnap = snap;
          if (!obs.jumping) {
            lastGroundedSnap = snap;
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

      if (now - lastUiSync >= 200) {
        lastUiSync = now;
        setSampleCount(samplesRef.current.length);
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
    setSampleCount(0);
  }, []);

  return { sampleCount, getSamples, clearSamples };
}
