import { useEffect } from "react";
import { VisualizerModal } from "@/components/actionpanel/VisualizerModal";
import { QTableContent } from "./QTableContent";
import { useModalStore } from "@/stores/modalStore";
import type { QTableEntry } from "../model/qlearning";
import type { RLInspectModalProps } from "@/types/rl";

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
  isOpen, onClose, inspectData, entries, actions, stateHeader, className,
}: QTableModalProps) {
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => { if (isOpen) setActiveModal("visualizer"); }, [isOpen, setActiveModal]);

  const resolvedEntries = inspectData?.entries ?? entries ?? [];

  return (
    <VisualizerModal
      isOpen={isOpen} onClose={onClose} className={className}
      zIndex={activeModal === "visualizer" ? 42 : 40}
      onFocusModal={() => setActiveModal("visualizer")}
    >
      <QTableContent entries={resolvedEntries} actions={actions} stateHeader={stateHeader} />
    </VisualizerModal>
  );
}

export default QTableModal;
