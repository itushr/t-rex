import { Plus, X } from "lucide-react";
import type { StateDiscreteRuleDraft } from "./stateTypes";

interface StateDiscreteEditorProps {
  cases: StateDiscreteRuleDraft[];
  defaultValue: string;
  onChangeCases: (next: StateDiscreteRuleDraft[]) => void;
  onChangeDefault: (val: string) => void;
}

const INPUT_CLS =
  "bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded px-2 py-1 font-mono text-[11px] text-white outline-none";

export function StateDiscreteEditor({
  cases,
  defaultValue,
  onChangeCases,
  onChangeDefault,
}: StateDiscreteEditorProps) {
  const updateCase = (idx: number, patch: Partial<StateDiscreteRuleDraft>) => {
    onChangeCases(cases.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const removeCase = (idx: number) => {
    onChangeCases(cases.filter((_, i) => i !== idx));
  };

  const addCase = () => {
    onChangeCases([...cases, { when: "", value: "" }]);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
        <span>Cases (when → value)</span>
        <button
          type="button"
          onClick={addCase}
          className="inline-flex items-center gap-0.5 text-neutral-300 hover:text-white cursor-pointer"
        >
          <Plus className="size-3" /> Add case
        </button>
      </div>

      {cases.map((c, idx) => (
        <div key={idx} className="flex items-center gap-1.5">
          <input
            type="text"
            value={c.when}
            placeholder="condition (e.g. speed > 10)"
            onChange={(e) => updateCase(idx, { when: e.target.value })}
            className={`${INPUT_CLS} flex-1 min-w-0`}
          />
          <span className="text-neutral-500 text-[10px]">→</span>
          <input
            type="text"
            value={c.value}
            placeholder="bucket"
            onChange={(e) => updateCase(idx, { value: e.target.value })}
            className={`${INPUT_CLS} w-20 shrink-0`}
          />
          <button
            type="button"
            title="Remove case"
            onClick={() => removeCase(idx)}
            className="p-1 text-neutral-500 hover:text-red-400 cursor-pointer shrink-0"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}

      <div className="flex items-center gap-2 pt-0.5">
        <span className="text-[10px] font-mono text-neutral-400 shrink-0">Default</span>
        <input
          type="text"
          value={defaultValue}
          placeholder="default value"
          onChange={(e) => onChangeDefault(e.target.value)}
          className={`${INPUT_CLS} flex-1 min-w-0`}
        />
      </div>
    </div>
  );
}
