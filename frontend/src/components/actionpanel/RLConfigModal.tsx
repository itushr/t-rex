import { useState, useEffect, useMemo, Suspense } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { ActionPanelModal } from "./ActionPanelModal";
import { ModelSelector } from "./ModelSelector";
import { getGameDefinition } from "@/constants/games";
import { getModelDefinition } from "@/constants/models";
import { useModalStore } from "@/stores/modalStore";
import type { RLConfig, RLConfigContentProps } from "@/types/rl";

export interface RLConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: RLConfig<any>;
  onSave: (config: RLConfig<any>) => void;
  gameId?: string;
  modelId?: string;
  onSelectModel?: (modelId: string) => void;
  className?: string;
}

const DEFAULT_CONFIG_TABS = [
  { id: "parameters", label: "Parameters" },
  { id: "rewards", label: "Rewards" },
  { id: "actions", label: "Actions" },
  { id: "states", label: "States" },
];

function DefaultRLConfigContent({ draft, onChangeDraft, config, activeTab = "parameters" }: RLConfigContentProps) {
  const states = config.stateDefs ?? [];
  const actions = config.availableActions ?? draft.actions.map((a) => ({ key: a, label: String(a).toUpperCase() }));

  return (
    <div className="p-5 max-h-64 overflow-y-auto space-y-2.5 text-xs">
      {activeTab === "parameters" && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <span className="font-mono text-white">Learning Rate (α)</span>
            <input type="number" step="0.01" min="0.01" max="1" value={draft.alpha} onChange={(e) => onChangeDraft({ ...draft, alpha: Math.max(0.01, parseFloat(e.target.value) || 0.01) })} className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white" />
          </div>
          <div className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
            <span className="font-mono text-white">Discount Factor (γ)</span>
            <input type="number" step="0.01" min="0" max="0.99" value={draft.gamma} onChange={(e) => onChangeDraft({ ...draft, gamma: Math.min(0.99, Math.max(0, parseFloat(e.target.value) || 0)) })} className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white" />
          </div>
        </div>
      )}
      {activeTab === "rewards" && Object.keys(draft.rewards).map((k) => (
        <div key={k} className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
          <label className="flex items-center gap-3 cursor-pointer flex-1">
            <input type="checkbox" checked={Boolean(draft.enabledRewards[k])} onChange={() => onChangeDraft({ ...draft, enabledRewards: { ...draft.enabledRewards, [k]: !draft.enabledRewards[k] } })} className="rounded accent-white size-3.5" />
            <span className="font-mono capitalize">{String(k).replace(/_/g, " ")}</span>
          </label>
          <input type="number" step="any" value={draft.rewards[k]} onChange={(e) => onChangeDraft({ ...draft, rewards: { ...draft.rewards, [k]: parseFloat(e.target.value) || 0 } })} className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white" />
        </div>
      ))}
      {activeTab === "actions" && actions.map((a) => (
        <label key={a.key} className="flex items-center gap-3 p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer">
          <input type="checkbox" checked={draft.actions.includes(a.key)} onChange={() => {
            if (draft.actions.includes(a.key) && draft.actions.length <= 1) return;
            const next = draft.actions.includes(a.key) ? draft.actions.filter((x) => x !== a.key) : [...draft.actions, a.key];
            onChangeDraft({ ...draft, actions: next });
          }} className="rounded accent-white size-3.5" />
          <span className="font-mono">{a.label}</span>
        </label>
      ))}
      {activeTab === "states" && states.map((s) => (
        <div key={s.key} className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-900/40 border border-neutral-800/80">
          <div className="flex flex-col gap-0.5"><span className="font-mono font-semibold text-white">{s.label}</span><span className="text-[10px] text-neutral-400">{s.desc}</span></div>
        </div>
      ))}
    </div>
  );
}

export function RLConfigModal({
  isOpen, onClose, config, onSave, gameId, modelId, onSelectModel, className,
}: RLConfigModalProps) {
  const [draft, setDraft] = useState<RLConfig<any>>(config);
  const gameDef = gameId ? getGameDefinition(gameId) : undefined;
  const modelDef = modelId ? getModelDefinition(modelId) : undefined;
  const tabs = useMemo(() => {
    const baseTabs = modelDef?.configTabs ?? DEFAULT_CONFIG_TABS;
    return gameDef?.gameConfigComponent
      ? [...baseTabs, { id: "game_config", label: "Game Config" }]
      : baseTabs;
  }, [modelDef?.configTabs, gameDef?.gameConfigComponent]);
  const [activeTab, setActiveTab] = useState(tabs[0]?.id || "parameters");
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => { setDraft(config); }, [config]);
  useEffect(() => { if (isOpen) setActiveModal("config"); }, [isOpen, setActiveModal]);
  useEffect(() => {
    if (!tabs.some((t) => t.id === activeTab)) {
      setActiveTab(tabs[0]?.id || "parameters");
    }
  }, [tabs, activeTab]);

  const handleApply = () => { onSave(draft); };
  const handleRefresh = () => { setDraft(config); onSave(config); };
  const handleClose = () => { onSave(draft); onClose(); };

  const ConfigContent = modelDef?.configComponent ?? DefaultRLConfigContent;
  const GameConfigContent = gameDef?.gameConfigComponent;

  return (
    <ActionPanelModal
      isOpen={isOpen}
      onClose={handleClose}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      maxWidth="max-w-md"
      className={className}
      zIndex={activeModal === "config" ? 42 : 40}
      onFocusModal={() => setActiveModal("config")}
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
      {onSelectModel && (
        <div className="px-5 pt-4 pb-3 border-b border-neutral-800/70 flex items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-xs text-white">RL Model</span>
            <span className="text-[10px] text-neutral-400">Select active reinforcement algorithm</span>
          </div>
          <ModelSelector selectedModel={modelId} onSelectModel={onSelectModel} />
        </div>
      )}
      {activeTab === "parameters" && (
        <div className="px-5 pt-4 -mb-2">
          <label className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50 text-xs">
            <div className="flex flex-col gap-0.5 pr-3">
              <span className="font-mono text-white">Background Training</span>
              <span className="text-[10px] text-neutral-400">
                Keep display paused and train fast without rendering
              </span>
            </div>
            <input
              type="checkbox"
              checked={Boolean(draft.background)}
              onChange={() => setDraft({ ...draft, background: !draft.background })}
              className="rounded accent-white size-3.5 shrink-0"
            />
          </label>
        </div>
      )}
      <Suspense fallback={<div className="p-5 text-xs text-neutral-400">Loading configuration...</div>}>
        {activeTab === "game_config" && GameConfigContent ? (
          <GameConfigContent
            gameConfig={draft.gameConfig ?? gameDef?.defaultGameConfig ?? {}}
            onChange={(nextGameConfig) => setDraft({ ...draft, gameConfig: nextGameConfig })}
          />
        ) : (
          <ConfigContent draft={draft} onChangeDraft={setDraft} config={config} activeTab={activeTab} />
        )}
      </Suspense>
    </ActionPanelModal>
  );
}

export default RLConfigModal;
