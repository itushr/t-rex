import { validateExpression } from "./exprValidator";
import type { StateEntryDraft } from "./stateTypes";

const IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export interface StateValidationResult {
  globalError: string | null;
  entryErrors: Record<string, string>;
}

export function validateStateEntries(
  states: readonly StateEntryDraft[],
  baseKnownVars?: ReadonlySet<string>
): StateValidationResult {
  const entryErrors: Record<string, string> = {};
  const seenKeys = new Set<string>();
  const scopedVars = baseKnownVars ? new Set(baseKnownVars) : undefined;
  let enabledCount = 0;

  for (const s of states) {
    const key = s.key.trim();
    if (!key) {
      entryErrors[s.id] = "State name is required";
      continue;
    }
    if (!IDENT_RE.test(key)) {
      entryErrors[s.id] = "Name must use letters, digits, or _";
      continue;
    }
    if (seenKeys.has(key)) {
      entryErrors[s.id] = `Duplicate state name '${key}'`;
      continue;
    }
    seenKeys.add(key);

    if (!s.enabled) continue;
    enabledCount++;

    if (s.mode === "expr") {
      const err = validateExpression(s.expr, scopedVars);
      if (err) entryErrors[s.id] = err;
    } else {
      if (!s.defaultValue.trim()) {
        entryErrors[s.id] = "Default value is required";
      } else if (s.cases.length === 0) {
        entryErrors[s.id] = "Add at least one discrete case";
      } else {
        for (let i = 0; i < s.cases.length; i++) {
          const c = s.cases[i];
          const cErr = validateExpression(c.when, scopedVars);
          if (cErr) {
            entryErrors[s.id] = `Case ${i + 1}: ${cErr}`;
            break;
          }
          if (!c.value.trim()) {
            entryErrors[s.id] = `Case ${i + 1}: value is required`;
            break;
          }
        }
      }
    }

    scopedVars?.add(key);
  }

  const firstEntryErr = Object.values(entryErrors)[0] ?? null;
  const globalError = enabledCount === 0 ? "Enable at least one state" : firstEntryErr;
  return { globalError, entryErrors };
}
