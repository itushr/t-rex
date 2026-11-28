import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";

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
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) window.addEventListener("pointerdown", handleOutside);
    return () => window.removeEventListener("pointerdown", handleOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-200 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
      >
        <span>{active?.label ?? "Tab"}</span>
        <ChevronDown className={`size-3 text-neutral-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 py-1 min-w-[120px] bg-[#0f0f11] border border-neutral-800 rounded-lg shadow-xl z-50">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => { onTabChange?.(t.id); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                t.id === active?.id ? "text-white font-medium bg-neutral-800" : "text-neutral-400 hover:text-white hover:bg-neutral-800/50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default TabsDropdown;
