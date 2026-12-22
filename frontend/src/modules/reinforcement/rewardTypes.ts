import type { RewardPolicySpec, RewardRuleSpec } from "../../components/modules/derivedTypes";

export type RewardTriggerMode = "event" | "when" | "both";

export interface RewardRuleDraft {
  id: string;
  enabled: boolean;
  mode: RewardTriggerMode;
  event: string;
  when: string;
  points: string;
}

function inferMode(event: string, when: string): RewardTriggerMode {
  if (event && when) return "both";
  if (when) return "when";
  return "event";
}

function toDraft(id: string, rule: RewardRuleSpec, fallbackEvent = ""): RewardRuleDraft {
  const event = (rule.event ?? (rule.when ? "" : fallbackEvent)).trim();
  const when = (rule.when ?? "").trim();
  return {
    id,
    enabled: rule.enabled !== false,
    mode: inferMode(event, when),
    event,
    when,
    points: String(rule.points ?? 0),
  };
}

export function rewardPolicyToDrafts(policy?: RewardPolicySpec): RewardRuleDraft[] {
  if (!policy) return [];
  if (Array.isArray(policy)) {
    return policy.map((rule, idx) => toDraft(`reward-${idx}`, rule));
  }
  return Object.entries(policy).map(([key, val], idx) => {
    if (typeof val === "number" || typeof val === "string") {
      return toDraft(`reward-${idx}-${key}`, { event: key, points: val });
    }
    return toDraft(`reward-${idx}-${key}`, val as RewardRuleSpec, key);
  });
}

function parsePoints(raw: string): number | string {
  const trimmed = raw.trim();
  if (trimmed !== "" && /^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return trimmed;
}

export function draftsToRewardPolicy(rules: readonly RewardRuleDraft[]): RewardRuleSpec[] {
  return rules.map((r) => {
    const spec: { event?: string; when?: string; points: number | string; enabled: boolean } = {
      points: parsePoints(r.points),
      enabled: r.enabled,
    };
    if (r.mode === "event" || r.mode === "both") {
      const ev = r.event.trim();
      if (ev) spec.event = ev;
    }
    if (r.mode === "when" || r.mode === "both") {
      const cond = r.when.trim();
      if (cond) spec.when = cond;
    }
    return spec;
  });
}
