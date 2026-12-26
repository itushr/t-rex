import { useEffect, useMemo, useState, type RefObject } from "react";
import { X } from "lucide-react";
import { ActionPanelModal } from "../../components/actionpanel/ActionPanelModal";
import { EpisodeScoreChart } from "../../components/actionpanel/EpisodeScoreChart";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type { ModuleModelConfig, WasmRLAgentInstance } from "../../components/modules/modelTypes";
import { VisualizerTable } from "../../components/modules/VisualizerTable";
import { useModalStore } from "../../stores/modalStore";
import type { ModalTabDefinition } from "../../types/modalOptions";
import { buildGameStateOptions, type FeatureSourceMode } from "./buildGameStateOptions";
import type { EpisodeScorePoint, GameStateSnapshot, StepPredictionSnapshot } from "./visualizerTypes";

interface ReinforcementVisualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameRef: RefObject<WasmGameInstance | null>;
  agentRef: RefObject<WasmRLAgentInstance | null>;
  modelConfig: ModuleModelConfig | undefined;
  actions: readonly string[];
  scoreHistory: EpisodeScorePoint[];
  lastPredictionRef: RefObject<StepPredictionSnapshot | null>;
  pausePerPrediction: boolean;
  onTogglePausePerPrediction: (enabled: boolean) => void;
}

function readSnapshot(game: WasmGameInstance | null, prediction: StepPredictionSnapshot | null): GameStateSnapshot | null {
  if (!game) return null;
  try {
    return {
      stateKey: game.stateKey(), totalReward: game.totalReward,
      state: { ...game.state }, variables: { ...game.variables }, observations: { ...game.observations }, prediction,
    };
  } catch { return null; }
}

export function ReinforcementVisualizerModal({
  isOpen, onClose, gameRef, agentRef, modelConfig, actions,
  scoreHistory, lastPredictionRef, pausePerPrediction, onTogglePausePerPrediction,
}: ReinforcementVisualizerModalProps) {
  const [activeTab, setActiveTab] = useState("score-graph");
  const [sourceMode, setSourceMode] = useState<FeatureSourceMode>("variables");
  const [snapshot, setSnapshot] = useState<GameStateSnapshot | null>(null);
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => { if (isOpen) setActiveModal("visualizer"); }, [isOpen, setActiveModal]);

  useEffect(() => {
    if (!isOpen || activeTab !== "game-state") return;
    const poll = () => setSnapshot(readSnapshot(gameRef.current, lastPredictionRef.current));
    poll();
    const id = window.setInterval(poll, 100);
    return () => window.clearInterval(id);
  }, [isOpen, activeTab, gameRef, lastPredictionRef]);

  const optionTabs = useMemo<ModalTabDefinition[]>(() => {
    const modelTabs: ModalTabDefinition[] = Object.entries(modelConfig?.visualizer ?? {}).map(([tabId, tab]) => ({
      id: tabId,
      name: tab.tabName,
      options: tab.data.type === "table" ? [{
        id: `viz-${tabId}`,
        type: "custom",
        content: { node: <VisualizerTable agentRef={agentRef} spec={tab.data} columns={actions} isOpen={isOpen && activeTab === tabId} /> },
      }] : [],
    }));
    return [
      { id: "score-graph", name: "Score vs Episode", options: [{ id: "score-chart", type: "custom", content: { node: <EpisodeScoreChart scoreHistory={scoreHistory} /> } }] },
      ...modelTabs,
      { id: "game-state", name: "Game State", options: buildGameStateOptions({ snapshot, pausePerPrediction, onTogglePausePerPrediction, sourceMode, onChangeSourceMode: setSourceMode }) },
    ];
  }, [modelConfig, agentRef, actions, isOpen, activeTab, scoreHistory, snapshot, pausePerPrediction, onTogglePausePerPrediction, sourceMode]);

  useEffect(() => {
    if (!optionTabs.some((t) => t.id === activeTab)) setActiveTab("score-graph");
  }, [optionTabs, activeTab]);

  return (
    <ActionPanelModal
      isOpen={isOpen} onClose={onClose} optionTabs={optionTabs} activeTab={activeTab} onTabChange={setActiveTab}
      maxWidth={activeTab === "game-state" ? "max-w-md" : "max-w-xl"} contentMaxHeight="max-h-80"
      zIndex={activeModal === "visualizer" ? 42 : 40} onFocusModal={() => setActiveModal("visualizer")}
      headerActions={
        <button type="button" onClick={onClose} title="Close" className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer">
          <X className="size-4" />
        </button>
      }
    />
  );
}
