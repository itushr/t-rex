import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { StateItemEditor } from "./StateItemEditor";
import type { StateEntryDraft } from "./stateTypes";
import { validateStateEntries } from "./stateValidation";

interface StatesTabEditorProps {
  states: StateEntryDraft[];
  knownVars?: ReadonlySet<string>;
  onChange: (next: StateEntryDraft[]) => void;
}

export function StatesTabEditor({ states, knownVars, onChange }: StatesTabEditorProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showVars, setShowVars] = useState(false);

  const validation = useMemo(() => validateStateEntries(states, knownVars), [states, knownVars]);
  const varList = useMemo(() => (knownVars ? Array.from(knownVars).sort() : []), [knownVars]);

  const handleAdd = () => {
    const id = `state-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: StateEntryDraft = {
      id,
      key: `state_${states.length + 1}`,
      enabled: true,
      mode: "expr",
      expr: varList[0] ?? "",
      cases: [{ when: "", value: "" }],
      defaultValue: "default",
    };
    onChange([...states, next]);
    setExpandedId(id);
  };

  const handleUpdate = (id: string, updated: StateEntryDraft) => onChange(states.map((s) => (s.id === id ? updated : s)));
  const handleDelete = (id: string) => {
    onChange(states.filter((s) => s.id !== id));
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
          <Plus className="size-3.5" /> Add state
        </button>
      </div>

      {showVars && varList.length > 0 && (
        <div className="py-2 border-b border-neutral-800 flex flex-wrap gap-1">
          {varList.map((v) => (
            <span key={v} className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 font-mono text-[10px] text-neutral-300">
              {v}
            </span>
          ))}
        </div>
      )}

      {states.length === 0 ? (
        <p className="py-4 text-center text-neutral-500 font-mono text-[11px]">
          No states configured. Click “Add state” to create one.
        </p>
      ) : (
        <div className="divide-y divide-neutral-800">
          {states.map((entry) => (
            <StateItemEditor
              key={entry.id}
              entry={entry}
              expanded={expandedId === entry.id}
              error={validation.entryErrors[entry.id]}
              onToggleExpand={() => setExpandedId((cur) => (cur === entry.id ? null : entry.id))}
              onChange={(updated) => handleUpdate(entry.id, updated)}
              onDelete={() => handleDelete(entry.id)}
            />
          ))}
        </div>
      )}

      {validation.globalError && Object.keys(validation.entryErrors).length === 0 && (
        <p className="pt-2 text-[11px] text-red-400 font-mono">{validation.globalError}</p>
      )}
    </div>
  );
}
