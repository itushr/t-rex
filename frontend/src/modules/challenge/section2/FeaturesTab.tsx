import { useMemo, useRef, useState } from "react";
import { Lock, X } from "lucide-react";
import { validateExpression } from "../../reinforcement/exprValidator";
import { formatFeatureLine } from "../challengeState";
import type { AllowedVariableInfo, ChallengeFeatureDraft } from "../types";

const IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const PLACEHOLDER = "feature1 = game_variable1 + game_variable2";

interface FeaturesTabProps {
  features: ChallengeFeatureDraft[];
  variables: AllowedVariableInfo[];
  knownVars: ReadonlySet<string>;
  readOnly: boolean;
  onChange: (next: ChallengeFeatureDraft[]) => void;
}

function makeFeatureId(): string {
  return `feat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function findAssignmentIndex(raw: string): number {
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] !== "=") continue;
    const prev = i > 0 ? raw[i - 1] : "";
    const next = i + 1 < raw.length ? raw[i + 1] : "";
    if (prev === "=" || prev === "!" || prev === "<" || prev === ">" || next === "=") {
      continue;
    }
    return i;
  }
  return -1;
}

function parseFeatureLine(raw: string): { key: string; expr: string; hasAssignment: boolean } {
  const eqIdx = findAssignmentIndex(raw);
  if (eqIdx === -1) {
    const trimmed = raw.trim();
    return { key: trimmed, expr: trimmed, hasAssignment: false };
  }
  return {
    key: raw.slice(0, eqIdx).trim(),
    expr: raw.slice(eqIdx + 1).trim(),
    hasAssignment: true,
  };
}

function getLineText(entry: ChallengeFeatureDraft): string {
  return entry.raw !== undefined ? entry.raw : formatFeatureLine(entry.key, entry.expr);
}

function validateFeatureLines(
  entries: readonly ChallengeFeatureDraft[],
  baseVars: ReadonlySet<string>
): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  const scope = new Set(baseVars);

  for (const entry of entries) {
    const line = getLineText(entry).trim();
    if (!line) continue;

    const { key, expr, hasAssignment } = parseFeatureLine(line);

    if (!key) {
      errors[entry.id] = "Feature name cannot be empty";
      continue;
    }
    if (!IDENT_RE.test(key)) {
      errors[entry.id] = hasAssignment
        ? "Feature name must use letters, numbers, and underscores only"
        : "Use 'name = expression' or a single allowed variable";
      continue;
    }
    if (seen.has(key)) {
      errors[entry.id] = `Duplicate feature '${key}'`;
      continue;
    }
    seen.add(key);

    const exprErr = validateExpression(expr, scope);
    if (exprErr) {
      errors[entry.id] = exprErr;
    }

    scope.add(key);
  }

  return errors;
}

export function FeaturesTab({
  features,
  variables,
  knownVars,
  readOnly,
  onChange,
}: FeaturesTabProps) {
  const [trailingId, setTrailingId] = useState<string>(() => makeFeatureId());
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const entryErrors = useMemo(
    () => validateFeatureLines(features, knownVars),
    [features, knownVars]
  );

  const registerInputRef = (id: string) => (el: HTMLInputElement | null) => {
    if (el) inputRefs.current.set(id, el);
    else inputRefs.current.delete(id);
  };

  const handleEditExisting = (id: string, raw: string) => {
    if (readOnly) return;
    const { key, expr } = parseFeatureLine(raw);
    onChange(
      features.map((f) =>
        f.id === id && !f.locked ? { ...f, key, expr, raw, enabled: true } : f
      )
    );
  };

  const handleBlurExisting = (id: string) => {
    if (readOnly) return;
    const target = features.find((f) => f.id === id);
    if (!target || target.locked) return;
    const line = getLineText(target).trim();
    if (!line) {
      onChange(features.filter((f) => f.id !== id));
      return;
    }
    const { key, expr } = parseFeatureLine(line);
    const normalized = formatFeatureLine(key, expr);
    if (normalized !== target.raw) {
      onChange(
        features.map((f) =>
          f.id === id ? { ...f, key, expr, raw: normalized, enabled: true } : f
        )
      );
    }
  };

  const handleRemove = (id: string) => {
    if (readOnly) return;
    const target = features.find((f) => f.id === id);
    if (!target || target.locked) return;
    onChange(features.filter((f) => f.id !== id));
  };

  const handleEditTrailing = (raw: string) => {
    if (readOnly || raw.length === 0) return;
    const { key, expr } = parseFeatureLine(raw);
    const promoted: ChallengeFeatureDraft = {
      id: trailingId,
      key,
      expr,
      raw,
      enabled: true,
    };
    onChange([...features, promoted]);
    setTrailingId(makeFeatureId());
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    idx: number,
    isTrailing: boolean
  ) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (isTrailing) return;
      const nextId = idx + 1 < features.length ? features[idx + 1].id : trailingId;
      inputRefs.current.get(nextId)?.focus();
      return;
    }

    if (e.key === "Backspace" && !isTrailing) {
      const entry = features[idx];
      if (!entry || entry.locked) return;
      if (getLineText(entry) === "") {
        e.preventDefault();
        const prevEditable = [...features.slice(0, idx)]
          .reverse()
          .find((f) => !f.locked);
        onChange(features.filter((f) => f.id !== entry.id));
        if (prevEditable) {
          requestAnimationFrame(() => {
            const el = inputRefs.current.get(prevEditable.id);
            if (el) {
              el.focus();
              el.setSelectionRange(el.value.length, el.value.length);
            }
          });
        }
      }
    }
  };

  const variableText =
    variables.length > 0 ? variables.map((v) => v.name).join(", ") : "none";

  const rows: Array<
    | { id: string; isTrailing: false; entry: ChallengeFeatureDraft }
    | { id: string; isTrailing: true; entry: null }
  > = [
    ...features.map((entry) => ({
      id: entry.id,
      isTrailing: false as const,
      entry,
    })),
    ...(!readOnly
      ? [{ id: trailingId, isTrailing: true as const, entry: null }]
      : []),
  ];

  return (
    <div className="px-6 py-5 space-y-6">
      {/* Allowed game variables (plain non-editable text) */}
      <p className="text-[15px] leading-relaxed text-foreground/85 select-text">
        <span className="text-muted-foreground">game variables: </span>
        <span className="font-mono text-sm text-foreground">{variableText}</span>
      </p>

      {/* Feature lines (unified list so promoting trailing row keeps DOM focus) */}
      <div className="space-y-2.5">
        {rows.map((row, idx) => {
          const isLocked = !row.isTrailing && (readOnly || Boolean(row.entry.locked));
          const line = row.isTrailing ? "" : getLineText(row.entry);
          const err = row.isTrailing ? undefined : entryErrors[row.id];

          return (
            <div key={row.id} className="space-y-1">
              <div className="flex items-center gap-3 min-w-0">
                {isLocked ? (
                  <span
                    className="size-5 shrink-0 inline-flex items-center justify-center text-muted-foreground"
                    title="Locked feature"
                  >
                    <Lock className="size-4" />
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={row.isTrailing}
                    tabIndex={row.isTrailing ? -1 : 0}
                    onClick={() => {
                      if (!row.isTrailing) handleRemove(row.id);
                    }}
                    aria-label={
                      row.isTrailing
                        ? undefined
                        : `Remove ${row.entry.key || "feature"}`
                    }
                    aria-hidden={row.isTrailing || undefined}
                    title={row.isTrailing ? undefined : "Remove feature"}
                    className={
                      row.isTrailing
                        ? "size-5 shrink-0 inline-flex items-center justify-center text-muted-foreground/55"
                        : "size-5 shrink-0 inline-flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                    }
                  >
                    <X className="size-4" />
                  </button>
                )}

                {isLocked ? (
                  <span className="flex-1 min-w-0 font-mono text-[15px] text-foreground/85 truncate select-text">
                    {line}
                  </span>
                ) : (
                  <input
                    ref={registerInputRef(row.id)}
                    type="text"
                    value={line}
                    placeholder={PLACEHOLDER}
                    spellCheck={false}
                    autoComplete="off"
                    aria-invalid={Boolean(err)}
                    onChange={(e) =>
                      row.isTrailing
                        ? handleEditTrailing(e.target.value)
                        : handleEditExisting(row.id, e.target.value)
                    }
                    onBlur={() => {
                      if (!row.isTrailing) handleBlurExisting(row.id);
                    }}
                    onKeyDown={(e) => handleKeyDown(e, idx, row.isTrailing)}
                    className={`flex-1 min-w-0 bg-transparent border-0 outline-none focus:outline-none focus:ring-0 p-0 font-mono text-[15px] placeholder:text-muted-foreground/55 ${
                      err ? "text-destructive" : "text-foreground"
                    }`}
                  />
                )}
              </div>

              {err && (
                <p className="pl-8 text-xs font-mono text-destructive">{err}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
