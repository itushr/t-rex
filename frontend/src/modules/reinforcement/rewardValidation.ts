import { validateExpression } from "./exprValidator";
import type { RewardRuleDraft } from "./rewardTypes";

const EVENT_RE = /^[a-zA-Z0-9_.*-]+$/;

export interface RewardValidationResult {
  globalError: string | null;
  entryErrors: Record<string, string>;
}

export function validateRewardRules(
  rules: readonly RewardRuleDraft[],
  knownVars?: ReadonlySet<string>
): RewardValidationResult {
  const entryErrors: Record<string, string> = {};

  for (const r of rules) {
    if (!r.enabled) continue;

    if (r.mode === "event" || r.mode === "both") {
      const ev = r.event.trim();
      if (!ev) {
        entryErrors[r.id] = "Event name is required";
        continue;
      }
      if (!EVENT_RE.test(ev)) {
        entryErrors[r.id] = "Invalid event name";
        continue;
      }
    }

    if (r.mode === "when" || r.mode === "both") {
      const condErr = validateExpression(r.when, knownVars);
      if (condErr) {
        entryErrors[r.id] = `When: ${condErr}`;
        continue;
      }
    }

    const pts = r.points.trim();
    if (!pts) {
      entryErrors[r.id] = "Points value is required";
      continue;
    }
    const asNum = Number(pts);
    if (!/^-?\d+(\.\d+)?$/.test(pts) || !Number.isFinite(asNum)) {
      const ptsErr = validateExpression(pts, knownVars);
      if (ptsErr) {
        entryErrors[r.id] = `Points: ${ptsErr}`;
      }
    }
  }

  return {
    globalError: Object.values(entryErrors)[0] ?? null,
    entryErrors,
  };
}
