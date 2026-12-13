import type { ModalTabDefinition } from "@/types/modalOptions";
import type { RLConfigTabContext } from "@/types/rl";

export function getQConfigTabs({
  draft,
  onChangeDraft,
  config,
}: RLConfigTabContext): ModalTabDefinition[] {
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
            subtitle: "Step size for Q updates",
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
            subtitle: "Future reward discount",
            range: [0, 0.99],
            step: 0.01,
            default: 0.95,
            value: draft.gamma,
            onChange: (val) => onChangeDraft({ ...draft, gamma: val }),
          },
        },
        {
          id: "epsilon-enabled",
          type: "toggle",
          content: {
            title: "Epsilon Exploration (ε)",
            subtitle: "Disable to run greedy policy (ε = 0) without saving",
            default: true,
            value: draft.epsilonEnabled !== false,
            onChange: (checked) => onChangeDraft({ ...draft, epsilonEnabled: checked }),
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
