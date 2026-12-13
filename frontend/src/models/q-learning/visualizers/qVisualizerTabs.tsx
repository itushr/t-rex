import type { ModalTabDefinition } from "@/types/modalOptions";
import type { RLVisualizerTabContext } from "@/types/rl";
import { QTableContent } from "./QTableContent";

export function getQVisualizerTabs({
  inspectData,
  actions,
  stateHeader,
}: RLVisualizerTabContext): ModalTabDefinition[] {
  const entries = inspectData?.entries ?? [];

  return [
    {
      id: "q-table",
      name: "Q-Table",
      options: [
        {
          id: "q-table-content",
          type: "custom",
          content: {
            node: (
              <QTableContent
                entries={entries}
                actions={actions}
                stateHeader={stateHeader}
              />
            ),
          },
        },
      ],
    },
  ];
}
