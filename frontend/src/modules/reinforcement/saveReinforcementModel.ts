import type { ModuleGameConfig, WasmGameInstance } from "../../components/modules/gameTypes";
import type { ModuleModelConfig, WasmRLAgentInstance } from "../../components/modules/modelTypes";
import { savePrivateRLModel } from "../../services/privateApi";

interface SaveReinforcementModelArgs {
  gameConfig: ModuleGameConfig;
  modelConfig: ModuleModelConfig;
  game: WasmGameInstance;
  agent: WasmRLAgentInstance;
  actions: readonly string[];
  tries: number;
}

export async function saveReinforcementModel({
  gameConfig,
  modelConfig,
  game,
  agent,
  actions,
  tries,
}: SaveReinforcementModelArgs): Promise<unknown> {
  if (!modelConfig.save) {
    throw new Error(`Saving is not configured for model: ${modelConfig.name}`);
  }
  const policy = agent.serializePolicy();
  const stateKeys = game.stateKeys();
  const features = stateKeys.length > 0 ? stateKeys : game.featureKeys();

  return savePrivateRLModel(
    {
      model_type: modelConfig.save.modelType,
      game_id: gameConfig.id,
      policy,
      q_table: policy,
      actions: [...actions],
      features,
      tries,
    },
    modelConfig.save.endpoint
  );
}
