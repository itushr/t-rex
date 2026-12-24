import type {
  DerivedDiscreteSpec,
  DerivedExprSpec,
  DerivedSpecEntry,
  DerivedSpecMap,
  DerivedValue,
} from "../../components/modules/derivedTypes";

export interface StateDiscreteRuleDraft {
  when: string;
  value: string;
}

export interface StateEntryDraft {
  id: string;
  key: string;
  enabled: boolean;
  mode: "expr" | "discrete";
  expr: string;
  cases: StateDiscreteRuleDraft[];
  defaultValue: string;
}

function isDiscreteSpec(spec: DerivedExprSpec): spec is DerivedDiscreteSpec {
  return typeof spec === "object" && spec !== null && "discrete" in spec;
}

export function stateSpecToDrafts(spec?: DerivedSpecMap): StateEntryDraft[] {
  if (!spec) return [];
  return Object.entries(spec).map(([key, def], idx) => {
    if (isDiscreteSpec(def)) {
      return {
        id: `state-${idx}-${key}`,
        key,
        enabled: true,
        mode: "discrete",
        expr: "",
        cases: def.discrete.map((c) => ({ when: c.when, value: String(c.value) })),
        defaultValue: String(def.default),
      };
    }
    return {
      id: `state-${idx}-${key}`,
      key,
      enabled: true,
      mode: "expr",
      expr: String(def),
      cases: [{ when: "", value: "" }],
      defaultValue: "0",
    };
  });
}

function parseLiteralValue(raw: string): DerivedValue {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed !== "" && /^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return trimmed;
}

export function draftsToOrderedStateSpec(states: readonly StateEntryDraft[]): DerivedSpecEntry[] {
  const out: DerivedSpecEntry[] = [];
  for (const s of states) {
    if (!s.enabled) continue;
    const name = s.key.trim();
    if (!name) continue;
    const expr: DerivedExprSpec =
      s.mode === "discrete"
        ? {
            discrete: s.cases.map((c) => ({ when: c.when.trim(), value: parseLiteralValue(c.value) })),
            default: parseLiteralValue(s.defaultValue),
          }
        : s.expr.trim();
    out.push({ name, expr });
  }
  return out;
}

export function draftsToStateSpec(states: readonly StateEntryDraft[]): DerivedSpecMap {
  const out: Record<string, DerivedExprSpec> = {};
  for (const { name, expr } of draftsToOrderedStateSpec(states)) out[name] = expr;
  return out;
}
