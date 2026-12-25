import type { DerivedExprSpec, DerivedSpecMap } from "../../components/modules/derivedTypes";
import { validateExpression } from "../reinforcement/exprValidator";

export interface FeatureEntryDraft {
  id: string;
  key: string;
  expr: string;
  enabled: boolean;
}

export interface FeatureValidationResult {
  entryErrors: Record<string, string>;
  globalError: string | null;
}

const KEY_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function specToExprString(spec: DerivedExprSpec): string {
  if (typeof spec === "string") return spec;
  if (typeof spec === "number" || typeof spec === "boolean") return String(spec);
  return "";
}

export function featureSpecToDrafts(spec?: DerivedSpecMap): FeatureEntryDraft[] {
  if (!spec) return [];
  return Object.entries(spec).map(([key, exprSpec], idx) => ({
    id: `feat-${idx}-${key}`,
    key,
    expr: specToExprString(exprSpec),
    enabled: true,
  }));
}

export function draftsToFeatureSpec(drafts: readonly FeatureEntryDraft[]): DerivedSpecMap {
  const out: Record<string, DerivedExprSpec> = {};
  for (const d of drafts) {
    if (!d.enabled) continue;
    const key = d.key.trim();
    const expr = d.expr.trim();
    if (!key || !expr) continue;
    out[key] = expr;
  }
  return out;
}

export function validateFeatureEntries(
  entries: readonly FeatureEntryDraft[],
  baseVars?: ReadonlySet<string>
): FeatureValidationResult {
  const entryErrors: Record<string, string> = {};
  const seen = new Set<string>();
  const scope = baseVars && baseVars.size > 0 ? new Set(baseVars) : undefined;
  let enabledCount = 0;

  for (const e of entries) {
    if (!e.enabled) continue;
    enabledCount++;
    const key = e.key.trim();
    if (!key) {
      entryErrors[e.id] = "Feature name cannot be empty";
      continue;
    }
    if (!KEY_RE.test(key)) {
      entryErrors[e.id] = "Use letters, numbers, and underscores only";
      continue;
    }
    if (seen.has(key)) {
      entryErrors[e.id] = `Duplicate feature '${key}'`;
      continue;
    }
    seen.add(key);

    const exprErr = validateExpression(e.expr, scope);
    if (exprErr) {
      entryErrors[e.id] = exprErr;
    }
    if (scope) scope.add(key);
  }

  const firstErr = Object.values(entryErrors)[0] ?? null;
  const globalError =
    enabledCount === 0 ? "Enable at least one feature" : firstErr;

  return { entryErrors, globalError };
}
