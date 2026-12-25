import { createElement } from "react";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { listModels, resolveModel } from "../../components/modules/modelLoader";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";
import type { ModalOption, ModalTabDefinition } from "../../types/modalOptions";
import { buildGameSettingOptions, buildModelParamOption } from "./buildConfigOptions";
import type { ImmitationConfigState } from "./configTypes";
import { FeaturesTabEditor } from "./FeaturesTabEditor";

export function buildImmitationConfigTabs(
  draft: ImmitationConfigState,
  onChange: (next: ImmitationConfigState) => void,
  onSelectModel: (modelId: string) => void,
  fallbackModel: ModuleModelConfig | undefined,
  gameConfig: ModuleGameConfig | undefined,
  knownVars?: ReadonlySet<string>
): ModalTabDefinition[] {
  const supervisedModels = listModels("supervised");
  const activeModel = resolveModel(draft.modelId, "supervised") ?? fallbackModel;
  const paramOptions: ModalOption[] = [];

  if (supervisedModels.length > 0) {
    paramOptions.push({
      id: "immitation-model",
      type: "select",
      content: {
        title: "Model",
        options: supervisedModels.map((m) => ({ value: m.id, desc: m.name })),
        default: supervisedModels[0].id,
        value: activeModel?.id ?? supervisedModels[0].id,
        onChange: onSelectModel,
        testId: "immitation-model-selector",
      },
    });
  }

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

  const tabs: ModalTabDefinition[] = [
    { id: "parameters", name: "Parameters", options: paramOptions },
  ];

  const gameOptions = buildGameSettingOptions(gameConfig, draft, onChange);
  if (gameOptions.length > 0) {
    tabs.push({ id: "game", name: "Game Config", options: gameOptions });
  }

  tabs.push(
    {
      id: "features",
      name: "Features",
      options: [
        {
          id: "features-editor",
          type: "custom",
          content: {
            node: createElement(FeaturesTabEditor, {
              features: draft.features,
              knownVars,
              onChange: (features) => onChange({ ...draft, features }),
            }),
          },
        },
      ],
    },
    { id: "actions", name: "Actions", options: actionOptions }
  );

  return tabs;
}
