import { useEffect, useMemo, useRef, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { ActionPanelModal } from "../../components/actionpanel/ActionPanelModal";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { useModalStore } from "../../stores/modalStore";
import type { ModalOption, ModalTabDefinition } from "../../types/modalOptions";

type GameSettingsMap = Record<string, boolean | number | string>;

interface AutoplayConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameConfig: ModuleGameConfig | undefined;
  settings: GameSettingsMap;
  savedDefaults: GameSettingsMap;
  onApply: (next: GameSettingsMap) => void;
}

const BTN_CLS = "p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer";

function formatLabel(key: string): string {
  return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

function validateSettings(draft: GameSettingsMap, gameConfig: ModuleGameConfig | undefined): string | null {
  for (const [key, defaultVal] of Object.entries(gameConfig?.settings ?? {})) {
    if (key === "rendering" || typeof defaultVal !== "number") continue;
    const val = draft[key];
    const meta = gameConfig?.settingsMeta?.[key];
    const label = meta?.label ?? formatLabel(key);
    if (typeof val !== "number" || !Number.isFinite(val)) return `${label} must be a valid number`;
    if (meta?.integer && !Number.isInteger(val)) return `${label} must be a whole number`;
    const [min, max] = meta?.range ?? [undefined, undefined];
    if (typeof min === "number" && val < min) return `${label} must be at least ${min}`;
    if (typeof max === "number" && val > max) return `${label} must be at most ${max}`;
  }
  return null;
}

export function AutoplayConfigModal({
  isOpen, onClose, gameConfig, settings, savedDefaults, onApply,
}: AutoplayConfigModalProps) {
  const [draft, setDraft] = useState<GameSettingsMap>(settings);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeModal = useModalStore((s) => s.activeModal);
  const setActiveModal = useModalStore((s) => s.setActiveModal);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(settings); setError(null); setActiveModal("config");
  }, [isOpen, settings, setActiveModal]);

  const optionTabs = useMemo<ModalTabDefinition[]>(() => {
    const options: ModalOption[] = Object.entries(gameConfig?.settings ?? {})
      .filter(([k]) => k !== "rendering")
      .map(([key, defaultVal]) => {
        const meta = gameConfig?.settingsMeta?.[key];
        const title = meta?.label ?? formatLabel(key);
        const val = draft[key] ?? defaultVal;
        const setVal = (v: boolean | number | string) => { setError(null); setDraft((p) => ({ ...p, [key]: v })); };
        if (typeof defaultVal === "boolean") {
          return { id: `game-${key}`, type: "toggle" as const, content: { title, subtitle: meta?.subtitle, default: defaultVal, value: Boolean(val), onChange: setVal } };
        }
        const range: [number | undefined, number | undefined] | undefined = meta?.range ? [meta.range[0], meta.range[1]] : undefined;
        return { id: `game-${key}`, type: "number" as const, content: { title, subtitle: meta?.subtitle, range, step: meta?.step ?? "any", integer: meta?.integer, default: Number(defaultVal), value: Number(val), onChange: setVal } };
      });
    return [{ id: "game", name: gameConfig?.name ?? "Game", options }];
  }, [gameConfig, draft]);

  const handleApply = () => {
    const hasInvalid = Boolean(containerRef.current?.querySelector('[aria-invalid="true"]'));
    const err = hasInvalid ? "Fix invalid values before applying" : validateSettings(draft, gameConfig);
    if (err) return void setError(err);
    setError(null);
    onApply(draft);
    onClose();
  };

  return (
    <div ref={containerRef}>
      <ActionPanelModal
        isOpen={isOpen} onClose={onClose} optionTabs={optionTabs} activeTab="game"
        maxWidth="max-w-md" contentMaxHeight="max-h-64"
        zIndex={activeModal === "config" ? 42 : 40} onFocusModal={() => setActiveModal("config")}
        headerActions={
          <>
            <button type="button" onClick={handleApply} title="Apply" className={BTN_CLS}><Check className="size-4" /></button>
            <button type="button" onClick={() => { setError(null); setDraft(savedDefaults); }} title="Reset to saved" className={BTN_CLS}><RotateCcw className="size-4" /></button>
            <button type="button" onClick={onClose} title="Close" className={BTN_CLS}><X className="size-4" /></button>
          </>
        }
      />
      {isOpen && error && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 px-3 py-1 rounded-full bg-red-950/90 border border-red-800 text-red-200 text-xs">{error}</div>
      )}
    </div>
  );
}
