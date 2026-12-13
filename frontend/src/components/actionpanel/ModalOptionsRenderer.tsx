import { useEffect, useRef, useState } from "react";
import { ChevronDown, Lock } from "lucide-react";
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
    <div className="flex items-center justify-between gap-3 p-2 rounded-lg bg-neutral-900/60 border border-neutral-800">
      <div className="flex items-center gap-3 min-w-0">
        <OptionLeadingVisual
          dotColor={content.dotColor}
          badge={content.badge}
          badgeColor={content.badgeColor}
        />
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-white truncate">{content.title}</span>
          {content.subtitle && (
            <span className="text-[10px] text-neutral-400">{content.subtitle}</span>
          )}
        </div>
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

function NumberOptionRow({ content }: { content: ModalNumberContent }) {
  const defaultNum = typeof content.default === "number" ? content.default : parseFloat(content.default) || 0;
  const [localValue, setLocalValue] = useState<number>(defaultNum);
  const currentValue = content.value !== undefined ? content.value : localValue;

  const [min, max] = content.range ?? [undefined, undefined];

  const handleNumberChange = (raw: string) => {
    const parsed = content.integer ? parseInt(raw, 10) : parseFloat(raw);
    let next = Number.isFinite(parsed) ? parsed : defaultNum;
    if (typeof min === "number") next = Math.max(min, next);
    if (typeof max === "number") next = Math.min(max, next);
    if (content.value === undefined) setLocalValue(next);
    content.onChange?.(next);
  };

  const hasToggle = typeof content.onToggle === "function";

  return (
    <div
      className={`flex items-center justify-between gap-3 p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 ${
        hasToggle ? "hover:bg-neutral-800/50" : ""
      }`}
    >
      {hasToggle ? (
        <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
          <input
            type="checkbox"
            checked={Boolean(content.enabled)}
            disabled={content.disabled}
            onChange={(e) => content.onToggle?.(e.target.checked)}
            className="rounded accent-white size-3.5 shrink-0"
          />
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-mono text-white capitalize truncate">{content.title}</span>
            {content.subtitle && (
              <span className="text-[10px] text-neutral-400">{content.subtitle}</span>
            )}
          </div>
        </label>
      ) : (
        <div className="flex items-center gap-3 min-w-0">
          <OptionLeadingVisual
            dotColor={content.dotColor}
            badge={content.badge}
            badgeColor={content.badgeColor}
          />
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-mono text-white truncate">{content.title}</span>
            {content.subtitle && (
              <span className="text-[10px] text-neutral-400">{content.subtitle}</span>
            )}
          </div>
        </div>
      )}

      <input
        type="number"
        step={content.step ?? "any"}
        min={min}
        max={max}
        disabled={content.disabled}
        value={currentValue}
        onChange={(e) => handleNumberChange(e.target.value)}
        className="w-20 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-right font-mono text-xs text-white focus:outline-none focus:border-white shrink-0 disabled:opacity-50"
      />
    </div>
  );
}

function ToggleOptionRow({ content }: { content: ModalToggleContent }) {
  const [localChecked, setLocalChecked] = useState(Boolean(content.default));
  const checked = content.value !== undefined ? Boolean(content.value) : localChecked;

  if (content.locked) {
    return (
      <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-neutral-900/40 border border-neutral-800/80">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono font-semibold text-white truncate">{content.title}</span>
          {content.subtitle && (
            <span className="text-[10px] text-neutral-400">{content.subtitle}</span>
          )}
        </div>
        <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700 shrink-0">
          <Lock className="size-2.5 text-neutral-400" />
          {content.badge ?? "Non-editable"}
        </span>
      </div>
    );
  }

  const handleToggle = () => {
    if (content.disabled) return;
    const next = !checked;
    if (content.value === undefined) setLocalChecked(next);
    content.onChange?.(next);
  };

  return (
    <label
      className={`flex items-center justify-between gap-3 p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 ${
        content.disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-neutral-800/50"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <OptionLeadingVisual
          dotColor={content.dotColor}
          badge={content.badge}
          badgeColor={content.badgeColor}
        />
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-white truncate">{content.title}</span>
          {content.subtitle && (
            <span className="text-[10px] text-neutral-400">{content.subtitle}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {content.badge && !content.badgeColor && (
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700">
            {content.badge}
          </span>
        )}
        <input
          type="checkbox"
          checked={checked}
          disabled={content.disabled}
          onChange={handleToggle}
          className="rounded accent-white size-3.5 shrink-0"
        />
      </div>
    </label>
  );
}

function GroupOptionSection({ content }: { content: ModalGroupContent }) {
  return (
    <div className="space-y-2">
      {(content.name || (content.actions && content.actions.length > 0)) && (
        <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-mono text-neutral-400">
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
      <div className="space-y-2">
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
    <div className={`p-5 ${maxHeightClass} overflow-y-auto space-y-2.5 text-xs`}>
      {options.map((opt, idx) => (
        <ModalOptionItem key={opt.id ?? `${opt.type}-${idx}`} option={opt} />
      ))}
    </div>
  );
}

export default ModalOptionsRenderer;
