import type { ModelTableVisualizerData, WasmRLAgentInstance } from "./modelTypes";

export interface ExtractedTableRow {
  key: string;
  values: Record<string, unknown>;
  highlight?: string;
}

export interface ExtractedTableData {
  columns: string[];
  rows: ExtractedTableRow[];
  summary: { label: string; value: string }[];
}

function getByPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (cur === null || cur === undefined || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export function formatCellValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "—";
    return Number.isInteger(v) ? String(v) : v.toFixed(2);
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  return String(v);
}

export function extractModelTable(
  agent: WasmRLAgentInstance | null,
  spec: ModelTableVisualizerData,
  defaultColumns: readonly string[] = []
): ExtractedTableData {
  if (!agent) return { columns: [...defaultColumns], rows: [], summary: [] };
  const raw = spec.source === "serializePolicy" ? agent.serializePolicy() : agent.getInspectData();
  if (!raw || typeof raw !== "object") return { columns: [...defaultColumns], rows: [], summary: [] };

  const colSet = new Set<string>(defaultColumns);
  const rows: ExtractedTableRow[] = [];

  if (spec.rowsPath) {
    const list = getByPath(raw, spec.rowsPath);
    if (Array.isArray(list)) {
      const keyField = spec.keyColumn?.field ?? "key";
      const valField = spec.valueColumns?.field;
      const hiField = spec.valueColumns?.highlightField;
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, unknown>;
        const rawVals = valField ? rec[valField] : rec;
        const values = rawVals && typeof rawVals === "object" ? (rawVals as Record<string, unknown>) : {};
        for (const k of Object.keys(values)) colSet.add(k);
        rows.push({
          key: String(rec[keyField] ?? ""),
          values,
          highlight: hiField && rec[hiField] != null ? String(rec[hiField]) : undefined,
        });
      }
    }
  } else {
    for (const [k, v] of Object.entries(raw)) {
      if (!v || typeof v !== "object" || Array.isArray(v)) continue;
      const values = v as Record<string, unknown>;
      for (const ck of Object.keys(values)) colSet.add(ck);
      rows.push({ key: k, values });
    }
  }

  rows.sort((a, b) => a.key.localeCompare(b.key));

  const summary: { label: string; value: string }[] = [];
  for (const [label, path] of Object.entries(spec.summary ?? {})) {
    const val = getByPath(raw, path);
    if (val !== undefined) summary.push({ label, value: formatCellValue(val) });
  }

  return { columns: Array.from(colSet), rows, summary };
}
