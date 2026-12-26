import { useEffect, useMemo, useRef, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { ActionPanelModal } from "../../components/actionpanel/ActionPanelModal";
import { getGameRLState } from "../../components/modules/gameLoader";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { getDefaultModelParams, resolveModel } from "../../components/modules/modelLoader";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";
import { useModalStore } from "../../stores/modalStore";
import { getModalTabId } from "../../types/modalOptions";
import { buildReinforcementConfigTabs } from "./buildConfigTabs";
import { buildDefaultReinforcementConfig, validateReinforcementConfig, type ReinforcementConfigState } from "./configTypes";
import { stateSpecToDrafts } from "./stateTypes";

interface ReinforcementConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ReinforcementConfigState;
  onApply: (next: ReinforcementConfigState) => string | null;
  modelConfig: ModuleModelConfig | undefined;
  gameConfig: ModuleGameConfig | undefined;
  knownVars?: ReadonlySet<string>;
}

const BTN_CLS = "p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer";

export function ReinforcementConfigModal({
  isOpen, onClose, config, onApply, modelConfig, gameConfig, knownVars,
}: ReinforcementConfigModalProps) {
  const [draft, setDraft] = useState<ReinforcementConfigState>(config);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("parameters");
  const containerRef = useRef<HTMLDivElement>(null);
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(config);
    setError(null);
    setActiveModal("config");
  }, [isOpen, config, setActiveModal]);

  const handleSelectModel = (nextModelId: string) => {
    const nextModel = resolveModel(nextModelId, "reinforcement");
    setError(null);
    setDraft((prev) => {
      const prevModel = resolveModel(prev.modelId, "reinforcement") ?? modelConfig;
      const prevStateType = prevModel?.stateType ?? "discrete";
      const nextStateType = nextModel?.stateType ?? "discrete";
      const nextStates =
        nextStateType !== prevStateType
          ? stateSpecToDrafts(getGameRLState(gameConfig, nextStateType))
          : prev.states;
      return {
        ...prev,
        modelId: nextModel?.id ?? nextModelId,
        params: getDefaultModelParams(nextModel),
        states: nextStates,
      };
    });
  };

  const optionTabs = useMemo(
    () => buildReinforcementConfigTabs(draft, (n) => { setError(null); setDraft(n); }, handleSelectModel, modelConfig, gameConfig, knownVars),
    [draft, modelConfig, gameConfig, knownVars]
  );

  useEffect(() => {
    if (optionTabs.length > 0 && !optionTabs.some((t) => getModalTabId(t) === activeTab)) {
      setActiveTab(getModalTabId(optionTabs[0]));
    }
  }, [optionTabs, activeTab]);

  const handleApply = () => {
    const hasInvalid = Boolean(containerRef.current?.querySelector('[aria-invalid="true"]'));
    const activeModel = resolveModel(draft.modelId, "reinforcement") ?? modelConfig;
    const err = hasInvalid
      ? "Fix invalid values before applying"
      : validateReinforcementConfig(draft, activeModel, gameConfig, knownVars);
    if (err) return void setError(err);
    const applyErr = onApply(draft);
    if (applyErr) return void setError(applyErr);
    setError(null);
    onClose();
  };

  const handleReset = () => {
    const activeModel = resolveModel(draft.modelId, "reinforcement") ?? modelConfig;
    setError(null);
    setDraft(buildDefaultReinforcementConfig(activeModel, gameConfig));
  };

  return (
    <div ref={containerRef}>
      <ActionPanelModal
        isOpen={isOpen} onClose={onClose} optionTabs={optionTabs} activeTab={activeTab}
        onTabChange={setActiveTab} maxWidth="max-w-md" contentMaxHeight="max-h-64"
        zIndex={activeModal === "config" ? 42 : 40} onFocusModal={() => setActiveModal("config")}
        headerActions={
          <>
            <button type="button" onClick={handleApply} title="Apply" className={BTN_CLS}><Check className="size-4" /></button>
            <button type="button" onClick={handleReset} title="Reset" className={BTN_CLS}><RotateCcw className="size-4" /></button>
            <button type="button" onClick={onClose} title="Close" className={BTN_CLS}><X className="size-4" /></button>
          </>
        }
      />
      {isOpen && error && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 px-3 py-1 rounded-full bg-red-950/90 border border-red-800 text-red-200 text-xs">{error}</div>
      )}
    </div>
  );
}
