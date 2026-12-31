import { OptionRow } from "../components/OptionRow";
import {
  formatValueLabel,
  getOptionAllowedValues,
  normalizeOptionKey,
} from "../challengeState";
import type { SolutionOption } from "../types";

interface GameConfigTabProps {
  options: SolutionOption[];
  values: Record<string, unknown>;
  readOnly: boolean;
  onChange: (key: string, next: unknown) => void;
}

export function GameConfigTab({
  options,
  values,
  readOnly,
  onChange,
}: GameConfigTabProps) {
  const visibleOptions = options.filter((opt) => opt.show !== false);

  if (visibleOptions.length === 0) {
    return (
      <div className="px-6 py-10 text-center text-sm text-muted-foreground">
        No game configuration options available.
      </div>
    );
  }

  return (
    <div className="px-6 py-5 space-y-1">
      {visibleOptions.map((opt) => {
        const key = normalizeOptionKey(opt);
        const allowed = getOptionAllowedValues(opt);
        const current = key in values ? values[key] : opt.default;

        const isBooleanOption =
          typeof current === "boolean" ||
          typeof opt.default === "boolean" ||
          (allowed.length > 0 && allowed.every((v) => typeof v === "boolean"));

        if (isBooleanOption) {
          return (
            <OptionRow
              key={key}
              kind="toggle"
              title={opt.title}
              desc={opt.desc}
              locked={opt.lock}
              readOnly={readOnly}
              checked={Boolean(current)}
              onChange={(next) => onChange(key, next)}
            />
          );
        }

        if (allowed.length > 0) {
          return (
            <OptionRow
              key={key}
              kind="select"
              title={opt.title}
              desc={opt.desc}
              locked={opt.lock}
              readOnly={readOnly}
              value={current != null ? String(current) : ""}
              choices={allowed.map((v) => ({
                value: String(v),
                label: formatValueLabel(v),
              }))}
              onChange={(next) => onChange(key, next)}
            />
          );
        }

        if (typeof current === "number" || typeof opt.default === "number") {
          const numVal =
            typeof current === "number" ? current : Number(opt.default ?? 0);
          return (
            <OptionRow
              key={key}
              kind="number"
              title={opt.title}
              desc={opt.desc}
              locked={opt.lock}
              readOnly={readOnly}
              value={Number.isFinite(numVal) ? numVal : 0}
              range={opt.range}
              step={opt.step}
              integer={opt.integer}
              onChange={(next) => onChange(key, next)}
            />
          );
        }

        return (
          <OptionRow
            key={key}
            kind="text"
            title={opt.title}
            desc={opt.desc}
            locked={opt.lock}
            readOnly={readOnly}
            value={current != null ? String(current) : ""}
            onChange={(next) => onChange(key, next)}
          />
        );
      })}
    </div>
  );
}
