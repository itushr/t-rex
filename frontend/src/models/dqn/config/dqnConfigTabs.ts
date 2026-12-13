import type { ModalOption, ModalTabDefinition } from "@/types/modalOptions";
import type { RLConfigTabContext } from "@/types/rl";

export function getDQNConfigTabs({
  draft,
  onChangeDraft,
  config,
}: RLConfigTabContext): ModalTabDefinition[] {
  const features = config.featureDefs ?? [];
  const states = config.stateDefs ?? [];
  const actions =
    config.availableActions ??
    draft.actions.map((a) => ({ key: a, label: String(a).toUpperCase() }));

  const lr = typeof draft.dqnLr === "number" ? draft.dqnLr : 0.002;
  const batchSize = typeof draft.batchSize === "number" ? draft.batchSize : 32;
  const hiddenUnits = typeof draft.hiddenUnits === "number" ? draft.hiddenUnits : 64;
  const targetSyncSteps = typeof draft.targetSyncSteps === "number" ? draft.targetSyncSteps : 40;
  const epsilonDecay = typeof draft.epsilonDecay === "number" ? draft.epsilonDecay : 0.93;

  const allFeatureIds = features.map((f) => f.id);
  const selectedFeatures =
    Array.isArray(draft.selectedFeatures) && draft.selectedFeatures.length > 0
      ? draft.selectedFeatures
      : allFeatureIds;

  const toggleFeature = (id: string, checked: boolean) => {
    if (!checked && selectedFeatures.length <= 1) return;
    const nextSet = new Set(selectedFeatures);
    if (checked) nextSet.add(id);
    else nextSet.delete(id);
    onChangeDraft({
      ...draft,
      selectedFeatures: allFeatureIds.filter((fid) => nextSet.has(fid)),
    });
  };

  const inputsOptions: ModalOption[] =
    features.length > 0
      ? [
          {
            id: "recorder-inputs-group",
            type: "group",
            content: {
              name: `${selectedFeatures.length} / ${features.length} inputs active`,
              actions:
                selectedFeatures.length < features.length
                  ? [
                      {
                        label: "Select all",
                        onClick: () =>
                          onChangeDraft({ ...draft, selectedFeatures: allFeatureIds }),
                      },
                    ]
                  : undefined,
              content: features.map((f) => ({
                id: `feature-${f.id}`,
                type: "toggle" as const,
                content: {
                  title: f.id,
                  subtitle: f.desc,
                  badge: f.category,
                  default: true,
                  value: selectedFeatures.includes(f.id),
                  onChange: (checked: boolean) => toggleFeature(f.id, checked),
                },
              })),
            },
          },
        ]
      : states.map((s) => ({
          id: `state-${s.key}`,
          type: "toggle" as const,
          content: {
            title: s.label,
            subtitle: s.desc,
            default: true,
            value: true,
            locked: true,
            badge: "Encoded Vector",
          },
        }));

  return [
    {
      id: "parameters",
      name: "Parameters",
      options: [
        {
          id: "dqn-lr",
          type: "number",
          content: {
            title: "Adam Learning Rate (lr)",
            subtitle: "TensorFlow.js optimizer step size",
            range: [0.0001, 0.05],
            step: 0.0005,
            default: 0.002,
            value: lr,
            onChange: (val) => onChangeDraft({ ...draft, dqnLr: val }),
          },
        },
        {
          id: "gamma",
          type: "number",
          content: {
            title: "Discount Factor (γ)",
            subtitle: "Future reward discount",
            range: [0, 0.99],
            step: 0.01,
            default: 0.95,
            value: draft.gamma,
            onChange: (val) => onChangeDraft({ ...draft, gamma: val }),
          },
        },
        {
          id: "batch-size",
          type: "number",
          content: {
            title: "Replay Batch Size",
            subtitle: "Samples per Double-DQN update",
            range: [8, 128],
            step: 8,
            integer: true,
            default: 32,
            value: batchSize,
            onChange: (val) => onChangeDraft({ ...draft, batchSize: val }),
          },
        },
        {
          id: "hidden-units",
          type: "number",
          content: {
            title: "Hidden Units (Dense 1)",
            subtitle: "Rebuilding resets weights",
            range: [16, 256],
            step: 16,
            integer: true,
            default: 64,
            value: hiddenUnits,
            onChange: (val) => onChangeDraft({ ...draft, hiddenUnits: val }),
          },
        },
        {
          id: "target-sync-steps",
          type: "number",
          content: {
            title: "Target Sync Interval",
            subtitle: "Steps between target net copies",
            range: [5, 500],
            step: 5,
            integer: true,
            default: 40,
            value: targetSyncSteps,
            onChange: (val) => onChangeDraft({ ...draft, targetSyncSteps: val }),
          },
        },
        {
          id: "epsilon-decay",
          type: "number",
          content: {
            title: "Epsilon Decay (ε)",
            subtitle: "Per-episode exploration decay",
            range: [0.5, 0.999],
            step: 0.01,
            default: 0.93,
            value: epsilonDecay,
            onChange: (val) => onChangeDraft({ ...draft, epsilonDecay: val }),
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
      id: "inputs",
      name: "Recorder Inputs",
      options: inputsOptions,
    },
  ];
}
