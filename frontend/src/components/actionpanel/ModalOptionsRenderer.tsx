import { useEffect, useRef, useState } from "react";
import { ChevronDown, Lock, Minus, Plus } from "lucide-react";
import { Question } from "@/components/icons/Question";
import { ActionPanelButton } from "./ActionPanleButton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import type {
  ModalGroupContent,
  ModalNumberContent,
  ModalOption,
  ModalSelectContent,
  ModalToggleContent,
} from "@/types/modalOptions";

function OptionLeadingVisual({
  dotColor,
  badge,
  badgeColor,
}: {
  dotColor?: string;
  badge?: string;
  badgeColor?: string;
}) {
  return (
    <>
      {dotColor && (
        <span
          className="size-2.5 rounded-full shrink-0"
          style={{ backgroundColor: dotColor }}
        />
      )}
      {badge && badgeColor && (
        <span
          className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-black shrink-0"
          style={{ backgroundColor: badgeColor }}
        >
          {badge}
        </span>
      )}
    </>
  );
}

function OptionTitle({
  title,
  subtitle,
  className = "text-white truncate",
}: {
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className="flex items-center gap-1.5 min-w-0 text-sm">
      <span className={className}>{title}</span>
      {subtitle && (
        <span
          className="inline-flex items-center justify-center text-neutral-400 hover:text-white transition-colors shrink-0"
          onClick={(e) => e.preventDefault()}
        >
          <ActionPanelButton
            icon={<Question size={20} />}
            tooltip={subtitle}
            tooltipSide="top"
          />
        </span>
      )}
    </div>
  );
}

