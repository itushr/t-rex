import { getGameVariables } from "../../components/modules/gameLoader";
import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { ModuleModelConfig, WasmRLAgentInstance } from "../../components/modules/modelTypes";
import { authFetch } from "../../services/guestAuth";
import { useAuthStore } from "../../stores/authStore";
import type { ReinforcementConfigState } from "./configTypes";
import { draftsToRewardPolicy } from "./rewardTypes";
import { draftsToOrderedStateSpec } from "./stateTypes";

interface SaveReinforcementModelArgs {
  gameConfig: ModuleGameConfig;
  modelConfig: ModuleModelConfig;
  game: WasmGameInstance;
  agent: WasmRLAgentInstance;
  config: ReinforcementConfigState;
  tries: number;
  displayName?: string;
  list?: boolean;
}

export async function saveReinforcementModel({
  gameConfig, modelConfig, game, agent, config, tries, displayName, list = true,
}: SaveReinforcementModelArgs): Promise<Record<string, unknown>> {
  if (!modelConfig.save) {
    throw new Error(`Saving is not configured for model: ${modelConfig.name}`);
  }
  const policy = agent.serializePolicy();
  const stateKeys = game.stateKeys();
  const features = stateKeys.length > 0 ? stateKeys : game.variableKeys();
  const variables = getGameVariables(gameConfig) ?? {};

  const res = await authFetch(modelConfig.save.endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      game: gameConfig.id,
      model: modelConfig.id,
      model_type: modelConfig.save.modelType,
      display_name: displayName,
      list,
      policy,
      variables,
      config: {
        model: modelConfig.id,
        modelType: modelConfig.save.modelType,
        stateType: modelConfig.stateType ?? "discrete",
        params: config.params,
        actions: [...config.actions],
        variables,
        features,
        states: draftsToOrderedStateSpec(config.states),
        rewards: draftsToRewardPolicy(config.rewards),
        gameSettings: config.gameSettings,
        rl: gameConfig.rl ?? {},
        tries,
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.detail || `Failed to save RL model (${res.status})`));
  }
  const auth = useAuthStore.getState();
  if (typeof data.user_id === "string" && (!auth.authenticated || auth.userId !== data.user_id)) {
    auth.setSession(data.user_id, "guest", typeof data.token === "string" ? data.token : undefined);
  }
  return data;
}
