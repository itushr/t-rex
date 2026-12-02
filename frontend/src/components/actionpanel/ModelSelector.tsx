import { useState, useRef, useEffect } from "react";
import { BrainCircuit, Check, ChevronDown } from "lucide-react";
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
        aria-label="Select RL Model"
        data-testid="rl-model-selector"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
          open
            ? "bg-neutral-800 border-neutral-600 text-white"
            : "bg-neutral-950/90 border-border/25 text-neutral-200 hover:text-white hover:bg-neutral-900 hover:border-neutral-600"
        }`}
      >
        <BrainCircuit strokeWidth={1.75} className="size-3.5 text-neutral-300 shrink-0" />
        <span className="font-medium tracking-tight">{activeModel.name}</span>
        <ChevronDown
          className={`size-3.5 text-neutral-400 transition-transform duration-150 ${
            open ? "rotate-180 text-white" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Reinforcement Learning Models"
          className="absolute bottom-full left-0 mb-3 min-w-[215px] p-1.5 bg-[#0f0f11]/95 backdrop-blur-md border border-neutral-800 rounded-2xl shadow-2xl z-50"
        >
          <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-neutral-500">
            RL Model
          </div>
          <div className="space-y-0.5 mt-0.5">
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
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-neutral-800/90 text-white"
                      : "text-neutral-300 hover:text-white hover:bg-neutral-800/50"
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-mono font-medium truncate">{m.name}</span>
                    <span className="text-[10px] font-mono text-neutral-400 capitalize">
                      {m.category}
                    </span>
                  </div>
                  {isSelected && <Check className="size-3.5 text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default ModelSelector;
