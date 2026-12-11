import { useEffect, useState } from "react";
import { VisualizerModal } from "@/components/actionpanel/VisualizerModal";
import { EpisodeScoreChart } from "@/components/actionpanel/EpisodeScoreChart";
import { useModalStore } from "@/stores/modalStore";
import type { RLInspectModalProps } from "@/types/rl";
import { DQNInspectContent } from "./DQNInspectContent";

const DQN_INSPECT_TABS = [
  { id: "score-graph", label: "Score vs Episode" },
  { id: "q-values", label: "Network Q-Values" },
  { id: "architecture", label: "Neural Net" },
];

export function DQNInspectModal({
  isOpen,
  onClose,
  inspectData,
  gameId,
  actions,
  stateHeader,
  className,
}: RLInspectModalProps) {
  const [activeTab, setActiveTab] = useState("score-graph");
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => {
    if (isOpen) setActiveModal("visualizer");
  }, [isOpen, setActiveModal]);

  return (
    <VisualizerModal
      isOpen={isOpen}
      onClose={onClose}
      tabs={DQN_INSPECT_TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      gameId={gameId}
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
        <DQNInspectContent
          entries={inspectData?.entries ?? []}
          telemetry={inspectData?.telemetry}
          actions={actions}
          stateHeader={stateHeader}
          activeTab={activeTab}
        />
      )}
    </VisualizerModal>
  );
}

export default DQNInspectModal;
