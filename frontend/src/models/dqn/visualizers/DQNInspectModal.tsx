import { useEffect, useState } from "react";
import { VisualizerModal } from "@/components/actionpanel/VisualizerModal";
import { useModalStore } from "@/stores/modalStore";
import type { RLInspectModalProps } from "@/types/rl";
import { DQNInspectContent } from "./DQNInspectContent";

const DQN_INSPECT_TABS = [
  { id: "q-values", label: "Network Q-Values" },
  { id: "architecture", label: "Neural Net" },
];

export function DQNInspectModal({
  isOpen,
  onClose,
  inspectData,
  actions,
  stateHeader,
  className,
}: RLInspectModalProps) {
  const [activeTab, setActiveTab] = useState("q-values");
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
      className={className}
      zIndex={activeModal === "visualizer" ? 42 : 40}
      onFocusModal={() => setActiveModal("visualizer")}
    >
      <DQNInspectContent
        entries={inspectData?.entries ?? []}
        telemetry={inspectData?.telemetry}
        actions={actions}
        stateHeader={stateHeader}
        activeTab={activeTab}
      />
    </VisualizerModal>
  );
}

export default DQNInspectModal;
