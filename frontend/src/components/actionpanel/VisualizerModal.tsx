import { ReactNode } from "react";
import { X } from "lucide-react";
import { ActionPanelModal } from "./ActionPanelModal";
import type { TabItem } from "./TabsDropdown";

export interface VisualizerModalProps {
  isOpen: boolean; onClose: () => void; tabs?: TabItem[]; activeTab?: string;
  onTabChange?: (id: string) => void; maxWidth?: string; className?: string;
  children: ReactNode; zIndex?: number; onFocusModal?: () => void;
}

export function VisualizerModal({
  isOpen, onClose, tabs = [{ id: "q-table", label: "Q-Table" }],
  activeTab = "q-table", onTabChange, maxWidth = "max-w-2xl", className, children,
  zIndex, onFocusModal,
}: VisualizerModalProps) {
  return (
    <ActionPanelModal
      isOpen={isOpen} onClose={onClose} tabs={tabs} activeTab={activeTab}
      onTabChange={onTabChange} maxWidth={maxWidth} className={className}
      zIndex={zIndex} onFocusModal={onFocusModal}
      headerActions={
        <button type="button" onClick={onClose} title="Close" className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer">
          <X className="size-4" />
        </button>
      }
    >
      {children}
    </ActionPanelModal>
  );
}

export default VisualizerModal;
