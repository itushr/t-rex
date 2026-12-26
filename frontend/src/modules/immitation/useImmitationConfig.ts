import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { SetURLSearchParams } from "react-router";
import { getGameAllowedObservations, getGameVariables } from "../../components/modules/gameLoader";
import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";
import { buildDefaultImmitationConfig, type ImmitationConfigState } from "./configTypes";
import { draftsToFeatureSpec } from "./featureTypes";

interface UseImmitationConfigArgs {
  modelConfig: ModuleModelConfig | undefined;
  gameConfig: ModuleGameConfig | undefined;
  gameRef: RefObject<WasmGameInstance | null>;
  gameReady: boolean;
  setSearchParams: SetURLSearchParams;
}

export function useImmitationConfig({
  modelConfig,
  gameConfig,
  gameRef,
  gameReady,
  setSearchParams,
}: UseImmitationConfigArgs) {
  const [config, setConfig] = useState<ImmitationConfigState>(() =>
    buildDefaultImmitationConfig(modelConfig, gameConfig)
  );
  const pendingModelOverrideRef = useRef<ImmitationConfigState | null>(null);

  useEffect(() => {
    const pending = pendingModelOverrideRef.current;
    if (pending && pending.modelId === modelConfig?.id) {
      pendingModelOverrideRef.current = null;
      setConfig(pending);
      return;
    }
    setConfig(buildDefaultImmitationConfig(modelConfig, gameConfig));
  }, [modelConfig, gameConfig]);

  useEffect(() => {
    const game = gameRef.current;
    if (!gameReady || !game) return;
    for (const [k, v] of Object.entries(config.gameSettings)) {
      if (k !== "rendering") game.settings[k] = v;
    }
    game.settings.rendering = true;
    const allowedObservations = getGameAllowedObservations(gameConfig);
    const allowErr = game.setAllowedObservations(allowedObservations ?? null);
    if (allowErr) console.error("Failed to apply allowedObservations:", allowErr);
    const variables = getGameVariables(gameConfig);
    if (variables) {
      const varErr = game.setVariables(variables);
      if (varErr) console.error("Failed to apply variables spec:", varErr);
    }
    const featErr = game.setFeatures(draftsToFeatureSpec(config.features));
    if (featErr) console.error("Failed to apply features spec:", featErr);
  }, [gameReady, gameRef, gameConfig, config.gameSettings, config.features]);

  const knownVars = useMemo(() => {
    const vars = new Set<string>();
    const allowedObservations = getGameAllowedObservations(gameConfig);
    const game = gameRef.current;
    if (allowedObservations !== undefined) {
      for (const k of allowedObservations) vars.add(k);
    } else if (gameReady && game) {
      for (const k of Object.keys(game.observations)) vars.add(k);
    }
    if (gameReady && game) {
      for (const k of game.variableKeys()) vars.add(k);
    }
    for (const k of Object.keys(getGameVariables(gameConfig) ?? {})) vars.add(k);
    return vars;
  }, [gameReady, gameRef, gameConfig]);

  const applyConfig = useCallback(
    (next: ImmitationConfigState): string | null => {
      const game = gameRef.current;
      if (gameReady && game) {
        const featErr = game.setFeatures(draftsToFeatureSpec(next.features));
        if (featErr) return featErr;
      }
      if (next.modelId && next.modelId !== modelConfig?.id) {
        pendingModelOverrideRef.current = next;
        setSearchParams((prev) => {
          const u = new URLSearchParams(prev);
          u.set("model", next.modelId);
          return u;
        });
      }
      setConfig(next);
      return null;
    },
    [gameReady, gameRef, modelConfig?.id, setSearchParams]
  );

  return { config, applyConfig, knownVars };
}
