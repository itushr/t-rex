import { VisualizerModal } from "@/components/actionpanel/VisualizerModal";
import { QTableContent } from "./QTableContent";
import type { QTableEntry } from "@/types/rl";

export interface QTableModalProps {
  isOpen: boolean; onClose: () => void; entries: QTableEntry<any>[];
  epsilon?: number; actions?: string[]; stateHeader?: string;
  className?: string; zIndex?: number; onFocusModal?: () => void;
}

export function QTableModal({
  isOpen, onClose, entries, actions, stateHeader, className, zIndex, onFocusModal,
}: QTableModalProps) {
  return (
    <VisualizerModal
      isOpen={isOpen} onClose={onClose} className={className}
      zIndex={zIndex} onFocusModal={onFocusModal}
    >
      <QTableContent entries={entries} actions={actions} stateHeader={stateHeader} />
    </VisualizerModal>
  );
}

export default QTableModal;
