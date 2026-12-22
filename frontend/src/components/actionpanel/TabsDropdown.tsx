import { useCallback, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { DropdownPortal } from "./DropdownPortal";

export interface TabItem {
  id: string;
  label: string;
}

export function TabsDropdown({
  tabs, activeTab, onTabChange,
}: {
  tabs: TabItem[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = tabs.find((t) => t.id === activeTab) ?? tabs[0];
  const triggerRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  return (
    <div ref={triggerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 text-sm tracking-wide text-neutral-200 hover:text-white transition-colors cursor-pointer"
      >
        <span>{active?.label ?? "Tab"}</span>
        <ChevronDown className={`size-4 text-neutral-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <DropdownPortal open={open} anchorRef={triggerRef} align="left" role="listbox" ariaLabel="Tabs" onClose={close}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { onTabChange?.(t.id); setOpen(false); }}
            className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
              t.id === active?.id ? "text-white font-medium bg-neutral-800" : "text-neutral-400 hover:text-white hover:bg-neutral-800/50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </DropdownPortal>
    </div>
  );
}

export default TabsDropdown;
