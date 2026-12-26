import { useCallback, useEffect, useRef, useState } from "react";
import { getGameVariables } from "../../components/modules/gameLoader";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";
import { authFetch, ensureGuestSession } from "../../services/guestAuth";
import { wsClient } from "../../services/ws";
import { useAuthStore } from "../../stores/authStore";
import { useDashboardFilesStore } from "../dashboard/dashboardStore";
import type { ImmitationConfigState } from "./configTypes";
import { draftsToFeatureSpec } from "./featureTypes";
import type { RecordedGameplaySample } from "./useImmitationRecorder";

export type TrainStepStatus = "pending" | "running" | "done" | "error" | "aborted";

export interface TrainStepState {
  step: number;
  title: string;
  status: TrainStepStatus;
  lines: string[];
  error?: string | null;
}

export type TrainPhase = "idle" | "running" | "completed" | "error" | "aborted";

function buildInitialSteps(algoName: string): TrainStepState[] {
  return [
    { step: 1, title: "Extracting gameplay features", status: "running", lines: [] },
    { step: 2, title: "Building training dataset", status: "pending", lines: [] },
    { step: 3, title: "Initializing model environment", status: "pending", lines: [] },
    { step: 4, title: `Training ${algoName}`, status: "pending", lines: [] },
    { step: 5, title: "Evaluating trained model", status: "pending", lines: [] },
    { step: 6, title: "Saving trained model", status: "pending", lines: [] },
  ];
}

function waitForConnectionId(timeoutMs = 3000): Promise<string | null> {
  const existing = wsClient.getConnectionId();
  if (existing) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      unsub();
      resolve(wsClient.getConnectionId());
    }, timeoutMs);

    const unsub = wsClient.on<{ connection_id?: string }>("connected", (msg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub();
      resolve(msg.payload?.connection_id ?? wsClient.getConnectionId());
    });
  });
}

/**
 * Event-driven imitation training controller (immune to React StrictMode double-mount).
 * Connects WebSocket strictly on `start()` and disconnects on `close()` or page unmount.
 */
