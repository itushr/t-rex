import { useEffect, useState } from "react";
import { VisualizerModal } from "@/components/actionpanel/VisualizerModal";
import { EpisodeScoreChart } from "@/components/actionpanel/EpisodeScoreChart";
import { QTableContent } from "./QTableContent";
import { useModalStore } from "@/stores/modalStore";
import type { QTableEntry } from "../model/qlearning";
import type { RLInspectModalProps } from "@/types/rl";

const Q_INSPECT_TABS = [
  { id: "score-graph", label: "Score vs Episode" },
  { id: "q-table", label: "Q-Table" },
];

export interface QTableModalProps extends Partial<RLInspectModalProps> {
  isOpen: boolean;
  onClose: () => void;
  entries?: QTableEntry<any>[];
  epsilon?: number;
  actions?: string[];
  stateHeader?: string;
  className?: string;
}

export function QTableModal({
  isOpen, onClose, inspectData, gameId, entries, actions, stateHeader, className,
}: QTableModalProps) {
  const [activeTab, setActiveTab] = useState("score-graph");
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => { if (isOpen) setActiveModal("visualizer"); }, [isOpen, setActiveModal]);

  const resolvedEntries = inspectData?.entries ?? entries ?? [];

  return (
    <VisualizerModal
      isOpen={isOpen} onClose={onClose} tabs={Q_INSPECT_TABS} activeTab={activeTab}
      onTabChange={setActiveTab} gameId={gameId}
      getRecorderSnapshot={inspectData?.getRecorderSnapshot}
      getCurrentStateKey={inspectData?.getCurrentStateKey}
      getLastPrediction={inspectData?.getLastPrediction}
      pausePerPrediction={inspectData?.pausePerPrediction}
      setPausePerPrediction={inspectData?.setPausePerPrediction}
      className={className}
      zIndex={activeModal === "visualizer" ? 42 : 40}
      onFocusModal={() => setActiveModal("visualizer")}
    >
      {activeTab === "score-graph" ? (
        <EpisodeScoreChart
          scoreHistory={inspectData?.scoreHistory}
          scoreLabel={inspectData?.scoreLabel}
        />
      ) : (
        <QTableContent entries={resolvedEntries} actions={actions} stateHeader={stateHeader} />
      )}
    </VisualizerModal>
  );
}

export default QTableModal;
