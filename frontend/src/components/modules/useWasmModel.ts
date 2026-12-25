import { useEffect, useRef, useState, type RefObject } from "react";
import { hasModelWasm, loadModelInstance, loadRLModelInstance } from "./modelLoader";
import type {
  ModuleModelConfig,
  WasmModelInstance,
  WasmRLAgentInstance,
} from "./modelTypes";

export interface UseWasmRLModelResult {
  agentRef: RefObject<WasmRLAgentInstance | null>;
  missing: boolean;
  ready: boolean;
}

export function useWasmRLModel(
  config: ModuleModelConfig | undefined,
  actions: readonly string[]
): UseWasmRLModelResult {
  const agentRef = useRef<WasmRLAgentInstance | null>(null);
  const [runtimeMissing, setRuntimeMissing] = useState(false);
  const [ready, setReady] = useState(false);
  const staticMissing = !hasModelWasm(config);
  const actionsKey = actions.join("|");

  useEffect(() => {
    setRuntimeMissing(false);
    setReady(false);
    if (!config || staticMissing) return;

    let cancelled = false;
    const actionList = actionsKey ? actionsKey.split("|") : [];

    async function mount() {
      const agent = await loadRLModelInstance(config!, {
        ...(actionList.length > 0 ? { actions: actionList } : {}),
      });
      if (cancelled) {
        agent?.destroy();
        return;
      }
      if (!agent) {
        setRuntimeMissing(true);
        return;
      }
      agentRef.current = agent;
      setReady(true);
    }

    void mount();
    return () => {
      cancelled = true;
      agentRef.current?.destroy();
      agentRef.current = null;
    };
  }, [config, staticMissing, actionsKey]);

  return { agentRef, missing: staticMissing || runtimeMissing, ready };
}

export interface UseWasmModelResult {
  modelRef: RefObject<WasmModelInstance | null>;
  missing: boolean;
  ready: boolean;
}

export function useWasmModel(
  config: ModuleModelConfig | undefined,
  actions: readonly string[]
): UseWasmModelResult {
  const modelRef = useRef<WasmModelInstance | null>(null);
  const [runtimeMissing, setRuntimeMissing] = useState(false);
  const [ready, setReady] = useState(false);
  const staticMissing = !hasModelWasm(config);
  const actionsKey = actions.join("|");

  useEffect(() => {
    setRuntimeMissing(false);
    setReady(false);
    if (!config || staticMissing) return;

    let cancelled = false;
    const actionList = actionsKey ? actionsKey.split("|") : [];

    async function mount() {
      const instance = await loadModelInstance(config!, {
        ...(actionList.length > 0 ? { actions: actionList } : {}),
      });
      if (cancelled) {
        instance?.destroy();
        return;
      }
      if (!instance) {
        setRuntimeMissing(true);
        return;
      }
      modelRef.current = instance;
      setReady(true);
    }

    void mount();
    return () => {
      cancelled = true;
      modelRef.current?.destroy();
      modelRef.current = null;
    };
  }, [config, staticMissing, actionsKey]);

  return { modelRef, missing: staticMissing || runtimeMissing, ready };
}
