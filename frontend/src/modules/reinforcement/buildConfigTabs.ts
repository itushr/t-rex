import { createElement } from "react";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { listModels, resolveModel } from "../../components/modules/modelLoader";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";
import type { ModalOption, ModalTabDefinition } from "../../types/modalOptions";
import { buildGameSettingOptions, buildModelParamOption } from "./buildConfigOptions";
import { buildRewardVarScope, type ReinforcementConfigState } from "./configTypes";
import { RewardsTabEditor } from "./RewardsTabEditor";
import { StatesTabEditor } from "./StatesTabEditor";

export function buildReinforcementConfigTabs(
  draft: ReinforcementConfigState,
  onChange: (next: ReinforcementConfigState) => void,
  onSelectModel: (modelId: string) => void,
  fallbackModel: ModuleModelConfig | undefined,
  gameConfig: ModuleGameConfig | undefined,
  knownVars?: ReadonlySet<string>
): ModalTabDefinition[] {
  const rlModels = listModels("reinforcement");
  const activeModel = resolveModel(draft.modelId, "reinforcement") ?? fallbackModel;
  const paramOptions: ModalOption[] = [];

  if (rlModels.length > 0) {
    paramOptions.push({
      id: "rl-model",
      type: "select",
      content: {
        title: "Model",
        options: rlModels.map((m) => ({ value: m.id, desc: m.name })),
        default: rlModels[0].id,
        value: activeModel?.id ?? rlModels[0].id,
        onChange: onSelectModel,
        testId: "rl-model-selector",
      },
    });
  }

  paramOptions.push(
    {
      id: "speed-up", type: "toggle",
      content: { title: "Speed Up", subtitle: "Run at maximum CPU speed while preserving exact 1x physics", default: false, value: draft.speedUp, onChange: (speedUp) => onChange({ ...draft, speedUp }) },
    },
    {
      id: "rendering", type: "toggle",
      content: { title: "Rendering", subtitle: "Turn off to skip rendering and sound for headless training", default: true, value: draft.rendering, onChange: (rendering) => onChange({ ...draft, rendering }) },
    }
  );

  for (const [key, entry] of Object.entries(activeModel?.params ?? {})) {
    paramOptions.push(buildModelParamOption(key, entry, draft, onChange));
  }

  const allActions = gameConfig?.actions ?? draft.actions;
  const actionOptions: ModalOption[] = allActions.map((act) => ({
    id: `action-${act}`,
    type: "toggle",
    content: {
      title: act.toUpperCase(),
      default: true,
      value: draft.actions.includes(act),
      onChange: (checked) => {
        if (!checked && draft.actions.length <= 1) return;
        const next = checked ? [...draft.actions, act] : draft.actions.filter((x) => x !== act);
        onChange({ ...draft, actions: next });
      },
    },
  }));

  const rewardVars = buildRewardVarScope(knownVars, draft.states);
  const tabs: ModalTabDefinition[] = [
    { id: "parameters", name: "Parameters", options: paramOptions },
    {
      id: "rewards",
      name: "Rewards",
      options: [{ id: "rewards-editor", type: "custom", content: { node: createElement(RewardsTabEditor, { rewards: draft.rewards, knownVars: rewardVars, onChange: (rewards) => onChange({ ...draft, rewards }) }) } }],
    },
    { id: "actions", name: "Actions", options: actionOptions },
    {
      id: "states",
      name: "States",
      options: [{ id: "states-editor", type: "custom", content: { node: createElement(StatesTabEditor, { states: draft.states, knownVars, onChange: (states) => onChange({ ...draft, states }) }) } }],
    },
  ];

  const gameOptions = buildGameSettingOptions(gameConfig, draft, onChange);
  if (gameOptions.length > 0) tabs.push({ id: "game", name: gameConfig?.name ?? "Game", options: gameOptions });
  return tabs;
}
