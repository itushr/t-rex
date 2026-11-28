import { ReactNode, useState, useRef, useEffect, PointerEvent } from "react";
import { X } from "lucide-react";

export interface ActionPanelModalProps {
  isOpen: boolean; onClose: () => void; title: string;
  icon?: ReactNode; headerRight?: ReactNode; maxWidth?: string;
  overlayClassName?: string; className?: string; children: ReactNode; footer?: ReactNode;
}

function DragGrip({ onPointerDown }: { onPointerDown: (e: PointerEvent) => void }) {
  return (
    <div
      onPointerDown={onPointerDown}
      className="grid grid-cols-2 gap-1 p-1 -ml-1 text-neutral-400 hover:text-white cursor-grab active:cursor-grabbing select-none touch-none rounded hover:bg-neutral-800 transition-colors"
      title="Drag to move"
    >
      <div className="size-1 rounded-full bg-current" />
      <div className="size-1 rounded-full bg-current" />
      <div className="size-1 rounded-full bg-current" />
      <div className="size-1 rounded-full bg-current" />
    </div>
  );
}

export function ActionPanelModal({
  isOpen, onClose, title, icon, headerRight,
  maxWidth = "max-w-md", className, children, footer,
}: ActionPanelModalProps) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null), offsetRef = useRef({ x: 0, y: 0 });

  useEffect(() => { if (isOpen) setPos(null); }, [isOpen]);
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

  const boxCard = className ?? "bg-[#0f0f11] text-white border border-neutral-800 rounded-3xl shadow-2xl overflow-hidden";
  const posStyle = pos ? { position: "fixed" as const, left: `${pos.x}px`, top: `${pos.y}px`, zIndex: 40, transform: "none", bottom: "auto" } : undefined;
  const containerClass = pos ? `fixed z-40 w-full ${maxWidth} pointer-events-auto` : `fixed bottom-28 left-1/2 -translate-x-1/2 z-40 w-full ${maxWidth} pointer-events-auto`;

  return (
    <div ref={cardRef} style={posStyle} className={containerClass}>
      <div className={boxCard}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800 select-none">
          <div className="flex items-center gap-2">
            <DragGrip onPointerDown={onPointerDown} />
            {icon}
            <h3 className="font-semibold text-sm tracking-wide">{title}</h3>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono text-neutral-400">
            {headerRight}
            <button type="button" onClick={onClose} className="p-1 text-neutral-400 hover:text-white cursor-pointer"><X className="size-4" /></button>
          </div>
        </div>
        <div>{children}</div>
        {footer && <div className="border-t border-neutral-800 bg-[#09090b]">{footer}</div>}
      </div>
    </div>
  );
}

export default ActionPanelModal;
