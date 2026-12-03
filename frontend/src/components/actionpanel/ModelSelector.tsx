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
        className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs font-mono transition-colors cursor-pointer whitespace-nowrap ${
          open
            ? "bg-neutral-800 border-neutral-600 text-white"
            : "bg-neutral-900 border-neutral-800 text-neutral-200 hover:text-white hover:bg-neutral-800"
        }`}
      >
        <BrainCircuit strokeWidth={1.75} className="size-3.5 text-neutral-400 shrink-0" />
        <span className="font-medium tracking-tight">{activeModel.name}</span>
        <ChevronDown
          className={`size-3 text-neutral-400 transition-transform duration-150 ${
            open ? "rotate-180 text-white" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Reinforcement Learning Models"
          className="absolute top-full right-0 mt-1.5 min-w-[215px] p-1.5 bg-[#0f0f11] border border-neutral-800 rounded-xl shadow-2xl z-50"
        >
          <div className="space-y-0.5">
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
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-neutral-800 text-white"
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
