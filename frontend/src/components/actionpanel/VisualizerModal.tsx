import { ReactNode, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { ActionPanelModal } from "./ActionPanelModal";
import { EpisodeScoreChart } from "./EpisodeScoreChart";
import { GameStateContent } from "./GameStateContent";
import type { TabItem } from "./TabsDropdown";
import { getGameDefinition } from "@/constants/games";
import { getModelDefinition } from "@/constants/models";
import { useModalStore } from "@/stores/modalStore";
import { getModalTabId, type ModalTabDefinition } from "@/types/modalOptions";
import type { RLInspectData, RLStepPrediction } from "@/types/rl";

export interface VisualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  modelId?: string;
  gameId?: string;
  inspectData?: RLInspectData;
  actions?: string[];
  stateHeader?: string;
  optionTabs?: ModalTabDefinition[];
  tabs?: TabItem[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  getRecorderSnapshot?: () => Record<string, any> | null;
  getCurrentStateKey?: () => string | null;
  getLastPrediction?: () => RLStepPrediction | null;
  pausePerPrediction?: boolean;
  setPausePerPrediction?: (enabled: boolean) => void;
  maxWidth?: string;
  className?: string;
  children?: ReactNode;
  zIndex?: number;
  onFocusModal?: () => void;
}

export function VisualizerModal({
  isOpen,
  onClose,
  modelId,
  gameId,
  inspectData,
  actions,
  stateHeader,
  optionTabs,
  tabs,
  activeTab: controlledActiveTab,
  onTabChange,
  getRecorderSnapshot,
  getCurrentStateKey,
  getLastPrediction,
  pausePerPrediction,
  setPausePerPrediction,
  maxWidth = "max-w-2xl",
  className,
  children,
  zIndex,
  onFocusModal,
}: VisualizerModalProps) {
  const gameDef = gameId ? getGameDefinition(gameId) : undefined;
  const modelDef = modelId ? getModelDefinition(modelId) : undefined;
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  // Subscribe to reactive game visualizer stores (e.g. Pac-Man path overlay toggles)
  const [vizTick, setVizTick] = useState(0);
  useEffect(() => {
    if (!isOpen || !gameDef?.subscribeVisualizer) return;
    return gameDef.subscribeVisualizer(() => setVizTick((t) => t + 1));
  }, [isOpen, gameDef]);

  useEffect(() => {
    if (isOpen && onFocusModal === undefined) {
      setActiveModal("visualizer");
    }
  }, [isOpen, onFocusModal, setActiveModal]);

  const resolvedGetSnapshot = getRecorderSnapshot ?? inspectData?.getRecorderSnapshot;
  const resolvedGetCurrentStateKey = getCurrentStateKey ?? inspectData?.getCurrentStateKey;
  const resolvedGetLastPrediction = getLastPrediction ?? inspectData?.getLastPrediction;
  const resolvedPausePerPrediction = pausePerPrediction ?? inspectData?.pausePerPrediction;
  const resolvedSetPausePerPrediction = setPausePerPrediction ?? inspectData?.setPausePerPrediction;

  const resolvedOptionTabs = useMemo<ModalTabDefinition[]>(() => {
    // Re-evaluate when reactive game visualizer store updates
    void vizTick;
    const list: ModalTabDefinition[] = [];

    if (optionTabs && optionTabs.length > 0) {
      list.push(...optionTabs);
    } else if (modelDef?.getVisualizerTabs && inspectData) {
      list.push({
        id: "score-graph",
        name: "Score vs Episode",
        options: [
          {
            id: "score-chart",
            type: "custom",
            content: {
              node: (
                <EpisodeScoreChart
                  scoreHistory={inspectData.scoreHistory}
                  scoreLabel={inspectData.scoreLabel}
                />
              ),
            },
          },
        ],
      });
      list.push(
        ...modelDef.getVisualizerTabs({
          inspectData,
          actions,
          stateHeader,
        })
      );
    } else if (tabs && tabs.length > 0) {
      // Legacy fallback when custom tabs + children are passed directly
      for (const t of tabs) {
        list.push({
          id: t.id,
          name: t.label,
          options: [{ id: `legacy-${t.id}`, type: "custom", content: { node: children } }],
        });
      }
    }

    if (gameDef) {
      list.push({
        id: "game-state",
        name: "Game State",
        options: [
          {
            id: "game-state-content",
            type: "custom",
            content: {
              node: (
                <GameStateContent
                  gameId={gameDef.id}
                  isOpen={isOpen}
                  getSnapshot={resolvedGetSnapshot}
                  getCurrentStateKey={resolvedGetCurrentStateKey}
                  getLastPrediction={resolvedGetLastPrediction}
                  pausePerPrediction={resolvedPausePerPrediction}
                  setPausePerPrediction={resolvedSetPausePerPrediction}
                />
              ),
            },
          },
        ],
      });
    }

    if (gameDef?.getVisualizerTabs) {
      list.push(...gameDef.getVisualizerTabs());
    }

    return list;
  }, [
    vizTick,
    optionTabs,
    modelDef,
    inspectData,
    actions,
    stateHeader,
    tabs,
    children,
    gameDef,
    isOpen,
    resolvedGetSnapshot,
    resolvedGetCurrentStateKey,
    resolvedGetLastPrediction,
    resolvedPausePerPrediction,
    resolvedSetPausePerPrediction,
  ]);

  const [internalActiveTab, setInternalActiveTab] = useState<string>(() =>
    resolvedOptionTabs[0] ? getModalTabId(resolvedOptionTabs[0]) : "score-graph"
  );

  const activeTab = controlledActiveTab ?? internalActiveTab;
  const handleTabChange = (nextId: string) => {
    if (controlledActiveTab === undefined) setInternalActiveTab(nextId);
    onTabChange?.(nextId);
  };

  useEffect(() => {
    if (
      resolvedOptionTabs.length > 0 &&
      !resolvedOptionTabs.some((t) => getModalTabId(t) === activeTab)
    ) {
      const firstId = getModalTabId(resolvedOptionTabs[0]);
      if (controlledActiveTab === undefined) setInternalActiveTab(firstId);
      onTabChange?.(firstId);
    }
  }, [resolvedOptionTabs, activeTab, controlledActiveTab, onTabChange]);

  const resolvedZIndex = zIndex ?? (activeModal === "visualizer" ? 42 : 40);
  const resolvedFocus = onFocusModal ?? (() => setActiveModal("visualizer"));

  return (
    <ActionPanelModal
      isOpen={isOpen}
      onClose={onClose}
      optionTabs={resolvedOptionTabs}
      activeTab={activeTab}
      onTabChange={handleTabChange}
      maxWidth={maxWidth}
      contentMaxHeight="max-h-80"
      className={className}
      zIndex={resolvedZIndex}
      onFocusModal={resolvedFocus}
      headerActions={
        <button
          type="button"
          onClick={onClose}
          title="Close"
          className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
        >
          <X className="size-4" />
        </button>
      }
    />
  );
}

export default VisualizerModal;
