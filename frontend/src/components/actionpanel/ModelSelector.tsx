import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { GLOBAL_MODELS, normalizeModelId } from "@/constants/models";

interface ModelSelectorProps {
  selectedModel?: string;
  onSelectModel?: (modelId: string) => void;
  allowedModels?: string[];
}

export function ModelSelector({
  selectedModel,
  onSelectModel,
  allowedModels,
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const models = GLOBAL_MODELS.filter((m) =>
    allowedModels ? allowedModels.includes(m.id) : m.type === "reinforcement"
  );

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (models.length === 0) return null;

  const activeId = normalizeModelId(selectedModel);
  const activeModel = models.find((m) => m.id === activeId) ?? models[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select Model"
        data-testid="rl-model-selector"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2 text-xs tracking-wide text-neutral-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
      >
        <span>{activeModel.name}</span>
        <ChevronDown
          className={`size-4 text-neutral-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Models"
          className="absolute top-full right-0 mt-1 py-1 min-w-30 bg-[#0f0f11] border border-neutral-800 rounded-lg shadow-xl z-50"
        >
          {models.map((m) => {
            const isSelected = m.id === activeModel.id;
            return (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectModel?.(m.id);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? "text-white font-medium bg-neutral-800"
                    : "text-neutral-400 hover:text-white hover:bg-neutral-800/50"
                }`}
              >
                {m.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ModelSelector;
