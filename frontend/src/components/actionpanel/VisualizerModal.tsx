import { ReactNode, Suspense, useEffect, useMemo } from "react";
import { X } from "lucide-react";
import { ActionPanelModal } from "./ActionPanelModal";
import { GameStateContent } from "./GameStateContent";
import type { TabItem } from "./TabsDropdown";
import { getGameDefinition } from "@/constants/games";
import type { RLStepPrediction } from "@/types/rl";

export interface VisualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tabs?: TabItem[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  gameId?: string;
  getRecorderSnapshot?: () => Record<string, any> | null;
  getCurrentStateKey?: () => string | null;
  getLastPrediction?: () => RLStepPrediction | null;
  pausePerPrediction?: boolean;
  setPausePerPrediction?: (enabled: boolean) => void;
  maxWidth?: string;
  className?: string;
  children: ReactNode;
  zIndex?: number;
  onFocusModal?: () => void;
}

export function VisualizerModal({
  isOpen,
  onClose,
  tabs = [{ id: "q-table", label: "Q-Table" }],
  activeTab = "q-table",
  onTabChange,
  gameId,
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
  const GameVisualizerContent = gameDef?.gameVisualizerComponent;

  const resolvedTabs = useMemo(() => {
    const list = [...tabs];
    if (gameDef) {
      list.push({ id: "game-state", label: "Game State" });
    }
    if (GameVisualizerContent) {
      list.push({ id: "in-game", label: "Game Visualizer" });
    }
    return list;
  }, [tabs, gameDef, GameVisualizerContent]);

  useEffect(() => {
    if (!resolvedTabs.some((t) => t.id === activeTab)) {
      onTabChange?.(resolvedTabs[0]?.id || "q-table");
    }
  }, [resolvedTabs, activeTab, onTabChange]);

  return (
    <ActionPanelModal
      isOpen={isOpen}
      onClose={onClose}
      tabs={resolvedTabs}
      activeTab={activeTab}
      onTabChange={onTabChange}
      maxWidth={maxWidth}
      className={className}
      zIndex={zIndex}
      onFocusModal={onFocusModal}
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
    >
      {activeTab === "game-state" && gameDef ? (
        <GameStateContent
          gameId={gameDef.id}
          isOpen={isOpen}
          getSnapshot={getRecorderSnapshot}
          getCurrentStateKey={getCurrentStateKey}
          getLastPrediction={getLastPrediction}
          pausePerPrediction={pausePerPrediction}
          setPausePerPrediction={setPausePerPrediction}
        />
      ) : activeTab === "in-game" && GameVisualizerContent ? (
        <Suspense fallback={<div className="p-5 text-xs text-neutral-400">Loading visualizer...</div>}>
          <GameVisualizerContent />
        </Suspense>
      ) : (
        children
      )}
    </ActionPanelModal>
  );
}

export default VisualizerModal;
