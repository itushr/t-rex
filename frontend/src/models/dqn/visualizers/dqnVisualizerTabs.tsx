import type { ModalTabDefinition } from "@/types/modalOptions";
import type { RLVisualizerTabContext } from "@/types/rl";
import { DQNInspectContent } from "./DQNInspectContent";

export function getDQNVisualizerTabs({
  inspectData,
  actions,
  stateHeader,
}: RLVisualizerTabContext): ModalTabDefinition[] {
  const entries = inspectData?.entries ?? [];
  const telemetry = inspectData?.telemetry;

  return [
    {
      id: "q-values",
      name: "Network Q-Values",
      options: [
        {
          id: "dqn-q-values",
          type: "custom",
          content: {
            node: (
              <DQNInspectContent
                entries={entries}
                telemetry={telemetry}
                actions={actions}
                stateHeader={stateHeader}
                activeTab="q-values"
              />
            ),
          },
        },
      ],
    },
    {
      id: "architecture",
      name: "Neural Net",
      options: [
        {
          id: "dqn-architecture",
          type: "custom",
          content: {
            node: (
              <DQNInspectContent
                entries={entries}
                telemetry={telemetry}
                actions={actions}
                stateHeader={stateHeader}
                activeTab="architecture"
              />
            ),
          },
        },
      ],
    },
  ];
}
