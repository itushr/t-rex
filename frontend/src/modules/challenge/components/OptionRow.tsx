import { ChevronDown, Lock, Minus, Plus } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "cn";

export interface SelectChoice {
  value: string;
  label: string;
}

interface OptionRowBaseProps {
  title: string;
  desc?: string | null;
  locked?: boolean;
  readOnly?: boolean;
}

interface ToggleRowProps extends OptionRowBaseProps {
  kind: "toggle";
  checked: boolean;
  onChange: (next: boolean) => void;
}

interface SelectRowProps extends OptionRowBaseProps {
  kind: "select";
  value: string;
  placeholder?: string;
  choices: SelectChoice[];
  onChange: (next: string) => void;
}

interface NumberRowProps extends OptionRowBaseProps {
  kind: "number";
  value: number;
  range?: [number | undefined, number | undefined];
  step?: number | "any";
  integer?: boolean;
  onChange: (next: number) => void;
}

interface TextRowProps extends OptionRowBaseProps {
  kind: "text";
  value: string;
  onChange: (next: string) => void;
}

export type OptionRowProps =
  | ToggleRowProps
  | SelectRowProps
  | NumberRowProps
  | TextRowProps;

function RowLabel({
  title,
  desc,
  locked,
}: {
  title: string;
  desc?: string | null;
  locked?: boolean;
}) {
  return (
    <div className="min-w-0 flex-1 pr-4">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[15px] font-medium text-foreground truncate">
          {title}
        </span>
        {locked && (
          <Lock
            className="size-3.5 text-muted-foreground shrink-0"
            aria-label="Locked"
          />
        )}
      </div>
      {desc && (
        <p className="mt-0.5 text-sm text-muted-foreground leading-relaxed">
          {desc}
        </p>
      )}
    </div>
  );
}

export function OptionRow(props: OptionRowProps) {
  const disabled = Boolean(props.locked || props.readOnly);

  if (props.kind === "toggle") {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-4 py-4 px-6 border-b border-border/60 last:border-b-0",
          disabled && "opacity-70"
        )}
      >
        <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
        <Switch
          size="default"
          checked={props.checked}
          disabled={disabled}
          aria-label={props.title}
          onCheckedChange={(checked) => {
            if (!disabled) props.onChange(checked);
          }}
          className="cursor-pointer disabled:cursor-not-allowed"
        />
      </div>
    );
  }

  if (props.kind === "select") {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-4 py-4 px-6 border-b border-border/60 last:border-b-0",
          disabled && "opacity-70"
        )}
      >
        <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
        <div className="relative shrink-0 min-w-52 max-w-68">
          <select
            aria-label={props.title}
            disabled={disabled || props.choices.length === 0}
            value={props.value}
            onChange={(e) => {
              if (!disabled) props.onChange(e.target.value);
            }}
            className="w-full h-9 appearance-none rounded-lg border border-input bg-background px-3 pr-9 text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {props.choices.length === 0 ? (
              <option value="">No options available</option>
            ) : (
              <>
                {!props.value && (
                  <option value="">
                    {props.placeholder ?? "Select an option"}
                  </option>
                )}
                {props.choices.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </>
            )}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        </div>
      </div>
    );
  }

  if (props.kind === "number") {
    const stepNum =
      typeof props.step === "number" && props.step > 0 ? props.step : 1;
    const [min, max] = props.range ?? [undefined, undefined];

    const clamp = (raw: number) => {
      let next = raw;
      if (props.integer) next = Math.round(next);
      if (typeof min === "number") next = Math.max(min, next);
      if (typeof max === "number") next = Math.min(max, next);
      return Number(next.toPrecision(12));
    };

    const handleStep = (dir: -1 | 1) => {
      if (disabled) return;
      props.onChange(clamp(props.value + dir * stepNum));
    };

    return (
      <div
        className={cn(
          "flex items-center justify-between gap-4 py-4 px-6 border-b border-border/60 last:border-b-0",
          disabled && "opacity-70"
        )}
      >
        <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
        <div className="inline-flex items-center h-9 rounded-lg border border-input bg-background overflow-hidden shrink-0">
          <button
            type="button"
            disabled={disabled || (typeof min === "number" && props.value <= min)}
            aria-label={`Decrease ${props.title}`}
            onClick={() => handleStep(-1)}
            className="h-full px-2.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Minus className="size-3.5" />
          </button>
          <input
            type="number"
            aria-label={props.title}
            disabled={disabled}
            min={min}
            max={max}
            step={props.step ?? "any"}
            value={Number.isFinite(props.value) ? props.value : 0}
            onChange={(e) => {
              if (disabled) return;
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed)) {
                props.onChange(clamp(parsed));
              }
            }}
            className="w-18 bg-transparent px-1 text-center font-mono text-sm text-foreground outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            disabled={disabled || (typeof max === "number" && props.value >= max)}
            aria-label={`Increase ${props.title}`}
            onClick={() => handleStep(1)}
            className="h-full px-2.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 py-4 px-6 border-b border-border/60 last:border-b-0",
        disabled && "opacity-70"
      )}
    >
      <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
      <input
        type="text"
        aria-label={props.title}
        disabled={disabled}
        value={props.value}
        onChange={(e) => {
          if (!disabled) props.onChange(e.target.value);
        }}
        className="w-52 h-9 rounded-lg border border-input bg-background px-3 font-mono text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 disabled:opacity-60 disabled:cursor-not-allowed"
      />
    </div>
  );
}
