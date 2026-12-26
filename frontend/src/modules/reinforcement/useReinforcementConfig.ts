import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { SetURLSearchParams } from "react-router";
import { getGameAllowedObservations, getGameVariables } from "../../components/modules/gameLoader";
import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { ModuleModelConfig, WasmRLAgentInstance } from "../../components/modules/modelTypes";
import { buildDefaultReinforcementConfig, type ReinforcementConfigState } from "./configTypes";
import { draftsToRewardPolicy } from "./rewardTypes";
import { draftsToStateSpec } from "./stateTypes";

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
      if (k !== "rendering" && k !== "sound") game.settings[k] = v;
    }
    game.settings.rendering = config.rendering;
    game.settings.sound = config.rendering && Boolean(config.gameSettings.sound ?? true);
    if (!config.rendering && gameConfig?.canvas?.invertClass) document.body.classList.remove(gameConfig.canvas.invertClass);
    else if (config.rendering) game.render();
    const allowedObservations = getGameAllowedObservations(gameConfig);
    const allowErr = game.setAllowedObservations(allowedObservations ?? null);
    if (allowErr) console.error("Failed to apply allowedObservations:", allowErr);
    const variables = getGameVariables(gameConfig);
    if (variables) {
      const varErr = game.setVariables(variables);
      if (varErr) console.error("Failed to apply variables spec:", varErr);
    }
    const stateErr = game.setState(draftsToStateSpec(config.states));
    if (stateErr) console.error("Failed to apply state spec:", stateErr);
    const rewardErr = game.setRewards(draftsToRewardPolicy(config.rewards));
    if (rewardErr) console.error("Failed to apply rewards spec:", rewardErr);
  }, [gameReady, gameRef, gameConfig, config.rendering, config.gameSettings, config.states, config.rewards]);

  useEffect(() => {
    const agent = agentRef.current;
    if (!modelReady || !agent) return;
    agent.updateConfig({ ...config.params, ...(config.actions.length > 0 ? { actions: config.actions } : {}) });
  }, [modelReady, agentRef, config.params, config.actions]);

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
    (next: ReinforcementConfigState): string | null => {
      const game = gameRef.current;
      if (gameReady && game) {
        const stateErr = game.setState(draftsToStateSpec(next.states));
        if (stateErr) return stateErr;
        const rewardErr = game.setRewards(draftsToRewardPolicy(next.rewards));
        if (rewardErr) { game.setState(draftsToStateSpec(config.states)); return rewardErr; }
      }
      if (next.modelId && next.modelId !== modelConfig?.id) {
        pendingModelOverrideRef.current = next;
        setSearchParams((prev) => { const u = new URLSearchParams(prev); u.set("model", next.modelId); return u; });
      }
      setConfig(next);
      return null;
    },
    [gameReady, gameRef, config.states, modelConfig?.id, setSearchParams]
  );

  const soundEnabled = config.rendering && Boolean(config.gameSettings.sound ?? true);
  const toggleSound = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      gameSettings: { ...prev.gameSettings, sound: !Boolean(prev.gameSettings.sound ?? true) },
    }));
  }, []);

  return { config, applyConfig, soundEnabled, toggleSound, knownVars };
}
