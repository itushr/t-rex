import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Lock, Minus, Plus } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  placeholder?: string;
  onChange: (next: string) => void;
}

export type OptionRowProps =
  | ToggleRowProps
  | SelectRowProps
  | NumberRowProps
  | TextRowProps;

export function InfoTooltip({
  text,
  side = "top",
}: {
  text?: string | null;
  side?: "top" | "bottom" | "left" | "right";
}) {
  const clean = text?.trim();
  if (!clean) return null;

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={clean}
            onClick={(e) => e.preventDefault()}
            className="inline-flex items-center justify-center text-muted-foreground/70 hover:text-foreground transition-colors shrink-0 cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              width={16}
              height={16}
              aria-hidden="true"
            >
              <path
                fill="currentColor"
                d="M10.4564 2.64012C11.3085 1.78663 12.6915 1.78663 13.5436 2.64012L14.553 3.65112C14.9625 4.06139 15.5186 4.29172 16.0983 4.29124L17.5269 4.29007C18.733 4.28909 19.7109 5.26702 19.7099 6.47306L19.7088 7.90166C19.7083 8.48139 19.9386 9.03745 20.3489 9.44705L21.3599 10.4564C22.2134 11.3085 22.2134 12.6915 21.3599 13.5436L20.3489 14.553C19.9386 14.9625 19.7083 15.5186 19.7088 16.0983L19.7099 17.5269C19.7109 18.733 18.733 19.7109 17.5269 19.7099L16.0983 19.7088C15.5186 19.7083 14.9625 19.9386 14.553 20.3489L13.5436 21.3599C12.6915 22.2134 11.3085 22.2134 10.4564 21.3599L9.44705 20.3489C9.03745 19.9386 8.48139 19.7083 7.90166 19.7088L6.47306 19.7099C5.26702 19.7109 4.28909 18.733 4.29007 17.5269L4.29124 16.0983C4.29172 15.5186 4.06139 14.9625 3.65112 14.553L2.64012 13.5436C1.78663 12.6915 1.78663 11.3085 2.64012 10.4564L3.65112 9.44705C4.06139 9.03745 4.29172 8.48139 4.29124 7.90166L4.29007 6.47306C4.28909 5.26702 5.26702 4.28909 6.47306 4.29007L7.90166 4.29124C8.48139 4.29172 9.03745 4.06139 9.44705 3.65112L10.4564 2.64012Z"
              />
              <path
                fill="none"
                className="stroke-card"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10 9C10 7.89543 10.8954 7 12 7C13.1046 7 14 7.89543 14 9C14 9.39815 13.8837 9.76913 13.6831 10.0808C13.0854 11.0097 12 11.8954 12 13V13.5M12 16.75H12.01"
              />
            </svg>
          </button>
        </TooltipTrigger>
        <TooltipContent side={side}>{clean}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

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
    <div className="flex items-center gap-1.5 min-w-0 flex-1 pr-4">
      <span className="text-[15px] text-foreground truncate">{title}</span>
      <InfoTooltip text={desc} />
      {locked && (
        <Lock
          className="size-3.5 text-muted-foreground shrink-0"
          aria-label="Locked"
        />
      )}
    </div>
  );
}

function RowFrame({
  disabled,
  children,
}: {
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 py-2 min-h-9",
        disabled && "opacity-60"
      )}
    >
      {children}
    </div>
  );
}

