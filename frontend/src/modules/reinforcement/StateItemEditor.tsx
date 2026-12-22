import { ChevronDown, Trash2 } from "lucide-react";
import { Switch } from "../../components/ui/switch";
import { StateDiscreteEditor } from "./StateDiscreteEditor";
import type { StateEntryDraft } from "./stateTypes";

interface StateItemEditorProps {
  entry: StateEntryDraft;
  expanded: boolean;
  error?: string;
  onToggleExpand: () => void;
  onChange: (next: StateEntryDraft) => void;
  onDelete: () => void;
}

const INPUT_CLS =
  "bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded px-2 py-1 font-mono text-[11px] text-white outline-none";

export function StateItemEditor({
  entry, expanded, error, onToggleExpand, onChange, onDelete,
}: StateItemEditorProps) {
  const hasError = Boolean(error);

  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Switch
            size="sm"
            checked={entry.enabled}
            onCheckedChange={(enabled) => onChange({ ...entry, enabled })}
            className="cursor-pointer data-[state=checked]:bg-white data-[state=unchecked]:bg-neutral-700 [&_[data-slot=switch-thumb]]:bg-neutral-950"
          />
          <button type="button" onClick={onToggleExpand} className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
            <span className={`font-mono text-xs truncate ${hasError ? "text-red-400" : entry.enabled ? "text-white" : "text-neutral-500"}`}>
              {entry.key.trim() || "(unnamed)"}
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-neutral-900 text-neutral-400 border border-neutral-800 shrink-0">
              {entry.mode}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button type="button" title="Delete state" onClick={onDelete} className="p-1 text-neutral-500 hover:text-red-400 cursor-pointer">
            <Trash2 className="size-3.5" />
          </button>
          <button type="button" title={expanded ? "Collapse" : "Edit state"} onClick={onToggleExpand} className="p-1 text-neutral-400 hover:text-white cursor-pointer">
            <ChevronDown className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      {!expanded && hasError && <p className="mt-1 text-[11px] text-red-400 font-mono truncate">{error}</p>}

      {expanded && (
        <div className="mt-2.5 pl-1 space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text" value={entry.key} placeholder="state_key" aria-invalid={hasError}
              onChange={(e) => onChange({ ...entry, key: e.target.value })}
              className={`${INPUT_CLS} flex-1 min-w-0 ${hasError ? "border-red-700" : ""}`}
            />
            <div className="flex rounded bg-neutral-900 border border-neutral-800 p-0.5 shrink-0 text-[10px] font-mono">
              {(["expr", "discrete"] as const).map((m) => (
                <button
                  key={m} type="button" onClick={() => onChange({ ...entry, mode: m })}
                  className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${entry.mode === m ? "bg-neutral-700 text-white" : "text-neutral-400 hover:text-white"}`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {entry.mode === "expr" ? (
            <input
              type="text" value={entry.expr} placeholder="expression (e.g. floor(speed))" aria-invalid={hasError}
              onChange={(e) => onChange({ ...entry, expr: e.target.value })}
              className={`${INPUT_CLS} w-full ${hasError ? "border-red-700" : ""}`}
            />
          ) : (
            <StateDiscreteEditor
              cases={entry.cases} defaultValue={entry.defaultValue}
              onChangeCases={(cases) => onChange({ ...entry, cases })}
              onChangeDefault={(defaultValue) => onChange({ ...entry, defaultValue })}
            />
          )}
          {hasError && <p className="text-[11px] text-red-400 font-mono">{error}</p>}
        </div>
      )}
    </div>
  );
}
