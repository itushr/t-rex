import { OptionRow } from "../components/OptionRow";
import { normalizeOptionKey } from "../challengeState";
import type { SolutionOption } from "../types";

interface ActionsTabProps {
  options: SolutionOption[];
  values: Record<string, boolean>;
  readOnly: boolean;
  onChange: (key: string, next: boolean) => void;
}

export function ActionsTab({
  options,
  values,
  readOnly,
  onChange,
}: ActionsTabProps) {
  const visibleOptions = options.filter((opt) => opt.show !== false);

  if (visibleOptions.length === 0) {
    return (
      <div className="px-6 py-10 text-center text-sm text-muted-foreground">
        No configurable actions for this challenge.
      </div>
    );
  }

  return (
    <div className="px-6 py-5 space-y-1">
      {visibleOptions.map((opt) => {
        const key = normalizeOptionKey(opt);
        const checked = key in values ? Boolean(values[key]) : Boolean(opt.default);

        return (
          <OptionRow
            key={key}
            kind="toggle"
            title={opt.title}
            desc={opt.desc}
            locked={opt.lock}
            readOnly={readOnly}
            checked={checked}
            onChange={(next) => onChange(key, next)}
          />
        );
      })}
    </div>
  );
}