function SelectOptionControl({
  title,
  value,
  placeholder,
  choices,
  disabled,
  onChange,
}: {
  title: string;
  value: string;
  placeholder?: string;
  choices: SelectChoice[];
  disabled: boolean;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{
    top?: number;
    bottom?: number;
    right: number;
    maxHeight: number;
  } | null>(null);

  const activeChoice = choices.find((c) => c.value === value);
  const displayLabel =
    activeChoice?.label ??
    (value || placeholder || (choices.length === 0 ? "No options" : "Select"));

  const close = useCallback(() => setOpen(false), []);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const update = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
      const right = Math.max(8, window.innerWidth - rect.right);
      setMenuPos(
        openUp
          ? {
              bottom: window.innerHeight - rect.top + 4,
              right,
              maxHeight: Math.min(240, Math.max(80, spaceAbove)),
            }
          : {
              top: rect.bottom + 4,
              right,
              maxHeight: Math.min(240, Math.max(80, spaceBelow)),
            }
      );
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled || choices.length === 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={title}
        onClick={() => {
          if (!disabled && choices.length > 0) setOpen((v) => !v);
        }}
        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-sm text-foreground/85 hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0 max-w-64"
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          className={cn(
            "size-4 text-muted-foreground transition-transform shrink-0",
            open && "rotate-180"
          )}
        />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={title}
            style={{
              position: "fixed",
              top: menuPos.top,
              bottom: menuPos.bottom,
              right: menuPos.right,
              maxHeight: menuPos.maxHeight,
            }}
            className="z-50 min-w-44 overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground py-1 shadow-lg"
          >
            {choices.map((choice) => {
              const selected = choice.value === value;
              return (
                <button
                  key={choice.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(choice.value);
                    close();
                  }}
                  className={cn(
                    "w-full text-left px-3 py-1.5 text-sm transition-colors cursor-pointer whitespace-nowrap",
                    selected
                      ? "bg-accent text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                  )}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}

function isStepAligned(value: number, step: number): boolean {
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < 1e-6;
}

function validateNumberText(
  raw: string,
  range?: [number | undefined, number | undefined],
  step?: number | "any",
  integer?: boolean
): { valid: boolean; value?: number; error?: string } {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") {
    return { valid: false, error: "Enter a valid number" };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { valid: false, error: "Enter a valid number" };
  }
  if (integer && !Number.isInteger(parsed)) {
    return { valid: false, error: "Must be a whole number" };
  }
  const [min, max] = range ?? [undefined, undefined];
  if (typeof min === "number" && parsed < min) {
    return {
      valid: false,
      error:
        typeof max === "number"
          ? `Must be between ${min} and ${max}`
          : `Must be at least ${min}`,
    };
  }
  if (typeof max === "number" && parsed > max) {
    return {
      valid: false,
      error:
        typeof min === "number"
          ? `Must be between ${min} and ${max}`
          : `Must be at most ${max}`,
    };
  }
  if (typeof step === "number" && step > 0) {
    const alignedFromZero = isStepAligned(parsed, step);
    const alignedFromMin =
      typeof min === "number" ? isStepAligned(parsed - min, step) : false;
    if (!alignedFromZero && !alignedFromMin) {
      return { valid: false, error: `Must be reachable by step ${step}` };
    }
  }
  return { valid: true, value: parsed };
}

function NumberOptionControl({
  title,
  value,
  range,
  step,
  integer,
  disabled,
  onChange,
}: {
  title: string;
  value: number;
  range?: [number | undefined, number | undefined];
  step?: number | "any";
  integer?: boolean;
  disabled: boolean;
  onChange: (next: number) => void;
}) {
  const stepNum = typeof step === "number" && step > 0 ? step : 1;
  const [min, max] = range ?? [undefined, undefined];
  const [inputText, setInputText] = useState<string>(String(value));
  const lastCommittedRef = useRef<string>(String(value));

  useEffect(() => {
    const nextStr = String(value);
    if (nextStr !== lastCommittedRef.current) {
      lastCommittedRef.current = nextStr;
      setInputText(nextStr);
    }
  }, [value]);

  const check = validateNumberText(inputText, range, step, integer);

  const applyRaw = (raw: string) => {
    setInputText(raw);
    const res = validateNumberText(raw, range, step, integer);
    if (res.valid && res.value !== undefined) {
      lastCommittedRef.current = String(res.value);
      onChange(res.value);
    }
  };

  const handleStep = (dir: -1 | 1) => {
    if (disabled) return;
    const parsed = Number(inputText.trim());
    const base = Number.isFinite(parsed) ? parsed : value;
    let next = base + dir * stepNum;
    if (integer) next = Math.round(next);
    if (typeof min === "number") next = Math.max(min, next);
    if (typeof max === "number") next = Math.min(max, next);
    applyRaw(String(Number(next.toPrecision(12))));
  };

  const numInput = (
    <input
      type="text"
      inputMode="decimal"
      aria-label={title}
      disabled={disabled}
      value={inputText}
      aria-invalid={!check.valid}
      onChange={(e) => applyRaw(e.target.value)}
      className={cn(
        "w-16 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 p-0 text-center font-mono text-sm tabular-nums",
        check.valid ? "text-foreground" : "text-destructive"
      )}
    />
  );

  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        disabled={disabled || (typeof min === "number" && value <= min)}
        aria-label={`Decrease ${title}`}
        onClick={() => handleStep(-1)}
        className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        <Minus className="size-3.5" />
      </button>

      {!check.valid && check.error ? (
        <TooltipProvider delayDuration={100}>
          <Tooltip>
            <TooltipTrigger asChild>{numInput}</TooltipTrigger>
            <TooltipContent side="top">{check.error}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      ) : (
        numInput
      )}

      <button
        type="button"
        disabled={disabled || (typeof max === "number" && value >= max)}
        aria-label={`Increase ${title}`}
        onClick={() => handleStep(1)}
        className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

export function OptionRow(props: OptionRowProps) {
  const disabled = Boolean(props.locked || props.readOnly);

  if (props.kind === "toggle") {
    return (
      <RowFrame disabled={disabled}>
        <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
        <Switch
          size="sm"
          checked={props.checked}
          disabled={disabled}
          aria-label={props.title}
          onCheckedChange={(checked) => {
            if (!disabled) props.onChange(checked);
          }}
          className="cursor-pointer disabled:cursor-not-allowed"
        />
      </RowFrame>
    );
  }

  if (props.kind === "select") {
    return (
      <RowFrame disabled={disabled}>
        <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
        <SelectOptionControl
          title={props.title}
          value={props.value}
          placeholder={props.placeholder}
          choices={props.choices}
          disabled={disabled}
          onChange={props.onChange}
        />
      </RowFrame>
    );
  }

  if (props.kind === "number") {
    return (
      <RowFrame disabled={disabled}>
        <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
        <NumberOptionControl
          title={props.title}
          value={props.value}
          range={props.range}
          step={props.step}
          integer={props.integer}
          disabled={disabled}
          onChange={props.onChange}
        />
      </RowFrame>
    );
  }

  return (
    <RowFrame disabled={disabled}>
      <RowLabel title={props.title} desc={props.desc} locked={props.locked} />
      <input
        type="text"
        aria-label={props.title}
        disabled={disabled}
        placeholder={props.placeholder}
        value={props.value}
        onChange={(e) => {
          if (!disabled) props.onChange(e.target.value);
        }}
        className="w-48 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 p-0 text-right font-mono text-sm text-foreground placeholder:text-muted-foreground/55 disabled:cursor-not-allowed"
      />
    </RowFrame>
  );
}
