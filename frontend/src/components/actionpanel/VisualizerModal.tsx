import { ReactNode, Suspense, useEffect, useMemo } from "react";
import { X } from "lucide-react";
import { ActionPanelModal } from "./ActionPanelModal";
import type { TabItem } from "./TabsDropdown";
import { getGameDefinition } from "@/constants/games";

export interface VisualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tabs?: TabItem[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  gameId?: string;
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
  maxWidth = "max-w-2xl",
  className,
  children,
  zIndex,
  onFocusModal,
}: VisualizerModalProps) {
  const gameDef = gameId ? getGameDefinition(gameId) : undefined;
  const GameVisualizerContent = gameDef?.gameVisualizerComponent;

  const resolvedTabs = useMemo(() => {
    return GameVisualizerContent
      ? [...tabs, { id: "in-game", label: "Game Visualizer" }]
      : tabs;
  }, [tabs, GameVisualizerContent]);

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
      {activeTab === "in-game" && GameVisualizerContent ? (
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
