import { useState, useEffect, useMemo } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { ActionPanelModal } from "./ActionPanelModal";
import { getGameDefinition } from "@/constants/games";
import { GLOBAL_MODELS, getModelDefinition, normalizeModelId } from "@/constants/models";
import { useModalStore } from "@/stores/modalStore";
import { getModalTabId, type ModalOption, type ModalTabDefinition } from "@/types/modalOptions";
import type { RLConfig } from "@/types/rl";

export interface RLConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: RLConfig<any>;
  onSave: (config: RLConfig<any>) => void;
  gameId?: string;
  modelId?: string;
  onSelectModel?: (modelId: string) => void;
  className?: string;
}

function buildDefaultConfigTabs(
  draft: RLConfig<any>,
  onChangeDraft: (next: RLConfig<any>) => void,
  config: RLConfig<any>
): ModalTabDefinition[] {
  const states = config.stateDefs ?? [];
  const actions =
    config.availableActions ??
    draft.actions.map((a) => ({ key: a, label: String(a).toUpperCase() }));

  return [
    {
      id: "parameters",
      name: "Parameters",
      options: [
        {
          id: "alpha",
          type: "number",
          content: {
            title: "Learning Rate (α)",
            range: [0.01, 1],
            step: 0.01,
            default: 0.1,
            value: draft.alpha,
            onChange: (val) => onChangeDraft({ ...draft, alpha: val }),
          },
        },
        {
          id: "gamma",
          type: "number",
          content: {
            title: "Discount Factor (γ)",
            range: [0, 0.99],
            step: 0.01,
            default: 0.95,
            value: draft.gamma,
            onChange: (val) => onChangeDraft({ ...draft, gamma: val }),
          },
        },
      ],
    },
    {
      id: "rewards",
      name: "Rewards",
      options: Object.keys(draft.rewards).map((k) => ({
        id: `reward-${k}`,
        type: "number" as const,
        content: {
          title: String(k).replace(/_/g, " "),
          step: "any" as const,
          default: 0,
          value: draft.rewards[k],
          enabled: Boolean(draft.enabledRewards[k]),
          onToggle: (enabled: boolean) =>
            onChangeDraft({
              ...draft,
              enabledRewards: { ...draft.enabledRewards, [k]: enabled },
            }),
          onChange: (val: number) =>
            onChangeDraft({
              ...draft,
              rewards: { ...draft.rewards, [k]: val },
            }),
        },
      })),
    },
    {
      id: "actions",
      name: "Actions",
      options: actions.map((a) => ({
        id: `action-${a.key}`,
        type: "toggle" as const,
        content: {
          title: a.label,
          default: true,
          value: draft.actions.includes(a.key),
          onChange: (checked: boolean) => {
            if (!checked && draft.actions.length <= 1) return;
            const next = checked
              ? [...draft.actions, a.key]
              : draft.actions.filter((x) => x !== a.key);
            onChangeDraft({ ...draft, actions: next });
          },
        },
      })),
    },
    {
      id: "states",
      name: "States",
      options: states.map((s) => ({
        id: `state-${s.key}`,
        type: "toggle" as const,
        content: {
          title: s.label,
          subtitle: s.desc,
          default: true,
          value: true,
          locked: true,
          badge: "Non-editable",
        },
      })),
    },
  ];
}

export function RLConfigModal({
  isOpen,
  onClose,
  config,
  onSave,
  gameId,
  modelId,
  onSelectModel,
  className,
}: RLConfigModalProps) {
  const [draft, setDraft] = useState<RLConfig<any>>(config);
  const gameDef = gameId ? getGameDefinition(gameId) : undefined;
  const modelDef = modelId ? getModelDefinition(modelId) : undefined;

  const optionTabs = useMemo<ModalTabDefinition[]>(() => {
    const modelTabs = modelDef?.getConfigTabs
      ? modelDef.getConfigTabs({ draft, onChangeDraft: setDraft, config })
      : buildDefaultConfigTabs(draft, setDraft, config);

    // Prepend shared RL options (Model selector + Background Training) to the Parameters tab
    const rlModels = GLOBAL_MODELS.filter((m) => m.type === "reinforcement");
    const sharedParamOptions: ModalOption[] = [];

    if (onSelectModel && rlModels.length > 0) {
      const activeModelId = normalizeModelId(modelId);
      sharedParamOptions.push({
        id: "rl-model",
        type: "select",
        content: {
          title: "Model",
          options: rlModels.map((m) => ({ value: m.id, desc: m.name })),
          default: rlModels[0].id,
          value: activeModelId,
          onChange: onSelectModel,
          testId: "rl-model-selector",
        },
      });
    }

    sharedParamOptions.push({
      id: "background-training",
      type: "toggle",
      content: {
        title: "Background Training",
        subtitle: "Keep display paused and train fast without rendering",
        default: false,
        value: Boolean(draft.background),
        onChange: (checked) => setDraft({ ...draft, background: checked }),
      },
    });

    const tabsWithShared = modelTabs.map((tab, idx) => {
      const tabId = getModalTabId(tab);
      if (tabId === "parameters" || (idx === 0 && !modelTabs.some((t) => getModalTabId(t) === "parameters"))) {
        return {
          ...tab,
          options: [...sharedParamOptions, ...tab.options],
        };
      }
      return tab;
    });

    const gameTabs = gameDef?.getConfigTabs
      ? gameDef.getConfigTabs({
          gameConfig: draft.gameConfig ?? gameDef.defaultGameConfig ?? {},
          onChange: (nextGameConfig) => setDraft({ ...draft, gameConfig: nextGameConfig }),
        })
      : [];

    return [...tabsWithShared, ...gameTabs];
  }, [modelDef, gameDef, draft, config, modelId, onSelectModel]);

  const [activeTab, setActiveTab] = useState(() =>
    optionTabs[0] ? getModalTabId(optionTabs[0]) : "parameters"
  );
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  useEffect(() => {
    if (isOpen) setActiveModal("config");
  }, [isOpen, setActiveModal]);

  useEffect(() => {
    if (optionTabs.length > 0 && !optionTabs.some((t) => getModalTabId(t) === activeTab)) {
      setActiveTab(getModalTabId(optionTabs[0]));
    }
  }, [optionTabs, activeTab]);

  const handleApply = () => {
    onSave(draft);
  };
  const handleRefresh = () => {
    setDraft(config);
    onSave(config);
  };
  const handleClose = () => {
    onSave(draft);
    onClose();
  };

  return (
    <ActionPanelModal
      isOpen={isOpen}
      onClose={handleClose}
      optionTabs={optionTabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      maxWidth="max-w-md"
      contentMaxHeight="max-h-64"
      className={className}
      zIndex={activeModal === "config" ? 42 : 40}
      onFocusModal={() => setActiveModal("config")}
      headerActions={
        <>
          <button
            type="button"
            onClick={handleApply}
            title="Apply"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <Check className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            title="Reset"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <RotateCcw className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            title="Close"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </>
      }
    />
  );
}

export default RLConfigModal;