function SelectOptionRow({ content }: { content: ModalSelectContent }) {
  const [open, setOpen] = useState(false);
  const [localValue, setLocalValue] = useState(content.default);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentValue = content.value !== undefined ? content.value : localValue;
  const activeChoice =
    content.options.find((opt) => opt.value === currentValue) ?? content.options[0];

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

  const handleSelect = (val: string) => {
    if (content.value === undefined) setLocalValue(val);
    content.onChange?.(val);
    setOpen(false);
  };

  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        <OptionLeadingVisual
          dotColor={content.dotColor}
          badge={content.badge}
          badgeColor={content.badgeColor}
        />
        <OptionTitle title={content.title} subtitle={content.subtitle} />
      </div>

      <div ref={containerRef} className="relative shrink-0">
        <button
          type="button"
          disabled={content.disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={content.title}
          data-testid={content.testId}
          onClick={() => !content.disabled && setOpen((o) => !o)}
          className="flex items-center gap-1.5 px-2 text-xs tracking-wide text-neutral-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>{activeChoice?.desc ?? currentValue}</span>
          <ChevronDown
            className={`size-4 text-neutral-400 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label={content.title}
            className="absolute top-full right-0 mt-1 py-1 min-w-30 bg-[#0f0f11] border border-neutral-800 rounded-lg shadow-xl z-50"
          >
            {content.options.map((opt) => {
              const isSelected = opt.value === activeChoice?.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(opt.value)}
                  className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? "text-white font-medium bg-neutral-800"
                      : "text-neutral-400 hover:text-white hover:bg-neutral-800/50"
                  }`}
                >
                  {opt.desc}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function isStepAligned(value: number, step: number): boolean {
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < 1e-6;
}

function validateNumberInput(
  raw: string,
  content: ModalNumberContent
): { valid: boolean; value?: number; error?: string } {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") {
    return { valid: false, error: "Enter a valid number" };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { valid: false, error: "Enter a valid number" };
  }
  if (content.integer && !Number.isInteger(parsed)) {
    return { valid: false, error: "Must be a whole number" };
  }

  const [min, max] = content.range ?? [undefined, undefined];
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

  if (typeof content.step === "number" && content.step > 0) {
    const alignedFromZero = isStepAligned(parsed, content.step);
    const alignedFromMin =
      typeof min === "number" ? isStepAligned(parsed - min, content.step) : false;
    if (!alignedFromZero && !alignedFromMin) {
      return {
        valid: false,
        error: `Must be reachable by step ${content.step}`,
      };
    }
  }

  return { valid: true, value: parsed };
}

function NumberOptionRow({ content }: { content: ModalNumberContent }) {
  const defaultNum =
    typeof content.default === "number" ? content.default : parseFloat(content.default) || 0;
  const [localValue, setLocalValue] = useState<number>(defaultNum);
  const currentValue = content.value !== undefined ? content.value : localValue;

  const [inputText, setInputText] = useState<string>(String(currentValue));
  const lastCommittedRef = useRef<string>(String(currentValue));

  useEffect(() => {
    const nextStr = String(currentValue);
    if (nextStr !== lastCommittedRef.current) {
      lastCommittedRef.current = nextStr;
      setInputText(nextStr);
    }
  }, [currentValue]);

  const validation = validateNumberInput(inputText, content);
  const isInvalid = !validation.valid;

  const applyRawText = (raw: string) => {
    setInputText(raw);
    const check = validateNumberInput(raw, content);
    if (check.valid && check.value !== undefined) {
      lastCommittedRef.current = String(check.value);
      if (content.value === undefined) setLocalValue(check.value);
      content.onChange?.(check.value);
    }
  };

  const handleIncrement = (delta: 1 | -1) => {
    if (content.disabled) return;
    const parsed = Number(inputText.trim());
    const base = Number.isFinite(parsed) ? parsed : Number(currentValue) || defaultNum;
    const next = Number((base + delta).toPrecision(12));
    applyRawText(String(next));
  };

  const hasToggle = typeof content.onToggle === "function";

  const numberInput = (
    <input
      type="text"
      inputMode="decimal"
      disabled={content.disabled}
      value={inputText}
      aria-invalid={isInvalid}
      onChange={(e) => applyRawText(e.target.value)}
      className={`w-14 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 text-center font-mono text-xs tabular-nums disabled:opacity-50 ${
        isInvalid ? "text-red-400" : "text-white"
      }`}
    />
  );

  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      {hasToggle ? (
        <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
          <Switch
            size="sm"
            checked={Boolean(content.enabled)}
            disabled={content.disabled}
            onCheckedChange={(checked) => content.onToggle?.(checked)}
            className="cursor-pointer data-[state=checked]:bg-white data-[state=unchecked]:bg-neutral-700 [&_[data-slot=switch-thumb]]:bg-neutral-950"
          />
          <OptionTitle
            title={content.title}
            subtitle={content.subtitle}
            className="font-mono text-white capitalize truncate"
          />
        </label>
      ) : (
        <div className="flex items-center gap-3 min-w-0">
          <OptionLeadingVisual
            dotColor={content.dotColor}
            badge={content.badge}
            badgeColor={content.badgeColor}
          />
          <OptionTitle title={content.title} subtitle={content.subtitle} />
        </div>
      )}

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={content.disabled}
          aria-label={`Decrease ${content.title}`}
          onClick={() => handleIncrement(-1)}
          className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Minus className="size-3.5" />
        </button>

        {isInvalid && validation.error ? (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>{numberInput}</TooltipTrigger>
              <TooltipContent side="top">{validation.error}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          numberInput
        )}

        <button
          type="button"
          disabled={content.disabled}
          aria-label={`Increase ${content.title}`}
          onClick={() => handleIncrement(1)}
          className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Plus className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function ToggleOptionRow({ content }: { content: ModalToggleContent }) {
  const [localChecked, setLocalChecked] = useState(Boolean(content.default));
  const checked = content.value !== undefined ? Boolean(content.value) : localChecked;

  if (content.locked) {
    return (
      <div className="flex items-center justify-between gap-3 py-1.5">
        <OptionTitle
          title={content.title}
          subtitle={content.subtitle}
          className="font-mono font-semibold text-white truncate"
        />
        <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700 shrink-0">
          <Lock className="size-2.5 text-neutral-400" />
          {content.badge ?? "Non-editable"}
        </span>
      </div>
    );
  }

  const handleToggle = (next: boolean) => {
    if (content.disabled) return;
    if (content.value === undefined) setLocalChecked(next);
    content.onChange?.(next);
  };

  return (
    <label
      className={`flex items-center justify-between gap-3 py-2.5 ${
        content.disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <OptionLeadingVisual
          dotColor={content.dotColor}
          badge={content.badge}
          badgeColor={content.badgeColor}
        />
        <OptionTitle title={content.title} subtitle={content.subtitle} />
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {content.badge && !content.badgeColor && (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700">
            {content.badge}
          </span>
        )}
        <Switch
          size="sm"
          checked={checked}
          disabled={content.disabled}
          onCheckedChange={handleToggle}
          className="cursor-pointer data-[state=checked]:bg-white data-[state=unchecked]:bg-neutral-700 [&_[data-slot=switch-thumb]]:bg-neutral-950"
        />
      </div>
    </label>
  );
}

function GroupOptionSection({ content }: { content: ModalGroupContent }) {
  return (
    <div className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
      {(content.name || (content.actions && content.actions.length > 0)) && (
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400">
          <span>{content.name}</span>
          {content.actions && content.actions.length > 0 && (
            <div className="flex items-center gap-3">
              {content.actions.map((action, idx) => (
                <button
                  key={`${action.label}-${idx}`}
                  type="button"
                  onClick={action.onClick}
                  className={
                    action.variant === "secondary"
                      ? "text-neutral-300 hover:text-white hover:underline cursor-pointer"
                      : "text-white hover:underline cursor-pointer"
                  }
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="divide-y divide-neutral-800">
        {content.content.map((child, idx) => (
          <ModalOptionItem key={child.id ?? `${child.type}-${idx}`} option={child} />
        ))}
      </div>
    </div>
  );
}

export function ModalOptionItem({ option }: { option: ModalOption }) {
  switch (option.type) {
    case "select":
      return <SelectOptionRow content={option.content} />;
    case "number":
      return <NumberOptionRow content={option.content} />;
    case "toggle":
      return <ToggleOptionRow content={option.content} />;
    case "group":
      return <GroupOptionSection content={option.content} />;
    case "custom":
      return <>{option.content.node}</>;
  }
}

export interface ModalOptionsRendererProps {
  options: ModalOption[];
  maxHeightClass?: string;
}

export function ModalOptionsRenderer({
  options,
  maxHeightClass = "max-h-64",
}: ModalOptionsRendererProps) {
  // If a tab is a single custom node (e.g. chart, table, live inspector),
  // let the custom node manage its own inner layout and scroll area.
  if (options.length === 1 && options[0].type === "custom") {
    return <>{options[0].content.node}</>;
  }

  return (
    <div className={`px-5 py-3 ${maxHeightClass} overflow-y-auto scrollbar-thin scrollbar-thumb-accent/50 divide-y divide-neutral-800 text-xs`}>
      {options.map((opt, idx) => (
        <ModalOptionItem key={opt.id ?? `${opt.type}-${idx}`} option={opt} />
      ))}
    </div>
  );
}

export default ModalOptionsRenderer;
