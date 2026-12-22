import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { SetURLSearchParams } from "react-router";
import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { ModuleModelConfig, WasmRLAgentInstance } from "../../components/modules/modelTypes";
import { buildDefaultReinforcementConfig, type ReinforcementConfigState } from "./configTypes";

interface UseReinforcementConfigArgs {
  modelConfig: ModuleModelConfig | undefined;
  gameConfig: ModuleGameConfig | undefined;
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  gameReady: boolean;
  modelReady: boolean;
  setSearchParams: SetURLSearchParams;
}

export function useReinforcementConfig({
  modelConfig, gameConfig, gameRef, agentRef, gameReady, modelReady, setSearchParams,
}: UseReinforcementConfigArgs) {
  const [config, setConfig] = useState<ReinforcementConfigState>(() =>
    buildDefaultReinforcementConfig(modelConfig, gameConfig)
  );
  const pendingModelOverrideRef = useRef<ReinforcementConfigState | null>(null);

  useEffect(() => {
    const pending = pendingModelOverrideRef.current;
    if (pending && pending.modelId === modelConfig?.id) {
      pendingModelOverrideRef.current = null;
      setConfig(pending);
      return;
    }
    setConfig(buildDefaultReinforcementConfig(modelConfig, gameConfig));
  }, [modelConfig, gameConfig]);

  useEffect(() => {
    const game = gameRef.current;
    if (!gameReady || !game) return;
    for (const [k, v] of Object.entries(config.gameSettings)) {
      if (k !== "rendering") game.settings[k] = v;
    }
  }, [gameReady, gameRef, config.gameSettings]);

  useEffect(() => {
    const agent = agentRef.current;
    if (!modelReady || !agent) return;
    agent.updateConfig({
      ...config.params,
      ...(config.actions.length > 0 ? { actions: config.actions } : {}),
    });
  }, [modelReady, agentRef, config.params, config.actions]);

  const applyConfig = useCallback(
    (next: ReinforcementConfigState) => {
      if (next.modelId && next.modelId !== modelConfig?.id) {
        pendingModelOverrideRef.current = next;
        setSearchParams((prev) => {
          const updated = new URLSearchParams(prev);
          updated.set("model", next.modelId);
          return updated;
        });
      }
      setConfig(next);
    },
    [modelConfig?.id, setSearchParams]
  );

  const soundEnabled = Boolean(config.gameSettings.sound ?? true);
  const toggleSound = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      gameSettings: { ...prev.gameSettings, sound: !Boolean(prev.gameSettings.sound ?? true) },
    }));
  }, []);

  return { config, applyConfig, soundEnabled, toggleSound };
}
