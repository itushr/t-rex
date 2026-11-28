import { useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { ActionPanelModal } from "./ActionPanelModal";
import { QConfigContent } from "@/models/q-learning";
import type { RLConfig } from "@/types/rl";

export interface RLConfigModalProps {
  isOpen: boolean; onClose: () => void; config: RLConfig<any>;
  onSave: (config: RLConfig<any>) => void; className?: string;
  zIndex?: number; onFocusModal?: () => void;
}

const CONFIG_TABS = [
  { id: "parameters", label: "Parameters" },
  { id: "rewards", label: "Rewards" },
  { id: "actions", label: "Actions" },
  { id: "states", label: "States" },
];

export function RLConfigModal({
  isOpen, onClose, config, onSave, className, zIndex, onFocusModal,
}: RLConfigModalProps) {
  const [draft, setDraft] = useState<RLConfig<any>>(config);
  const [activeTab, setActiveTab] = useState("parameters");

  const handleApply = () => { onSave(draft); };
  const handleRefresh = () => { setDraft(config); onSave(config); };
  const handleClose = () => { onSave(draft); onClose(); };

  return (
    <ActionPanelModal
      isOpen={isOpen}
      onClose={handleClose}
      tabs={CONFIG_TABS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      maxWidth="max-w-md"
      className={className}
      zIndex={zIndex}
      onFocusModal={onFocusModal}
      headerActions={
        <>
          <button type="button" onClick={handleApply} title="Apply" className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer">
            <Check className="size-4" />
          </button>
          <button type="button" onClick={handleRefresh} title="Reset" className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer">
            <RotateCcw className="size-4" />
          </button>
          <button type="button" onClick={handleClose} title="Close" className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer">
            <X className="size-4" />
          </button>
        </>
      }
    >
      <QConfigContent draft={draft} onChangeDraft={setDraft} config={config} activeTab={activeTab as any} />
    </ActionPanelModal>
  );
}

export default RLConfigModal;