export function useImmitationTrain() {
  const [isOpen, setIsOpen] = useState(false);
  const [steps, setSteps] = useState<TrainStepState[]>([]);
  const [phase, setPhase] = useState<TrainPhase>("idle");
  const [aborting, setAborting] = useState(false);
  const [summaryNote, setSummaryNote] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [algoName, setAlgoName] = useState("Model");

  const runSeqRef = useRef(0);
  const jobIdRef = useRef<string | null>(null);
  const phaseRef = useRef<TrainPhase>("idle");
  phaseRef.current = phase;
  const unsubsRef = useRef<Array<() => void>>([]);

  useEffect(() => {
    if (phase !== "running") return;
    const startedAt = performance.now();
    setElapsedMs(0);
    const id = setInterval(() => {
      setElapsedMs(performance.now() - startedAt);
    }, 200);
    return () => clearInterval(id);
  }, [phase]);

  const clearListeners = useCallback(() => {
    for (const unsub of unsubsRef.current) unsub();
    unsubsRef.current = [];
  }, []);

  const sendAbort = useCallback(async () => {
    const jobId = jobIdRef.current;
    if (!jobId) return;
    wsClient.send("train.abort", { job_id: jobId });
    try {
      await authFetch("/api/models/train/abort", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_id: jobId }),
      });
    } catch {
      // ignore abort network errors
    }
  }, []);

  const start = useCallback(
    async (args: {
      gameConfig: ModuleGameConfig;
      modelConfig: ModuleModelConfig;
      config: ImmitationConfigState;
      samples: RecordedGameplaySample[];
    }) => {
      const { gameConfig, modelConfig, config, samples } = args;
      const runSeq = ++runSeqRef.current;

      clearListeners();
      jobIdRef.current = null;
      setAlgoName(modelConfig.name);
      setIsOpen(true);
      setSteps(buildInitialSteps(modelConfig.name));
      setPhase("running");
      setAborting(false);
      setSummaryNote(null);
      setElapsedMs(0);

      if (samples.length === 0) {
        setSteps((prev) =>
          prev.map((s) =>
            s.step === 1
              ? {
                  ...s,
                  status: "error",
                  error: "No recorded gameplay samples yet. Record gameplay before training.",
                }
              : s
          )
        );
        setPhase("error");
        return;
      }

      try {
        await ensureGuestSession();
        if (runSeqRef.current !== runSeq) return;

        await wsClient.connect({ path: "/api/ws", includeAuth: true });
        if (runSeqRef.current !== runSeq) return;

        const connectionId = await waitForConnectionId();
        if (runSeqRef.current !== runSeq) return;

        unsubsRef.current = [
          wsClient.on<{
            job_id?: string;
            step?: number;
            status?: TrainStepStatus;
            title?: string;
            lines?: string[];
            error?: string | null;
          }>("train.step", (msg) => {
            if (runSeqRef.current !== runSeq) return;
            const p = msg.payload;
            if (!p || (jobIdRef.current && p.job_id && p.job_id !== jobIdRef.current)) return;
            setSteps((prev) =>
              prev.map((item) => {
                if (item.step !== p.step) return item;
                return {
                  ...item,
                  title: p.title || item.title,
                  status: p.status ?? item.status,
                  lines: Array.isArray(p.lines) && p.lines.length > 0 ? p.lines : item.lines,
                  error: p.error ?? item.error,
                };
              })
            );
          }),
          wsClient.on<{ job_id?: string; accuracy?: number; samples?: number }>(
            "train.completed",
            (msg) => {
              if (runSeqRef.current !== runSeq) return;
              const p = msg.payload;
              if (jobIdRef.current && p?.job_id && p.job_id !== jobIdRef.current) return;
              setPhase("completed");
              setAborting(false);
              const parts: string[] = [];
              if (typeof p?.accuracy === "number") {
                parts.push(`${(p.accuracy * 100).toFixed(1)}% acc`);
              }
              if (typeof p?.samples === "number") {
                parts.push(`${p.samples} samples`);
              }
              setSummaryNote(parts.length > 0 ? parts.join(" · ") : "model saved");
              useDashboardFilesStore.getState().invalidate();
            }
          ),
          wsClient.on<{ job_id?: string; step?: number; detail?: string }>(
            "train.failed",
            (msg) => {
              if (runSeqRef.current !== runSeq) return;
              const p = msg.payload;
              if (jobIdRef.current && p?.job_id && p.job_id !== jobIdRef.current) return;
              setPhase("error");
              setAborting(false);
              if (p?.step && p?.detail) {
                setSteps((prev) =>
                  prev.map((item) =>
                    item.step === p.step
                      ? { ...item, status: "error", error: p.detail ?? item.error }
                      : item
                  )
                );
              }
            }
          ),
          wsClient.on<{ job_id?: string; detail?: string }>("train.aborted", (msg) => {
            if (runSeqRef.current !== runSeq) return;
            const p = msg.payload;
            if (jobIdRef.current && p?.job_id && p.job_id !== jobIdRef.current) return;
            setPhase("aborted");
            setAborting(false);
            setSummaryNote(p?.detail || "Training aborted and rolled back");
            setSteps((prev) =>
              prev.map((item) =>
                item.status === "running"
                  ? {
                      ...item,
                      status: "aborted",
                      error: p?.detail || "Training aborted and rolled back",
                    }
                  : item
              )
            );
          }),
        ];

        const enabledFeatureNames = config.features
          .filter((f) => f.enabled && f.key.trim())
          .map((f) => f.key.trim());

        const res = await authFetch("/api/models/train", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            game: gameConfig.id,
            model: config.modelId || modelConfig.id,
            connection_id: connectionId,
            variables: getGameVariables(gameConfig) ?? {},
            features: enabledFeatureNames,
            feature_specs: draftsToFeatureSpec(config.features),
            actions: config.actions,
            params: config.params,
            game_settings: config.gameSettings,
            samples,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (runSeqRef.current !== runSeq) return;

        if (!res.ok) {
          throw new Error(data?.detail || `Failed to start training (${res.status})`);
        }

        const auth = useAuthStore.getState();
        if (
          typeof data?.user_id === "string" &&
          (!auth.authenticated || auth.userId !== data.user_id)
        ) {
          auth.setSession(
            data.user_id,
            "guest",
            typeof data.token === "string" ? data.token : undefined
          );
        }

        if (typeof data?.job_id === "string") {
          jobIdRef.current = data.job_id;
        }
      } catch (err) {
        if (runSeqRef.current !== runSeq) return;
        const msg = err instanceof Error ? err.message : "Failed to connect to training server";
        setSteps((prev) =>
          prev.map((s) => (s.step === 1 ? { ...s, status: "error", error: msg } : s))
        );
        setPhase("error");
      }
    },
    [clearListeners]
  );

  const abort = useCallback(async () => {
    if (phaseRef.current !== "running" || aborting) return;
    setAborting(true);
    await sendAbort();
  }, [aborting, sendAbort]);

  const close = useCallback(async () => {
    runSeqRef.current++;
    if (phaseRef.current === "running") {
      await sendAbort();
    }
    clearListeners();
    wsClient.disconnect();
    jobIdRef.current = null;
    setIsOpen(false);
    setPhase("idle");
    setAborting(false);
  }, [clearListeners, sendAbort]);

  useEffect(() => {
    return () => {
      runSeqRef.current++;
      if (phaseRef.current === "running" && jobIdRef.current) {
        wsClient.send("train.abort", { job_id: jobIdRef.current });
      }
      clearListeners();
      wsClient.disconnect();
    };
  }, [clearListeners]);

  return {
    isOpen,
    steps,
    phase,
    aborting,
    summaryNote,
    elapsedMs,
    algoName,
    start,
    abort,
    close,
  };
}
