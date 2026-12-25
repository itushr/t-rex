import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { validateFeatureEntries, type FeatureEntryDraft } from "./featureTypes";

interface FeaturesTabEditorProps {
  features: FeatureEntryDraft[];
  knownVars?: ReadonlySet<string>;
  onChange: (next: FeatureEntryDraft[]) => void;
}

export function FeaturesTabEditor({
  features,
  knownVars,
  onChange,
}: FeaturesTabEditorProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showVars, setShowVars] = useState(false);

  const validation = useMemo(
    () => validateFeatureEntries(features, knownVars),
    [features, knownVars]
  );
  const varList = useMemo(
    () => (knownVars ? Array.from(knownVars).sort() : []),
    [knownVars]
  );

  const handleAdd = () => {
    const id = `feat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: FeatureEntryDraft = {
      id,
      key: `feature_${features.length + 1}`,
      expr: varList[0] ?? "",
      enabled: true,
    };
    onChange([...features, next]);
    setExpandedId(id);
  };

  const handleUpdate = (id: string, patch: Partial<FeatureEntryDraft>) => {
    onChange(features.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleDelete = (id: string) => {
    onChange(features.filter((f) => f.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  return (
    <div className="px-5 py-3 max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-accent/50 text-xs">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-800">
        <button
          type="button"
          onClick={() => setShowVars((v) => !v)}
          className="text-[11px] font-mono text-neutral-400 hover:text-white cursor-pointer"
        >
          {showVars ? "Hide variables" : `Variables (${varList.length})`}
        </button>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 text-[11px] font-mono text-white hover:underline cursor-pointer"
        >
          <Plus className="size-3.5" /> Add feature
        </button>
      </div>

      {showVars && varList.length > 0 && (
        <div className="py-2 border-b border-neutral-800 flex flex-wrap gap-1">
          {varList.map((v) => (
            <span
              key={v}
              className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 font-mono text-[10px] text-neutral-300"
            >
              {v}
            </span>
          ))}
        </div>
      )}

      {features.length === 0 ? (
        <p className="py-4 text-center text-neutral-500 font-mono text-[11px]">
          No features configured. Click “Add feature” to create one.
        </p>
      ) : (
        <div className="divide-y divide-neutral-800">
          {features.map((entry) => {
            const expanded = expandedId === entry.id;
            const err = validation.entryErrors[entry.id];
            return (
              <div key={entry.id} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={entry.enabled}
                      onChange={(e) => handleUpdate(entry.id, { enabled: e.target.checked })}
                      className="accent-white cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedId((cur) => (cur === entry.id ? null : entry.id))}
                      className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer group"
                    >
                      {expanded ? (
                        <ChevronDown className="size-3.5 text-neutral-400 shrink-0" />
                      ) : (
                        <ChevronRight className="size-3.5 text-neutral-400 shrink-0" />
                      )}
                      <span
                        className={`font-mono truncate ${
                          entry.enabled ? "text-white" : "text-neutral-500 line-through"
                        }`}
                      >
                        {entry.key || "(unnamed)"}
                      </span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    title="Remove feature"
                    className="p-1 text-neutral-500 hover:text-red-400 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>

                {expanded && (
                  <div className="mt-2 pl-6 flex flex-col gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-mono text-neutral-400">Name</label>
                      <input
                        type="text"
                        value={entry.key}
                        onChange={(e) => handleUpdate(entry.id, { key: e.target.value })}
                        placeholder="feature_name"
                        className="w-full rounded bg-neutral-900 border border-neutral-800 px-2 py-1 font-mono text-[11px] text-white outline-none focus:border-neutral-600"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-mono text-neutral-400">Expression</label>
                      <input
                        type="text"
                        value={entry.expr}
                        onChange={(e) => handleUpdate(entry.id, { expr: e.target.value })}
                        placeholder="e.g. obstacle1_dist / speed"
                        className="w-full rounded bg-neutral-900 border border-neutral-800 px-2 py-1 font-mono text-[11px] text-white outline-none focus:border-neutral-600"
                      />
                    </div>
                  </div>
                )}

                {err && (
                  <p className="mt-1 pl-6 text-[10px] font-mono text-red-400">{err}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {validation.globalError && Object.keys(validation.entryErrors).length === 0 && (
        <p className="pt-2 text-[11px] text-red-400 font-mono">{validation.globalError}</p>
      )}
    </div>
  );
}
