import { ReactNode, useState, useRef, useEffect, useMemo, PointerEvent } from "react";
import { TabsDropdown, type TabItem } from "./TabsDropdown";
import { ModalOptionsRenderer } from "./ModalOptionsRenderer";
import { getModalTabId, type ModalTabDefinition } from "@/types/modalOptions";

export interface ActionPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  tabs?: TabItem[];
  optionTabs?: ModalTabDefinition[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  headerActions?: ReactNode;
  maxWidth?: string;
  contentMaxHeight?: string;
  className?: string;
  children?: ReactNode;
  zIndex?: number;
  onFocusModal?: () => void;
}

function DragGrip({ onPointerDown }: { onPointerDown: (e: PointerEvent) => void }) {
  return (
    <div
      onPointerDown={onPointerDown}
      className="grid grid-cols-2 gap-1 text-neutral-400 hover:text-white cursor-grab active:cursor-grabbing select-none touch-none rounded transition-colors"
      title="Drag to move"
    >
      <div className="size-0.5 rounded-full bg-current" />
      <div className="size-0.5 rounded-full bg-current" />
      <div className="size-0.5 rounded-full bg-current" />
      <div className="size-0.5 rounded-full bg-current" />
      <div className="size-0.5 rounded-full bg-current" />
      <div className="size-0.5 rounded-full bg-current" />
    </div>
  );
}

export function ActionPanelModal({
  isOpen,
  onClose,
  tabs,
  optionTabs,
  activeTab,
  onTabChange,
  headerActions,
  maxWidth = "max-w-md",
  contentMaxHeight = "max-h-64",
  className,
  children,
  zIndex = 40,
  onFocusModal,
}: ActionPanelModalProps) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null),
    offsetRef = useRef({ x: 0, y: 0 });

  const resolvedTabs = useMemo<TabItem[] | undefined>(() => {
    if (optionTabs && optionTabs.length > 0) {
      return optionTabs.map((t) => ({ id: getModalTabId(t), label: t.name }));
    }
    return tabs;
  }, [optionTabs, tabs]);

  const activeOptionTab = useMemo(() => {
    if (!optionTabs || optionTabs.length === 0) return undefined;
    return optionTabs.find((t) => getModalTabId(t) === activeTab) ?? optionTabs[0];
  }, [optionTabs, activeTab]);

  useEffect(() => {
    if (isOpen) setPos(null);
  }, [isOpen]);
  if (!isOpen) return null;

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || !cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    offsetRef.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    const onMove = (ev: globalThis.PointerEvent) => {
      setPos({
        x: Math.max(10, Math.min(window.innerWidth - 80, ev.clientX - offsetRef.current.x)),
        y: Math.max(10, Math.min(window.innerHeight - 80, ev.clientY - offsetRef.current.y)),
      });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const boxCard =
    className ??
    "bg-[#0f0f11] text-white [corner-shape:squircle] border border-neutral-800 rounded-3xl shadow-2xl overflow-hidden";
  const posStyle = {
    position: "fixed" as const,
    left: pos ? `${pos.x}px` : "50%",
    top: pos ? `${pos.y}px` : "auto",
    bottom: pos ? "auto" : "8rem",
    transform: pos ? "none" : "translateX(-50%)",
    zIndex,
  };

  return (
    <div
      ref={cardRef}
      style={posStyle}
      onPointerDownCapture={onFocusModal}
      className={`fixed w-full ${maxWidth} pointer-events-auto`}
    >
      <div className={boxCard}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800 select-none">
          <div className="flex items-center gap-2.5">
            <DragGrip onPointerDown={onPointerDown} />
            {resolvedTabs && resolvedTabs.length > 0 && (
              <TabsDropdown tabs={resolvedTabs} activeTab={activeTab} onTabChange={onTabChange} />
            )}
          </div>
          <div className="flex items-center gap-1">{headerActions}</div>
        </div>
        <div>
          {activeOptionTab ? (
            <ModalOptionsRenderer
              options={activeOptionTab.options}
              maxHeightClass={contentMaxHeight}
            />
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}

export default ActionPanelModal;
