import { useEffect, useMemo, useState, type RefObject } from "react";
import { X } from "lucide-react";
import { ActionPanelModal } from "../../components/actionpanel/ActionPanelModal";
import { EpisodeScoreChart } from "../../components/actionpanel/EpisodeScoreChart";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import { useModalStore } from "../../stores/modalStore";
import type { ModalTabDefinition } from "../../types/modalOptions";
import { buildGameStateOptions, type FeatureSourceMode } from "./buildGameStateOptions";
import type { EpisodeScorePoint, GameStateSnapshot, StepPredictionSnapshot } from "./visualizerTypes";

interface ReinforcementVisualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameRef: RefObject<WasmGameInstance | null>;
  scoreHistory: EpisodeScorePoint[];
  lastPredictionRef: RefObject<StepPredictionSnapshot | null>;
  pausePerPrediction: boolean;
  onTogglePausePerPrediction: (enabled: boolean) => void;
}

function readSnapshot(
  game: WasmGameInstance | null,
  prediction: StepPredictionSnapshot | null
): GameStateSnapshot | null {
  if (!game) return null;
  try {
    return {
      stateKey: game.stateKey(),
      totalReward: game.totalReward,
      state: { ...game.state },
      features: { ...game.features },
      observations: { ...game.observations },
      prediction,
    };
  } catch {
    return null;
  }
}

export function ReinforcementVisualizerModal({
  isOpen, onClose, gameRef, scoreHistory, lastPredictionRef,
  pausePerPrediction, onTogglePausePerPrediction,
}: ReinforcementVisualizerModalProps) {
  const [activeTab, setActiveTab] = useState("score-graph");
  const [sourceMode, setSourceMode] = useState<FeatureSourceMode>("features");
  const [snapshot, setSnapshot] = useState<GameStateSnapshot | null>(null);
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => {
    if (isOpen) setActiveModal("visualizer");
  }, [isOpen, setActiveModal]);

  useEffect(() => {
    if (!isOpen || activeTab !== "game-state") return;
    const poll = () => setSnapshot(readSnapshot(gameRef.current, lastPredictionRef.current));
    poll();
    const id = window.setInterval(poll, 100);
    return () => window.clearInterval(id);
  }, [isOpen, activeTab, gameRef, lastPredictionRef]);

  const optionTabs = useMemo<ModalTabDefinition[]>(() => [
    {
      id: "score-graph",
      name: "Score vs Episode",
      options: [{ id: "score-chart", type: "custom", content: { node: <EpisodeScoreChart scoreHistory={scoreHistory} /> } }],
    },
    {
      id: "game-state",
      name: "Game State",
      options: buildGameStateOptions({
        snapshot, pausePerPrediction, onTogglePausePerPrediction, sourceMode, onChangeSourceMode: setSourceMode,
      }),
    },
  ], [scoreHistory, snapshot, pausePerPrediction, onTogglePausePerPrediction, sourceMode]);

  return (
    <ActionPanelModal
      isOpen={isOpen}
      onClose={onClose}
      optionTabs={optionTabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      maxWidth={activeTab === "score-graph" ? "max-w-xl" : "max-w-md"}
      contentMaxHeight="max-h-80"
      zIndex={activeModal === "visualizer" ? 42 : 40}
      onFocusModal={() => setActiveModal("visualizer")}
      headerActions={
        <button type="button" onClick={onClose} title="Close" className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer">
          <X className="size-4" />
        </button>
      }
    />
  );
}
